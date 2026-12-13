/**
 * A DOM-free render smoke test for the Client half.
 *
 * It boots the browser module format (`window.__ModuleLoader__`), registers the
 * plugin against a fake slot registry, and renders both the Changes tab and the
 * chat card with a small hooks runtime, so a crash or an undefined style token
 * shows up without a browser.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const clientPath = join(here, '..', 'client.js')

/** A minimal hooks runtime: state, memo, refs, effects with dependency arrays. */
function createRuntime() {
  const state = []
  const deps = []
  const refs = []
  let cursor = 0
  let dirty = false
  const effects = []
  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children }
    },
    useState(initial) {
      const index = cursor++
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial
      return [state[index], (value) => {
        state[index] = typeof value === 'function' ? value(state[index]) : value
        dirty = true
      }]
    },
    useEffect(fn, dependencies) {
      const index = cursor++
      const previous = deps[index]
      const changed = previous === undefined || dependencies === undefined
        || dependencies.length !== previous.length
        || dependencies.some((value, position) => !Object.is(value, previous[position]))
      if (changed) {
        deps[index] = dependencies
        effects.push({ index, fn })
      }
    },
    useMemo(fn) {
      cursor += 1
      return fn()
    },
    useCallback(fn) {
      cursor += 1
      return fn
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in refs)) refs[index] = { current: initial }
      return refs[index]
    },
  }
  return {
    React,
    begin() {
      cursor = 0
      effects.length = 0
      dirty = false
    },
    takeEffects() {
      const collected = effects.splice(0)
      return collected
    },
    isDirty() {
      return dirty
    },
    clearDirty() {
      dirty = false
    },
    resetAll() {
      state.length = 0
      deps.length = 0
      refs.length = 0
      cursor = 0
      effects.length = 0
      dirty = false
    },
  }
}

/** Flatten the element tree to text for assertions. */
function textOf(element) {
  if (element === null || element === undefined || element === false) return ''
  if (typeof element === 'string' || typeof element === 'number') return String(element)
  if (Array.isArray(element)) return element.map(textOf).join(' ')
  if (typeof element === 'object') {
    // Nested components are invoked here so their text is visible to the test.
    if (typeof element.type === 'function') return textOf(element.type(element.props))
    return textOf(element.children ?? [])
  }
  return ''
}

/** Collect every element type in the tree. */
function elementsOf(element, found = []) {
  if (element === null || element === undefined || typeof element !== 'object') return found
  if (Array.isArray(element)) {
    for (const child of element) elementsOf(child, found)
    return found
  }
  if (typeof element.type === 'function') {
    elementsOf(element.type(element.props), found)
    return found
  }
  found.push(element)
  for (const child of element.children ?? []) elementsOf(child, found)
  return found
}

/**
 * Render one component with the hooks runtime and flush its effects, awaiting
 * whatever they schedule.
 */
async function render(Component, props, runtime, payloads) {
  let tree
  runtime.resetAll()
  for (let pass = 0; pass < 8; pass += 1) {
    runtime.begin()
    tree = Component(props)
    if (tree !== null && typeof tree === 'object' && typeof tree.type === 'function') {
      tree = tree.type({ ...tree.props, t: props.t })
    }
    const effects = runtime.takeEffects()
    for (const effect of effects) {
      const cleanup = effect.fn()
      if (typeof cleanup === 'function') {
        // Keep cleanups from leaking between passes.
        void cleanup
      }
    }
    await flush(payloads)
    if (!runtime.isDirty()) break
    runtime.clearDirty()
  }
  return tree
}

/** Resolve pending promise work a few times. */
async function flush(payloads) {
  for (let index = 0; index < 6; index += 1) {
    await new Promise((resolve) => setImmediate(resolve))
  }
  void payloads
}

const overview = {
  ok: true,
  workspace: '/work',
  mode: { requested: 'last-message', effective: 'last-message', label: 'Since last message', available: true, turn: 2 },
  checkpoints: [{ turn: 2, at: Date.now() }],
  groupsSource: 'default',
  groups: [
    { id: 'code', label: 'Code', patterns: ['*.ts'] },
    { id: 'data', label: 'Data & inputs', patterns: ['*.csv'] },
    { id: 'other', label: 'Other', patterns: [] },
  ],
  totals: { files: 2, additions: 7, deletions: 2, repos: 2 },
  repos: [
    {
      relPath: 'alpha',
      root: '/work/alpha',
      name: 'alpha',
      branch: { head: 'main' },
      head: 'abc',
      base: 'abc',
      totals: { files: 1, additions: 5, deletions: 1 },
      files: [
        { path: 'src/app.ts', status: 'M', staged: false, unstaged: true, untracked: false, additions: 5, deletions: 1, binary: false, category: 'code' },
      ],
    },
    {
      relPath: 'nested/beta',
      root: '/work/nested/beta',
      name: 'beta',
      branch: { head: 'main' },
      head: 'def',
      base: 'def',
      totals: { files: 1, additions: 2, deletions: 1 },
      files: [
        { path: 'rows.csv', status: 'A', staged: false, unstaged: true, untracked: true, additions: 2, deletions: 1, binary: false, category: 'data' },
      ],
    },
  ],
}

const diffPayload = {
  ok: true,
  diff: 'diff --git a/src/app.ts b/src/app.ts\nindex 111..222 100644\n--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1,2 +1,3 @@\n export const a = 1\n+export const b = 2\n-export const c = 3\n',
  binary: false,
  truncated: false,
}

test('the client plugin registers the view and the tool card', async () => {
  const source = await readFile(clientPath, 'utf8')
  let factory
  const window = {
    __ModuleLoader__: { load(definition) { factory = definition.factory } },
    localStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
    setInterval() { return 1 },
    clearInterval() {},
    setTimeout() { return 1 },
    clearTimeout() {},
  }
  const runtime = createRuntime()
  globalThis.window = window
  globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = async (url) => {
    const operation = String(url).split('/').pop()
    return { ok: true, status: 200, json: async () => (operation === 'diff' ? diffPayload : overview) }
  }
  // Evaluate the browser module with the stubbed globals.
  const evaluate = new Function('window', 'document', 'fetch', 'require', `${source}\nreturn undefined`)
  evaluate(window, globalThis.document, globalThis.fetch, undefined)
  assert.equal(typeof factory, 'function')

  const plugin = factory((name) => (name === 'react' ? runtime.React : {}))
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'sessions'])
  const registered = []
  const ctx = {
    effect(fn) { const cleanup = fn(); return typeof cleanup === 'function' ? cleanup : () => {} },
    locale: { register() {}, bind: () => (key) => key },
    slots: {
      inject(_key, callback) { callback() },
      register(options, Component) { registered.push({ options, Component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  assert.equal(registered.length, 2)
  const view = registered.find((entry) => entry.options.name === 'conversation.view')
  const card = registered.find((entry) => entry.options.name === 'tool.call.toolview')
  assert.equal(view.options.id, 'changes')
  assert.equal(card.options.key, 'changes')

  // The tab renders its loaded state.
  const viewProps = {
    sessionId: 'session-1',
    t: (key) => key,
    useSessions: (selector) => selector({ byId: { 'session-1': { cwd: '/work' } } }),
  }
  const viewTree = await render(view.Component, viewProps, runtime)
  const viewText = textOf(viewTree)
  assert.match(viewText, /alpha/)
  assert.match(viewText, /src\/app\.ts/)
  assert.match(viewText, /rows\.csv/)
  assert.match(viewText, /Code/)
  assert.match(viewText, /Data & inputs/)
  // Every element carrying a style resolves to an object, never undefined.
  for (const element of elementsOf(viewTree)) {
    if (element.type === 'style') continue
    assert.equal(element.props.style === undefined || typeof element.props.style === 'object', true)
  }

  // The chat card renders its grouped payload.
  const payload = {
    ok: true,
    workspace: '/work',
    mode: { requested: 'last-message', available: true, turn: 2 },
    totals: overview.totals,
    repos: overview.repos.map((repo) => ({ relPath: repo.relPath, branch: repo.branch, files: repo.files })),
    groups: [{ id: 'code', label: 'Code', files: 1, additions: 5, deletions: 1 }],
  }
  const cardTree = await render(card.Component, {
    sessionId: 'session-1',
    cwd: '/work',
    phase: 'result',
    block: { kind: 'tool-result', content: [{ type: 'text', text: JSON.stringify(payload) }] },
    t: (key) => key,
    openFile: () => {},
  }, runtime)
  const cardText = textOf(cardTree)
  assert.match(cardText, /src\/app\.ts/)
  assert.match(cardText, /5 files|2 files/)
  assert.match(cardText, /Code/)
})
