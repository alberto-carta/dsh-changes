#!/usr/bin/env node
/**
 * Render the plugin's own tab and chat card to HTML (and, with --png, to PNG
 * through headless Firefox) with example data.
 *
 * The markup comes from the real `client.js` components, so the preview shows
 * the actual layout, not a hand-drawn mock-up. Nothing here talks to the Host:
 * `fetch` is stubbed with fixtures, and effects run in a small hooks runtime.
 *
 *   node tools/render-preview.mjs          # writes .preview/*.html
 *   node tools/render-preview.mjs --png    # also writes docs/*.png
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const previewDir = join(root, '.preview')
const docsDir = join(root, 'docs')
mkdirSync(previewDir, { recursive: true })
mkdirSync(docsDir, { recursive: true })

const WORKSPACE = '/home/acarta/Documents_shared/Projects/Fun_projects'
const PLUGIN = `${WORKSPACE}/dsh-changes`

const GROUPS = [
  { id: 'tests', label: 'Tests', patterns: ['**/*.test.*'] },
  { id: 'code', label: 'Code', patterns: ['*.js'] },
  { id: 'config', label: 'Config', patterns: ['package.json'] },
  { id: 'data', label: 'Data & inputs', patterns: ['*.csv'] },
  { id: 'docs', label: 'Text & docs', patterns: ['*.md'] },
  { id: 'output', label: 'Output & logs', patterns: ['*.log'] },
  { id: 'assets', label: 'Assets & binaries', patterns: ['*.png'] },
  { id: 'other', label: 'Other', patterns: [] },
]

const DIFF = `diff --git a/index.js b/index.js
index 72f5b31..ef37dda 100644
--- a/index.js
+++ b/index.js
@@ -702,6 +702,17 @@ function sanitizeRefPart(value) {
   return String(value).replace(/[^A-Za-z0-9._-]/gu, '_')
 }
 
+/**
+ * Drop \`undefined\` fields and other non-JSON values so a tool result is lossless
+ * JSON, which the tool layer validates.
+ * @param {T} value - candidate value.
+ * @returns {T}
+ */
+function jsonSafe(value) {
+  return JSON.parse(JSON.stringify(value))
+}
+
 /**
  * Create one turn checkpoint in every repository under a workspace.
  * @param {object} session - the live Session.
@@ -1173,27 +1184,27 @@ function registerTool(scope) {
         if (repo === undefined) throw new Error(\`No repository "\${String(args?.repo)}" under \${workspace}.\`)
         if (typeof args?.path !== 'string' || args.path === '') throw new Error('Pass \`path\` to diff.')
         const result = await fileDiff(repo, args.path, repo.base)
-        return { ok: true, repo: repo.relPath, path: args.path, base: result.base, diff: result.diff }
+        return jsonSafe({ ok: true, repo: repo.relPath, path: args.path, base: result.base, diff: result.diff })
       }
       if (action === 'suggest_groups') {
-        return {
+        return jsonSafe({
           ok: true,
           files: files.length,
           current: overview.groups.map((group) => ({ id: group.id, label: group.label })),
-        }
+        })
       }
`

const overview = {
  ok: true,
  workspace: WORKSPACE,
  mode: { requested: 'last-message', effective: 'last-message', label: 'Since last message', available: true, turn: 5 },
  checkpoints: [{ turn: 5, at: Date.now() }, { turn: 4, at: Date.now() - 700000 }],
  groups: GROUPS,
  groupsSource: 'default',
  totals: { files: 9, additions: 743, deletions: 88, repos: 2 },
  repos: [
    {
      relPath: 'dsh-changes',
      root: PLUGIN,
      name: 'dsh-changes',
      branch: { head: 'main' },
      head: 'bc4cdb7',
      base: 'bc4cdb7',
      totals: { files: 6, additions: 750, deletions: 88 },
      files: [
        { path: 'index.js', status: 'M', staged: false, unstaged: true, untracked: false, additions: 317, deletions: 65, binary: false, category: 'code' },
        { path: 'client.js', status: 'M', staged: false, unstaged: true, untracked: false, additions: 42, deletions: 12, binary: false, category: 'code' },
        { path: 'test/api.test.mjs', status: 'A', staged: false, unstaged: true, untracked: true, additions: 215, deletions: 0, binary: false, category: 'tests' },
        { path: 'test/engine.test.mjs', status: 'M', staged: false, unstaged: true, untracked: false, additions: 131, deletions: 2, binary: false, category: 'tests' },
        { path: 'README.md', status: 'M', staged: false, unstaged: true, untracked: false, additions: 27, deletions: 9, binary: false, category: 'docs' },
        { path: 'package.json', status: 'M', staged: true, unstaged: false, untracked: false, additions: 18, deletions: 0, binary: false, category: 'config' },
      ],
    },
    {
      relPath: 'remote-dsh',
      root: `${WORKSPACE}/remote-dsh`,
      name: 'remote-dsh',
      branch: { head: 'main' },
      head: '059738b',
      base: '059738b',
      totals: { files: 3, additions: 154, deletions: 0 },
      files: [
        { path: 'data/sessions.csv', status: 'A', staged: false, unstaged: true, untracked: true, additions: 120, deletions: 0, binary: false, category: 'data' },
        { path: 'dist/bundle.log', status: 'A', staged: false, unstaged: true, untracked: true, additions: 34, deletions: 0, binary: false, category: 'output' },
        { path: 'docs/assets/logo.png', status: 'A', staged: false, unstaged: true, untracked: true, additions: 0, deletions: 0, binary: true, category: 'assets' },
      ],
    },
  ],
}

const cardPayload = {
  ok: true,
  workspace: WORKSPACE,
  mode: { requested: 'last-message', available: true, turn: 5 },
  totals: overview.totals,
  repos: overview.repos.map((repo) => ({ relPath: repo.relPath, branch: repo.branch, files: repo.files })),
  groups: [
    { id: 'tests', label: 'Tests', files: 2, additions: 346, deletions: 2 },
    { id: 'code', label: 'Code', files: 2, additions: 359, deletions: 77 },
    { id: 'docs', label: 'Text & docs', files: 1, additions: 27, deletions: 9 },
    { id: 'config', label: 'Config', files: 1, additions: 18, deletions: 0 },
    { id: 'data', label: 'Data & inputs', files: 1, additions: 120, deletions: 0 },
    { id: 'output', label: 'Output & logs', files: 1, additions: 34, deletions: 0 },
    { id: 'assets', label: 'Assets & binaries', files: 1, additions: 0, deletions: 0 },
  ],
  checkpoints: [{ turn: 5 }],
}

/* ------------------------------------------------------------------ */
/* A small hooks runtime and element renderer                          */
/* ------------------------------------------------------------------ */

function createRuntime() {
  const state = []
  const deps = []
  const refs = []
  let cursor = 0
  let dirty = false
  let effects = []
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
        effects.push({ fn })
      }
    },
    useMemo(fn, dependencies) {
      return memoize(fn, dependencies)
    },
    useCallback(fn, dependencies) {
      const index = cursor++
      if (!sameDeps(deps[index], dependencies)) {
        deps[index] = dependencies
        refs[index] = { value: fn }
      }
      return refs[index].value
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in refs)) refs[index] = { current: initial }
      return refs[index]
    },
  }
  const sameDeps = (left, right) => {
    if (left === undefined || right === undefined) return false
    return left.length === right.length && left.every((value, position) => Object.is(value, right[position]))
  }
  function memoize(compute, dependencies) {
    const index = cursor++
    if (!sameDeps(deps[index], dependencies)) {
      deps[index] = dependencies
      refs[index] = { value: compute() }
    }
    return refs[index].value
  }
  return {
    React,
    begin() {
      cursor = 0
      effects = []
      dirty = false
    },
    takeEffects() {
      const collected = effects
      effects = []
      return collected
    },
    isDirty: () => dirty,
    clearDirty() {
      dirty = false
    },
    reset() {
      state.length = 0
      deps.length = 0
      refs.length = 0
      effects = []
      cursor = 0
      dirty = false
    },
  }
}

const flush = async () => {
  for (let index = 0; index < 6; index += 1) await new Promise((resolve) => setImmediate(resolve))
}

function walk(element, visit) {
  if (element === null || element === undefined || typeof element !== 'object') return
  if (Array.isArray(element)) {
    for (const child of element) walk(child, visit)
    return
  }
  visit(element)
  // Nested components are pure (no hooks), so expanding them exposes their rows.
  if (typeof element.type === 'function') {
    walk(element.type(element.props), visit)
    return
  }
  for (const child of element.children ?? []) walk(child, visit)
}

/** Render one component until its effects settle, selecting a file when rows appear. */
async function render(Component, props, runtime) {
  runtime.reset()
  let tree
  let selected = false
  for (let pass = 0; pass < 10; pass += 1) {
    runtime.begin()
    tree = Component(props)
    // Unwrap the locale wrapper element so the tree below is real markup.
    if (tree !== null && typeof tree === 'object' && typeof tree.type === 'function') {
      tree = tree.type(tree.props)
    }
    for (const { fn } of runtime.takeEffects()) {
      const cleanup = fn()
      if (typeof cleanup === 'function') void cleanup
    }
    await flush()
    if (!selected) {
      let target
      walk(tree, (element) => {
        if (typeof element.type === 'function' && element.props?.file !== undefined && typeof element.props?.onClick === 'function') {
          if (element.props.file.path === 'index.js') target = element
          else if (target === undefined) target = element
        }
      })
      if (target !== undefined) {
        selected = true
        target.props.onClick()
        await flush()
      }
    }
    if (!runtime.isDirty()) break
    runtime.clearDirty()
  }
  return tree
}

/* ------------------------------------------------------------------ */
/* HTML serialization                                                  */
/* ------------------------------------------------------------------ */

const VOID = new Set(['input', 'img', 'br', 'hr', 'meta', 'link'])
const SVG_ATTR = {
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  strokeDasharray: 'stroke-dasharray',
}
const UNITLESS = new Set(['opacity', 'zIndex', 'flex', 'flexGrow', 'flexShrink', 'fontWeight', 'lineHeight', 'order'])

function escapeHtml(text) {
  return String(text).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;')
}

function kebab(name) {
  return name.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)
}

function cssText(style) {
  const parts = []
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || value === null) continue
    const property = kebab(key)
    const text = typeof value === 'number' && !UNITLESS.has(key) ? `${value}px` : String(value)
    parts.push(`${property}:${text}`)
  }
  return parts.join(';')
}

function attributes(props) {
  const parts = []
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue
    if (key === 'style') {
      const text = cssText(value)
      if (text !== '') parts.push(`style="${escapeHtml(text)}"`)
      continue
    }
    if (key === 'children' || key === 'key' || key === 'ref') continue
    if (/^on[A-Z]/u.test(key)) continue
    if (key === 'className') {
      parts.push(`class="${escapeHtml(value)}"`)
      continue
    }
    if (value === true) {
      parts.push(key)
      continue
    }
    parts.push(`${SVG_ATTR[key] ?? key}="${escapeHtml(value)}"`)
  }
  return parts.length === 0 ? '' : ` ${parts.join(' ')}`
}

function serialize(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node)
  if (Array.isArray(node)) return node.map(serialize).join('')
  if (typeof node !== 'object') return ''
  const { type, props, children } = node
  if (typeof type === 'function') {
    const passed = children !== undefined && children.length > 0
      ? { ...props, children: children.length === 1 ? children[0] : children }
      : props
    return serialize(type(passed))
  }
  if (type === undefined) return children.map(serialize).join('')
  if (type === 'style') return `<style>${children.map((child) => (typeof child === 'string' ? child : serialize(child))).join('')}</style>`
  if (typeof type !== 'string') return children?.map(serialize).join('') ?? ''
  const tag = type
  const attrs = attributes(props ?? {})
  if (VOID.has(tag)) return `<${tag}${attrs}>`
  return `<${tag}${attrs}>${(children ?? []).map(serialize).join('')}</${tag}>`
}

/* ------------------------------------------------------------------ */
/* Fixtures and plugin load                                            */
/* ------------------------------------------------------------------ */

/** The plugin's own English dictionary, extracted from client.js. */
function extractEnglish(source) {
  const start = source.indexOf('const EN = {')
  if (start === -1) throw new Error('the EN dictionary was not found in client.js')
  const open = source.indexOf('{', start)
  let depth = 0
  let quote = ''
  for (let index = open; index < source.length; index += 1) {
    const character = source[index]
    if (quote !== '') {
      if (character === '\\') { index += 1; continue }
      if (character === quote) quote = ''
      continue
    }
    if (character === "'" || character === '"' || character === '`') { quote = character; continue }
    if (character === '{') depth += 1
    else if (character === '}') {
      depth -= 1
      if (depth === 0) return new Function(`return ${source.slice(open, index + 1)}`)()
    }
  }
  throw new Error('the EN dictionary is unterminated')
}

let EN = { title: 'Changes' }

const translate = (key) => EN[key] ?? key

function jsonResponse(payload) {
  return { ok: true, status: 200, json: async () => payload }
}

async function loadPlugin() {
  const source = readFileSync(join(root, 'client.js'), 'utf8')
  EN = extractEnglish(source)
  let factory
  const window = {
    __ModuleLoader__: { load(definition) { factory = definition.factory } },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
  }
  const document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
  const fetch = async (url, init) => {
    const operation = String(url).split('/').pop()
    if (operation === 'diff') return jsonResponse({ ok: true, diff: DIFF, binary: false, truncated: false })
    if (operation === 'overview') return jsonResponse(overview)
    throw new Error(`unexpected request ${operation} ${init?.body}`)
  }
  const evaluate = new Function('window', 'document', 'fetch', 'require', `${source}\nreturn undefined`)
  const runtime = createRuntime()
  evaluate(window, document, fetch, undefined)
  const plugin = factory((name) => (name === 'react' ? runtime.React : {}))
  const registered = []
  const ctx = {
    effect(fn) {
      const cleanup = fn()
      return typeof cleanup === 'function' ? cleanup : () => {}
    },
    locale: { register() {}, bind: () => translate },
    get: () => undefined,
    slots: {
      inject(_key, callback) { callback() },
      register(options, Component) { registered.push({ options, Component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  const view = registered.find((entry) => entry.options.name === 'conversation.view')
  const card = registered.find((entry) => entry.options.name === 'tool.call.toolview')
  return { view, card, runtime }
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

const THEME = `
:root {
  --dsw-alias-bg-base: #FAF7F3;
  --dsw-alias-bg-layer-1: #FFFDF9;
  --dsw-alias-bg-layer-2: #F3EEE7;
  --dsw-alias-bg-overlay: #FFFFFF;
  --dsw-alias-border-l1: #E7E0D6;
  --dsw-alias-border-l2: #D5CBBE;
  --dsw-alias-label-primary: #1E1B18;
  --dsw-alias-label-secondary: #635C52;
  --dsw-alias-label-tertiary: #9C9488;
  --dsw-alias-label-primary-inverted: #FFFDF9;
  --dsw-alias-brand-primary: #C63D22;
  --dsw-alias-state-success-primary: #37754A;
  --dsw-alias-state-success-tertiary: #E8F3EA;
  --dsw-alias-state-error-primary: #B32F24;
  --dsw-alias-state-warn-primary: #9A6203;
  --dsw-alias-state-warn-secondary: #E8C98A;
  --dsw-alias-state-warn-tertiary: #FBF0DC;
  --dsw-alias-state-business-primary: #2F5D8A;
  --dsw-alias-interactive-bg-active: #F0E7DC;
  --dsw-alias-interactive-bg-hover-solid: #F3EEE7;
  --dsw-alias-file-diff-added-bg: #E8F3EA;
  --dsw-alias-file-diff-deleted-bg: #FBEAE7;
  --dsw-alias-scrollbar-bg-l2: #D5CBBE;
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  background: #E7E0D6;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  color: #1E1B18;
}
`

function tabPage(tabHtml) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>${THEME}
body { padding: 22px; }
.frame {
  width: 1180px; margin: 0 auto; border-radius: 14px; overflow: hidden;
  border: 1px solid #D5CBBE; background: var(--dsw-alias-bg-base);
  box-shadow: 0 24px 64px rgba(30, 27, 24, 0.22);
}
.tabs {
  display: flex; align-items: center; gap: 28px; height: 46px; padding: 0 24px;
  border-bottom: 1px solid #E7E0D6; background: var(--dsw-alias-bg-base);
}
.tab { font-size: 13.5px; color: #635C52; padding: 15px 0 13px; position: relative; }
.tab.active { color: #1E1B18; }
.tab.active::after {
  content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px;
  background: #C63D22; border-radius: 2px 2px 0 0;
}
.spacer { flex: 1; }
.done { font-size: 12.5px; color: #9C9488; }
.view { height: 760px; }
</style></head>
<body>
  <div class="frame">
    <div class="tabs">
      <div class="tab">Chat</div>
      <div class="tab">Trajectory</div>
      <div class="tab active">Changes</div>
      <div class="spacer"></div>
      <div class="done">Completed</div>
    </div>
    <div class="view">${tabHtml}</div>
  </div>
</body></html>`
}

function cardPage(cardHtml) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>${THEME}
body { padding: 26px; background: #FAF7F3; }
.stage { width: 820px; margin: 0 auto; }
.caption { font-size: 12px; color: #9C9488; margin: 0 0 10px 2px; }
</style></head>
<body>
  <div class="stage">
    <div class="caption">The same change set, rendered as the chat card for the <code>changes</code> tool</div>
    ${cardHtml}
  </div>
</body></html>`
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

const { view, card, runtime } = await loadPlugin()

const viewProps = {
  sessionId: 'session-preview',
  t: translate,
  useSessions: (selector) => selector({ byId: { 'session-preview': { cwd: WORKSPACE } } }),
}
const viewTree = await render(view.Component, viewProps, runtime)
const tabHtml = serialize(viewTree)
writeFileSync(join(previewDir, 'tab.html'), tabPage(tabHtml))

const cardProps = {
  sessionId: 'session-preview',
  cwd: WORKSPACE,
  phase: 'result',
  block: { kind: 'tool-result', content: [{ type: 'text', text: JSON.stringify(cardPayload) }] },
  t: translate,
  openFile: () => {},
}
const cardTree = await render(card.Component, cardProps, runtime)
const cardHtml = serialize(cardTree)
writeFileSync(join(previewDir, 'card.html'), cardPage(cardHtml))

console.log(`wrote ${join(previewDir, 'tab.html')}`)
console.log(`wrote ${join(previewDir, 'card.html')}`)

if (process.argv.includes('--png')) {
  const shots = [
    { html: join(previewDir, 'tab.html'), png: join(docsDir, 'changes-tab.png'), size: '1226x862' },
    { html: join(previewDir, 'card.html'), png: join(docsDir, 'changes-card.png'), size: '874x420' },
  ]
  for (const shot of shots) {
    execFileSync('firefox', [
      '--headless',
      '--no-remote',
      '--profile', join(previewDir, 'firefox-profile'),
      '--window-size', shot.size,
      `--screenshot=${shot.png}`,
      `file://${shot.html}`,
    ], { stdio: 'inherit', timeout: 120000 })
    console.log(`wrote ${shot.png}`)
  }
}
