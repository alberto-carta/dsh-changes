/**
 * Route-level tests for the Host API: authentication gate, overview payload,
 * unknown operations and path confinement.
 */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import test from 'node:test'

import { __test } from '../index.js'

const run = promisify(execFile)

async function git(args, cwd) {
  await run('git', ['-c', 'commit.gpgsign=false', '-c', 'user.name=Test', '-c', 'user.email=t@t', ...args], { cwd })
}

async function makeWorkspace() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-changes-api-'))
  const repo = join(root, 'repo')
  await mkdir(repo, { recursive: true })
  await git(['init', '-q', '-b', 'main'], repo)
  await writeFile(join(repo, 'a.txt'), 'one\n')
  await git(['add', '-A'], repo)
  await git(['commit', '-q', '-m', 'initial'], repo)
  await writeFile(join(repo, 'a.txt'), 'one\ntwo\n')
  return { root, repo }
}

/** A fake IncomingMessage carrying one JSON body. */
function request(body, { method = 'POST' } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return {
    method,
    url: '/dsh-changes/api/overview',
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(text)
    },
  }
}

/** A fake ServerResponse collecting the reply. */
function response() {
  const state = { status: 0, body: '', headers: {}, writableEnded: false }
  return {
    state,
    setHeader(name, value) {
      state.headers[name] = value
    },
    end(text) {
      state.body = String(text ?? '')
      state.writableEnded = true
    },
    get writableEnded() {
      return state.writableEnded
    },
    set statusCode(value) {
      state.status = value
    },
    get statusCode() {
      return state.status
    },
  }
}

/** A scope with the Host services the route uses; the session names the workspace. */
function scope(rejection, cwd) {
  const service = {
    get(id) {
      return id === 'sessions'
        ? { get: (sessionId) => (cwd === undefined ? undefined : { id: sessionId, header: { cwd } }) }
        : undefined
    },
  }
  return { connection: { requestRejection: () => rejection }, get: service.get }
}

test('the route refuses unauthenticated and non-POST calls', async () => {
  const workspace = await makeWorkspace()
  try {
    const unauthorized = response()
    await __test.handle(scope(401, workspace.root), request({ cwd: workspace.root }), unauthorized)
    assert.equal(unauthorized.state.status, 401)
    assert.match(unauthorized.state.body, /not signed in/u)

    const forbidden = response()
    await __test.handle(scope(403, workspace.root), request({ cwd: workspace.root }), forbidden)
    assert.equal(forbidden.state.status, 403)

    const get = response()
    await __test.handle(scope(undefined, workspace.root), request({ cwd: workspace.root }, { method: 'GET' }), get)
    assert.equal(get.state.status, 405)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})

test('the route refuses a workspace no session names', async () => {
  const workspace = await makeWorkspace()
  const other = await makeWorkspace()
  try {
    const reply = response()
    await __test.handle(scope(undefined, workspace.root), request({ cwd: other.root, sessionId: 's1' }), reply)
    assert.equal(reply.state.status, 403)
    assert.match(reply.state.body, /not attached to a session/u)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
    await rm(other.root, { recursive: true, force: true })
  }
})

test('the overview route reports repositories and their files', async () => {
  const workspace = await makeWorkspace()
  try {
    const reply = response()
    await __test.handle(scope(undefined, workspace.root), request({ cwd: workspace.root, sessionId: 's1', mode: 'worktree' }), reply)
    assert.equal(reply.state.status, 200)
    const payload = JSON.parse(reply.state.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.repos.length, 1)
    assert.equal(payload.repos[0].files[0].path, 'a.txt')
    assert.equal(payload.repos[0].files[0].additions, 1)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})

test('the diff route refuses a path outside the repository', async () => {
  const workspace = await makeWorkspace()
  try {
    const reply = response()
    const body = { cwd: workspace.root, sessionId: 's1', mode: 'worktree', repo: 'repo', path: '../../etc/passwd' }
    const requestObject = {
      ...request(body),
      url: '/dsh-changes/api/diff',
    }
    await __test.handle(scope(undefined, workspace.root), requestObject, reply)
    assert.equal(reply.state.status, 403)
    assert.match(reply.state.body, /outside the repository/u)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})

test('the diff route returns a unified diff for a changed file', async () => {
  const workspace = await makeWorkspace()
  try {
    const reply = response()
    const requestObject = {
      ...request({ cwd: workspace.root, sessionId: 's1', mode: 'worktree', repo: 'repo', path: 'a.txt' }),
      url: '/dsh-changes/api/diff',
    }
    await __test.handle(scope(undefined, workspace.root), requestObject, reply)
    assert.equal(reply.state.status, 200)
    const payload = JSON.parse(reply.state.body)
    assert.match(payload.diff, /\+two/u)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})

test('the groups route saves workspace rules and reads them back', async () => {
  const workspace = await makeWorkspace()
  try {
    const save = response()
    const body = {
      cwd: workspace.root,
      sessionId: 's1',
      save: true,
      groups: [{ id: 'text', label: 'Text', patterns: ['*.txt'] }, { id: 'rest', label: 'Rest', patterns: [] }],
    }
    await __test.handle(scope(undefined, workspace.root), { ...request(body), url: '/dsh-changes/api/groups' }, save)
    assert.equal(save.state.status, 200)
    const payload = JSON.parse(save.state.body)
    assert.equal(payload.source, 'workspace')
    const saved = await readFile(join(workspace.root, '.dsh', 'changes-groups.json'), 'utf8')
    assert.match(saved, /"id": "text"/u)
    const read = response()
    await __test.handle(scope(undefined, workspace.root), {
      ...request({ cwd: workspace.root, sessionId: 's1' }),
      url: '/dsh-changes/api/groups',
    }, read)
    assert.equal(read.state.status, 200)
    assert.equal(JSON.parse(read.state.body).groups[0].label, 'Text')
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})

test('unknown operations answer 404 JSON', async () => {
  const workspace = await makeWorkspace()
  try {
    const reply = response()
    const requestObject = { ...request({ cwd: workspace.root }), url: '/dsh-changes/api/nope' }
    await __test.handle(scope(undefined, workspace.root), requestObject, reply)
    assert.equal(reply.state.status, 404)
    assert.match(reply.state.body, /Unknown operation/u)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})

test('a subagent session creates no checkpoints', async () => {
  const workspace = await makeWorkspace()
  try {
    await __test.checkpointTurn({ id: 's1', header: { cwd: workspace.root, origin: 'subagent' } }, 1)
    const checkpoints = await __test.checkpointsOf('s1', [{ root: workspace.repo }])
    assert.equal(checkpoints.length, 0)
  } finally {
    await rm(workspace.root, { recursive: true, force: true })
  }
})
