import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import test from 'node:test'

import { symlink } from 'node:fs/promises'
import {
  classify, findRepos, matchGlob, normalizeGroups, overviewOf, parseNumstatZ,
  parseNameStatusZ, parseStatusV2Z, checkpointsOf, checkpointTurn, fileDiff,
  suggestGroups, saveGroups, effectiveGroups, DEFAULT_GROUPS, __test,
} from '../index.js'

const run = promisify(execFile)

async function git(args, cwd) {
  const { stdout } = await run('git', ['-c', 'commit.gpgsign=false', '-c', 'user.name=Test', '-c', 'user.email=t@t', ...args], { cwd })
  return stdout
}

async function tempWorkspace() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-changes-test-'))
  return root
}

async function makeRepo(dir, files) {
  await mkdir(dir, { recursive: true })
  await git(['init', '-q', '-b', 'main'], dir)
  for (const [name, content] of Object.entries(files)) {
    const path = join(dir, name)
    await mkdir(join(path, '..'), { recursive: true })
    await writeFile(path, content)
  }
  await git(['add', '-A'], dir)
  await git(['commit', '-q', '-m', 'initial'], dir)
}

test('glob matching handles basenames, wildcards and directories', () => {
  assert.equal(matchGlob('*.ts', 'src/a/b.ts'), true)
  assert.equal(matchGlob('*.ts', 'src/a/b.tsx'), false)
  assert.equal(matchGlob('src/**/*.ts', 'src/a/b.ts'), true)
  assert.equal(matchGlob('src/**/*.ts', 'lib/a/b.ts'), false)
  assert.equal(matchGlob('package.json', 'pkg/package.json'), true)
  assert.equal(matchGlob('**/test/**', 'a/test/b.ts'), true)
  assert.equal(matchGlob('README*', 'README.md'), true)
  assert.equal(matchGlob('*.py', 'a/b.py'), true)
})

test('default classification sorts changed files into categories', () => {
  assert.equal(classify('src/agent.ts', DEFAULT_GROUPS), 'code')
  assert.equal(classify('src/agent.test.ts', DEFAULT_GROUPS), 'tests')
  assert.equal(classify('pnpm-lock.yaml', DEFAULT_GROUPS), 'config')
  assert.equal(classify('data/input.csv', DEFAULT_GROUPS), 'data')
  assert.equal(classify('README.md', DEFAULT_GROUPS), 'docs')
  assert.equal(classify('build/out.log', DEFAULT_GROUPS), 'output')
  assert.equal(classify('assets/icon.png', DEFAULT_GROUPS), 'assets')
  assert.equal(classify('LICENSE', DEFAULT_GROUPS), 'docs')
  assert.equal(classify('weird.xyz', DEFAULT_GROUPS), 'other')
})

test('status and numstat parsers read real git output', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\ntwo\n', 'b.txt': 'bee\n' })
    await writeFile(join(repo, 'a.txt'), 'one\ntwo\nthree\n')
    await writeFile(join(repo, 'new.txt'), 'fresh\n')
    await writeFile(join(repo, 'staged.txt'), 'staged\n')
    await git(['add', 'staged.txt'], repo)
    await git(['mv', 'b.txt', 'c.txt'], repo)
    const statusOut = await git(['status', '--porcelain=v2', '-z', '--branch', '--untracked-files=all', '--find-renames'], repo)
    const status = parseStatusV2Z(statusOut)
    assert.equal(status.branch.head, 'main')
    const paths = status.files.map((file) => file.path).sort()
    assert.deepEqual(paths, ['a.txt', 'c.txt', 'new.txt', 'staged.txt'])
    const renamed = status.files.find((file) => file.path === 'c.txt')
    assert.equal(renamed.origPath, 'b.txt')

    const numstatOut = await git(['diff', '--numstat', '-z', '-M', 'HEAD'], repo)
    const numeric = parseNumstatZ(numstatOut)
    assert.equal(numeric.get('a.txt').additions, 1)
    assert.equal(numeric.get('c.txt').origPath, 'b.txt')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rename records use the new path as path and the old one as origPath', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'old.txt': 'same content\n' })
    await git(['mv', 'old.txt', 'new.txt'], repo)
    const out = await git(['diff', '--name-status', '-z', '-M', 'HEAD'], repo)
    const [entry] = parseNameStatusZ(out)
    assert.equal(entry.status, 'R')
    assert.equal(entry.path, 'new.txt')
    assert.equal(entry.origPath, 'old.txt')
    const overview = await overviewOf({ cwd: root, sessionId: 's', mode: 'worktree' })
    const file = overview.repos[0].files[0]
    assert.equal(file.path, 'new.txt')
    assert.equal(file.oldPath, 'old.txt')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('findRepos finds nested repositories and skips node_modules', async () => {
  const root = await tempWorkspace()
  try {
    await makeRepo(join(root, 'alpha'), { 'a.txt': 'a\n' })
    await makeRepo(join(root, 'nested', 'beta'), { 'b.txt': 'b\n' })
    await makeRepo(join(root, 'node_modules', 'ignored'), { 'c.txt': 'c\n' })
    const repos = await findRepos(root)
    const paths = repos.map((repo) => repo.relPath).sort()
    assert.deepEqual(paths, ['alpha', 'nested/beta'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a workspace inside a repository reports that enclosing repository', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'project')
    await makeRepo(repo, { 'src/a.txt': 'one\n' })
    await mkdir(join(repo, 'nested', 'work'), { recursive: true })
    const repos = await findRepos(join(repo, 'nested', 'work'))
    assert.equal(repos.length, 1)
    assert.equal(repos[0].relPath, '.')
    assert.equal(repos[0].root, repo)
    const overview = await overviewOf({ cwd: join(repo, 'nested', 'work'), sessionId: 's', mode: 'worktree' })
    assert.equal(overview.repos.length, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a symlinked workspace still yields its repositories', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'real')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    const link = join(root, 'link')
    await symlink(repo, link)
    const repos = await findRepos(link)
    assert.equal(repos.length, 1)
    assert.equal(repos[0].root, repo)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('overview reports changed files per repository with categories', async () => {
  const root = await tempWorkspace()
  try {
    await makeRepo(join(root, 'one'), { 'src/app.ts': 'export const a = 1\n', 'notes.md': '# hi\n' })
    await makeRepo(join(root, 'two'), { 'data.csv': 'a,b\n' })
    await writeFile(join(root, 'one', 'src', 'app.ts'), 'export const a = 2\n')
    await writeFile(join(root, 'one', 'src', 'extra.ts'), 'export const b = 3\n')
    await writeFile(join(root, 'two', 'data.csv'), 'a,b\n1,2\n')
    const overview = await overviewOf({ cwd: root, sessionId: 's1', mode: 'worktree' })
    assert.equal(overview.repos.length, 2)
    const one = overview.repos.find((repo) => repo.relPath === 'one')
    assert.equal(one.files.length, 2)
    const app = one.files.find((file) => file.path === 'src/app.ts')
    assert.equal(app.category, 'code')
    assert.equal(app.additions, 1)
    assert.equal(app.deletions, 1)
    const extra = one.files.find((file) => file.path === 'src/extra.ts')
    assert.equal(extra.untracked, true)
    assert.equal(extra.additions, 1)
    const two = overview.repos.find((repo) => repo.relPath === 'two')
    assert.equal(two.files[0].category, 'data')
    assert.equal(overview.totals.files, 3)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('checkpoints make last-message mode show only later changes', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    await writeFile(join(repo, 'a.txt'), 'one\ntwo\n')
    const session = { id: 'session-abc', header: { cwd: root } }
    await checkpointTurn(session, 1)
    const checkpoints = await checkpointsOf('session-abc', [{ root: repo }])
    assert.equal(checkpoints.length, 1)
    assert.equal(checkpoints[0].turn, 1)
    // Nothing changed after the checkpoint yet.
    const before = await overviewOf({ cwd: root, sessionId: 'session-abc', mode: 'last-message' })
    assert.equal(before.repos[0].files.length, 0)
    assert.equal(before.mode.available, true)
    // A later edit is visible against the checkpoint.
    await writeFile(join(repo, 'a.txt'), 'one\ntwo\nthree\n')
    const after = await overviewOf({ cwd: root, sessionId: 'session-abc', mode: 'last-message' })
    assert.equal(after.repos[0].files.length, 1)
    assert.equal(after.repos[0].files[0].additions, 1)
    assert.equal(after.repos[0].files[0].deletions, 0)
    const diff = await fileDiff({ root: repo, relPath: 'repo' }, 'a.txt', checkpoints[0].repos[repo])
    assert.match(diff.diff, /\+three/u)
    assert.doesNotMatch(diff.diff, /\+two/u)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an untracked file that predates the checkpoint is diffed against it', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    await writeFile(join(repo, 'notes.txt'), 'alpha\nbeta\n')
    const session = { id: 'session-u', header: { cwd: root } }
    await checkpointTurn(session, 1)
    const before = await overviewOf({ cwd: root, sessionId: 'session-u', mode: 'turn', turn: 1 })
    assert.equal(before.repos[0].files.length, 0)
    await writeFile(join(repo, 'notes.txt'), 'alpha\nbeta\ngamma\n')
    const after = await overviewOf({ cwd: root, sessionId: 'session-u', mode: 'turn', turn: 1 })
    assert.equal(after.repos[0].files.length, 1)
    assert.equal(after.repos[0].files[0].path, 'notes.txt')
    assert.equal(after.repos[0].files[0].untracked, true)
    assert.equal(after.repos[0].files[0].additions, 1)
    assert.equal(after.repos[0].files[0].deletions, 0)
    const checkpoints = await checkpointsOf('session-u', [{ root: repo }])
    const diff = await fileDiff({ root: repo, relPath: 'repo' }, 'notes.txt', checkpoints[0].repos[repo])
    assert.match(diff.diff, /\+gamma/u)
    assert.match(diff.diff, /--- a\/notes.txt/u)
    assert.doesNotMatch(diff.diff, /new file mode/u)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a session without checkpoints degrades to the working tree', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    await writeFile(join(repo, 'a.txt'), 'one\ntwo\n')
    const overview = await overviewOf({ cwd: root, sessionId: 'never-checkpointed', mode: 'last-message' })
    assert.equal(overview.mode.available, false)
    assert.equal(overview.mode.effective, 'worktree')
    assert.equal(overview.repos[0].files.length, 1)
    assert.match(String(overview.mode.note), /checkpoint/u)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a symlinked file cannot leak content from outside the repository', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    const outside = join(root, 'secret.txt')
    await writeFile(outside, 'OUTSIDE SECRET\n')
    await symlink(outside, join(repo, 'leak.txt'))
    await assert.rejects(
      () => fileDiff({ root: repo, relPath: 'repo' }, 'leak.txt', undefined),
      (error) => error.code === 'outside-repo',
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('checkpoints of linked worktrees do not collide', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'main')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    const worktree = join(root, 'wt')
    await git(['worktree', 'add', '-q', '-b', 'wt-branch', worktree], repo)
    const session = { id: 'session-wt', header: { cwd: root } }
    await checkpointTurn(session, 1)
    // Change only the worktree after its checkpoint.
    await writeFile(join(worktree, 'a.txt'), 'one\ntwo\n')
    const inMain = await checkpointsOf('session-wt', [{ root: repo }])
    const inWorktree = await checkpointsOf('session-wt', [{ root: worktree }])
    assert.equal(inMain.length, 1)
    assert.equal(inWorktree.length, 1)
    assert.equal(inMain[0].turn, 1)
    assert.equal(inWorktree[0].turn, 1)
    // Each root keeps its own commit for the same turn.
    assert.notEqual(inMain[0].repos[repo], inWorktree[0].repos[worktree])
    // The worktree snapshot sees its own later edit; the main checkout stays clean.
    const mainOverview = await overviewOf({ cwd: root, sessionId: 'session-wt', mode: 'turn', turn: 1 })
    const mainRepo = mainOverview.repos.find((entry) => entry.root === repo)
    const wtRepo = mainOverview.repos.find((entry) => entry.root === worktree)
    assert.equal(mainRepo.files.length, 0)
    assert.equal(wtRepo.files.length, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('untracked diffs are synthesized and binary files are not parsed as text', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    await writeFile(join(repo, 'brand-new.txt'), 'alpha\nbeta\n')
    await writeFile(join(repo, 'blob.bin'), Buffer.from([0, 1, 2, 3]))
    const plain = await fileDiff({ root: repo, relPath: 'repo' }, 'brand-new.txt', undefined)
    assert.match(plain.diff, /new file mode/u)
    assert.match(plain.diff, /\+alpha/u)
    assert.match(plain.diff, /\+beta/u)
    const binary = await fileDiff({ root: repo, relPath: 'repo' }, 'blob.bin', undefined)
    assert.equal(binary.binary, true)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('saved groups override defaults and drive classification', async () => {
  const root = await tempWorkspace()
  try {
    const before = await effectiveGroups(root)
    assert.equal(before.source, 'default')
    const groups = [
      { id: 'source', label: 'Source', patterns: ['*.ts'] },
      { id: 'rest', label: 'Everything else', patterns: [] },
    ]
    const path = await saveGroups(root, groups)
    assert.match(path, /\.dsh\/changes-groups\.json$/u)
    const after = await effectiveGroups(root)
    assert.equal(after.source, 'workspace')
    assert.equal(classify('src/a.ts', after.groups), 'source')
    assert.equal(classify('README.md', after.groups), 'rest')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('normalizeGroups rejects invalid shapes', () => {
  assert.equal(normalizeGroups([{ id: 'a', label: 'A', patterns: [] }]).length, 1)
  assert.equal(normalizeGroups([{ id: 'a' }]), undefined)
  assert.equal(normalizeGroups([{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }]), undefined)
  assert.equal(normalizeGroups('nope'), undefined)
})

test('suggestGroups proposes buckets for the changed extensions', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n' })
    await writeFile(join(repo, 'x.ts'), 'const x = 1\n')
    await writeFile(join(repo, 'y.ts'), 'const y = 2\n')
    await writeFile(join(repo, 'z.csv'), 'a,b\n')
    const overview = await overviewOf({ cwd: root, sessionId: 's', mode: 'worktree' })
    const files = overview.repos.flatMap((entry) => entry.files)
    const proposal = suggestGroups(files, overview.groups)
    const ids = proposal.groups.map((group) => group.id)
    assert.ok(ids.includes('code'))
    assert.ok(ids.includes('data'))
    const code = proposal.groups.find((group) => group.id === 'code')
    assert.ok(code.patterns.includes('*.ts'))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('the exported test surface is complete', () => {
  for (const key of Object.keys(__test)) assert.notEqual(__test[key], undefined)
})

test('checkpoints keep tracked files that match .gitignore', async () => {
  const root = await tempWorkspace()
  try {
    const repo = join(root, 'repo')
    await makeRepo(repo, { 'a.txt': 'one\n', '.gitignore': '*.out\n' })
    await writeFile(join(repo, 'kept.out'), 'kept\n')
    await git(['add', '-f', 'kept.out'], repo)
    await git(['commit', '-q', '-m', 'track an ignored file'], repo)
    const session = { id: 'session-ignored', header: { cwd: root } }
    await checkpointTurn(session, 1)
    const [checkpoint] = await checkpointsOf('session-ignored', [{ root: repo }])
    const base = checkpoint.repos[repo]
    await assert.doesNotReject(() => git(['cat-file', '-e', `${base}:kept.out`], repo), 'snapshot contains the tracked-ignored file')
    const overview = await overviewOf({ cwd: root, sessionId: 'session-ignored', mode: 'last-message' })
    assert.equal(overview.repos[0].files.length, 0, 'a clean worktree shows no phantom additions')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
