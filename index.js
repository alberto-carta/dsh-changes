/**
 * dsh-changes — Host half.
 *
 * The Changes view answers one question: *what did this workspace's git
 * repositories change?* It finds every repository at or below the session
 * workspace (not only the one enclosing it), reads their status, and can diff
 * any changed file against HEAD or against a checkpoint taken at the start of
 * every top-level turn.
 *
 * The checkpoint is a commit built through a scratch index, so the
 * repository's own index, work tree, branches and tags are never touched. It
 * is anchored under `refs/dsh-changes/<session>/<turn>`, which lets the view
 * answer "since my last message" even after a restart of the Host.
 *
 * Everything is read-only with respect to the user's work: no add, commit,
 * checkout, stash or reset ever runs on the real index.
 */
import { mkdtemp, readFile, readdir, realpath, rm, stat, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export const name = 'dsh-changes'

/** Every HTTP route this bundle owns, below the connection's exact prefix. */
const ROUTE = '/dsh-changes/api'
/** Checkpoint refs anchored in each repository. */
const REF_PREFIX = 'refs/dsh-changes'
/** The well-known empty tree, for a repository without a first commit. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'
/** Largest JSON request body accepted, in bytes. */
const MAX_REQUEST_BYTES = 1024 * 1024
/** Largest single-file diff returned, in bytes. */
const MAX_DIFF_BYTES = 512 * 1024
/** Largest number of changed files one overview reports. */
const MAX_FILES = 2000
/** Milliseconds one git command may run before it is killed. */
const GIT_TIMEOUT_MS = 30_000
/** Maximum directory depth searched for repositories below the workspace. */
const SCAN_DEPTH = 6
/** Maximum directories visited during one scan. */
const SCAN_DIRS = 4000
/** How long a repository scan is reused, in milliseconds. */
const SCAN_TTL_MS = 2000
/** Checkpoints retained per session (oldest turns are pruned). */
const KEEP_CHECKPOINTS = 40
/** Directories never searched for nested repositories. */
const SKIP_DIRS = new Set([
  '.git', '.hg', '.svn', '.bzr', 'node_modules', '.venv', 'venv', 'env',
  '__pycache__', '.mypy_cache', '.pytest_cache', '.ruff_cache', '.tox', '.nox',
  'dist', 'build', 'target', 'out', 'output', 'coverage', 'htmlcov',
  '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache', '.parcel-cache',
  '.gradle', '.idea', '.vscode', '.terraform', '.dart_tool', 'Pods', 'vendor',
])
/** Fixed identity so `commit-tree` needs no user configuration. */
const IDENTITY = {
  GIT_AUTHOR_NAME: 'dsh-changes',
  GIT_AUTHOR_EMAIL: 'changes@dsh.local',
  GIT_COMMITTER_NAME: 'dsh-changes',
  GIT_COMMITTER_EMAIL: 'changes@dsh.local',
}

/**
 * The default category set. Rules are matched in order against the
 * repository-relative path; the first group with a matching pattern claims the
 * file, and `other` catches everything else.
 */
export const DEFAULT_GROUPS = [
  {
    id: 'tests',
    label: 'Tests',
    patterns: [
      '**/*.test.*', '**/*.spec.*', '**/__tests__/**', '**/test/**', '**/tests/**',
      '**/*_test.*', '**/test_*.py', '**/*.snap',
    ],
  },
  {
    id: 'code',
    label: 'Code',
    patterns: [
      '*.js', '*.mjs', '*.cjs', '*.jsx', '*.ts', '*.tsx', '*.mts', '*.cts',
      '*.py', '*.pyi', '*.rs', '*.go', '*.c', '*.h', '*.cc', '*.cpp', '*.cxx',
      '*.hpp', '*.hh', '*.java', '*.kt', '*.kts', '*.rb', '*.php', '*.sh',
      '*.bash', '*.zsh', '*.fish', '*.swift', '*.cs', '*.fs', '*.scala',
      '*.lua', '*.vue', '*.svelte', '*.astro', '*.css', '*.scss', '*.sass',
      '*.less', '*.html', '*.htm', '*.sql', '*.proto', '*.graphql', '*.gql',
      '*.ex', '*.exs', '*.erl', '*.hrl', '*.hs', '*.ml', '*.mli', '*.dart',
      '*.zig', '*.nim', '*.pl', '*.pm', '*.ps1', '*.cmake', '*.tf', '*.hcl',
      '*.nix', '*.clj', '*.cljs', '*.groovy', '*.jl', '*.r', '*.R',
    ],
  },
  {
    id: 'config',
    label: 'Config',
    patterns: [
      'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock',
      'npm-shrinkwrap.json', 'bun.lockb', '*.lock', 'tsconfig*.json',
      'jsconfig*.json', '*.yml', '*.yaml', '*.toml', '*.ini', '*.cfg',
      '*.conf', '.env', '.env.*', '*.env', '.editorconfig', '.gitignore',
      '.gitattributes', '.npmrc', '.nvmrc', '.python-version', 'Dockerfile*',
      'Makefile', 'makefile', '*.mk', 'Cargo.toml', 'Cargo.lock', 'go.mod',
      'go.sum', 'pyproject.toml', 'requirements*.txt', 'setup.py', 'setup.cfg',
      'Pipfile', 'Gemfile', 'Gemfile.lock', 'composer.json', 'build.gradle*',
      'pom.xml', '*.cabal', 'stack.yaml', 'CMakeLists.txt', '.dockerignore',
    ],
  },
  {
    id: 'data',
    label: 'Data & inputs',
    patterns: [
      '*.csv', '*.tsv', '*.json', '*.jsonl', '*.ndjson', '*.xml', '*.plist',
      '*.parquet', '*.arrow', '*.feather', '*.npy', '*.npz', '*.h5', '*.hdf5',
      '*.mat', '*.pkl', '*.pickle', '*.db', '*.sqlite', '*.sqlite3', '*.xlsx',
      '*.xls', '*.ods', '*.sav', '*.dta', '*.rds', '*.rdata', '*.nc',
      '*.geojson', '*.shp', '*.gpkg',
    ],
  },
  {
    id: 'docs',
    label: 'Text & docs',
    patterns: [
      '*.md', '*.mdx', '*.txt', '*.rst', '*.adoc', '*.org', '*.tex', '*.bib',
      'LICENSE*', 'LICENCE*', 'NOTICE*', 'README*', 'CHANGELOG*', 'CHANGES*',
      'CONTRIBUTING*', 'CODE_OF_CONDUCT*', 'AUTHORS*', 'COPYING*',
    ],
  },
  {
    id: 'output',
    label: 'Output & logs',
    patterns: [
      '*.log', '*.out', '*.err', '*.stdout', '*.stderr', '*.trace', '*.prof',
      '*.bench', '*.report', '**/logs/**', '**/coverage/**', '**/dist/**',
      '**/build/**', '**/out/**', '**/target/**', '**/.pytest_cache/**',
    ],
  },
  {
    id: 'assets',
    label: 'Assets & binaries',
    patterns: [
      '*.png', '*.jpg', '*.jpeg', '*.gif', '*.webp', '*.avif', '*.ico', '*.svg',
      '*.bmp', '*.tiff', '*.psd', '*.ai', '*.pdf', '*.woff', '*.woff2', '*.ttf',
      '*.otf', '*.eot', '*.mp4', '*.webm', '*.mov', '*.avi', '*.mkv', '*.mp3',
      '*.wav', '*.ogg', '*.flac', '*.zip', '*.tar', '*.gz', '*.tgz', '*.bz2',
      '*.xz', '*.7z', '*.rar', '*.so', '*.dll', '*.dylib', '*.exe', '*.bin',
      '*.wasm', '*.o', '*.a', '*.class', '*.jar', '*.pyc', '*.pyo', '*.node',
    ],
  },
  { id: 'other', label: 'Other', patterns: [] },
]

/** A failure the route reports with its own code. */
function failure(message, code = 'bad-request') {
  const error = new Error(message)
  error.code = code
  return error
}

/**
 * Run one git command, capturing raw stdout.
 * @param {readonly string[]} args - arguments after the shared `-c` overrides.
 * @param {{ cwd: string, env?: Record<string, string>, timeout?: number }} options - run options.
 * @returns {Promise<{ code: number | null, stdout: Buffer, stderr: string }>}
 */
/** The error one aborted git command rejects with. */
function abortFailure() {
  const error = new Error('The read was cancelled.')
  error.name = 'AbortError'
  error.code = 'ABORTED'
  return error
}

export function git(args, options) {
  return new Promise((resolvePromise, rejectPromise) => {
    if (options.signal?.aborted === true) {
      rejectPromise(abortFailure())
      return
    }
    const child = spawn('git', ['-c', 'core.quotePath=false', '-c', 'color.ui=false', ...args], {
      cwd: options.cwd,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_OPTIONAL_LOCKS: '0',
        ...options.env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const out = []
    const err = []
    let settled = false
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
    }, options.timeout ?? GIT_TIMEOUT_MS)
    const onAbort = () => {
      child.kill('SIGKILL')
    }
    options.signal?.addEventListener('abort', onAbort, { once: true })
    const cleanup = () => {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
    }
    child.stdout.on('data', (chunk) => out.push(chunk))
    child.stderr.on('data', (chunk) => err.push(chunk))
    child.on('error', (error) => {
      if (settled) return
      settled = true
      cleanup()
      rejectPromise(error)
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      cleanup()
      if (options.signal?.aborted === true) {
        rejectPromise(abortFailure())
        return
      }
      resolvePromise({ code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString('utf8') })
    })
  })
}

/**
 * Run one git command that must succeed.
 * @param {readonly string[]} args - arguments.
 * @param {{ cwd: string, env?: Record<string, string>, timeout?: number }} options - run options.
 * @returns {Promise<Buffer>} stdout.
 */
async function gitOk(args, options) {
  const result = await git(args, options)
  if (result.code !== 0) {
    throw failure(`git ${args.slice(0, 2).join(' ')} failed: ${result.stderr.trim() || `exit ${result.code}`}`, 'git-failed')
  }
  return result.stdout
}

/** Whether a path exists. */
async function exists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

/**
 * Parse `git status --porcelain=v2 -z --branch`.
 * @param {string} text - NUL-separated output.
 * @returns {{ branch: { head?: string, oid?: string, upstream?: string, ahead?: number, behind?: number }, files: Array<{ path: string, origPath?: string, x: string, y: string, untracked: boolean, ignored: boolean }> }}
 */
export function parseStatusV2Z(text) {
  const tokens = text.split('\0')
  const branch = {}
  const files = []
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token === '') continue
    if (token.startsWith('# ')) {
      const field = token.slice(2)
      if (field.startsWith('branch.oid ')) branch.oid = field.slice('branch.oid '.length)
      else if (field.startsWith('branch.head ')) branch.head = field.slice('branch.head '.length)
      else if (field.startsWith('branch.upstream ')) branch.upstream = field.slice('branch.upstream '.length)
      else if (field.startsWith('branch.ab ')) {
        const [ahead, behind] = field.slice('branch.ab '.length).split(' ')
        branch.ahead = Number.parseInt(String(ahead).replace('+', ''), 10) || 0
        branch.behind = Math.abs(Number.parseInt(String(behind).replace('-', ''), 10) || 0)
      }
      continue
    }
    const kind = token.charAt(0)
    if (kind === '1') {
      const parts = token.split(' ')
      const path = parts.slice(8).join(' ')
      files.push({ path, x: parts[1].charAt(0), y: parts[1].charAt(1), untracked: false, ignored: false })
      continue
    }
    if (kind === '2') {
      const parts = token.split(' ')
      const path = parts.slice(9).join(' ')
      const origPath = tokens[index + 1]
      index += 1
      files.push({ path, origPath, x: parts[1].charAt(0), y: parts[1].charAt(1), untracked: false, ignored: false })
      continue
    }
    if (kind === 'u') {
      const parts = token.split(' ')
      files.push({ path: parts.slice(10).join(' '), x: 'U', y: 'U', untracked: false, ignored: false })
      continue
    }
    if (kind === '?') {
      files.push({ path: token.slice(2), x: '?', y: '?', untracked: true, ignored: false })
      continue
    }
    if (kind === '!') {
      files.push({ path: token.slice(2), x: '!', y: '!', untracked: false, ignored: true })
    }
  }
  return { branch, files }
}

/**
 * Read one repository's status.
 * @param {string} root - repository top level.
 * @returns {Promise<{ branch: object, files: Array<object> }>}
 */
export async function statusOf(root, signal) {
  const stdout = await gitOk(['status', '--porcelain=v2', '-z', '--branch', '--untracked-files=all', '--find-renames'], { cwd: root, signal })
  return parseStatusV2Z(stdout.toString('utf8'))
}

/**
 * Parse `git diff --name-status -z`.
 * @param {string} text - NUL-separated output.
 * @returns {Array<{ status: string, path: string, origPath?: string }>}
 */
export function parseNameStatusZ(text) {
  const tokens = text.split('\0')
  const files = []
  for (let index = 0; index < tokens.length; index += 1) {
    const status = tokens[index]
    if (status === '') continue
    const path = tokens[index + 1]
    if (path === undefined) break
    index += 1
    if (status.startsWith('R') || status.startsWith('C')) {
      // `R100\0old\0new`: the first path is the original, the second the new one.
      const newPath = tokens[index + 1]
      if (newPath === undefined) break
      index += 1
      files.push({ status: status.charAt(0), path: newPath, origPath: path })
      continue
    }
    files.push({ status: status.charAt(0), path })
  }
  return files
}

/**
 * Parse `git diff --numstat -z`.
 * @param {string} text - NUL-separated output.
 * @returns {Map<string, { additions: number, deletions: number, binary: boolean }>}
 */
export function parseNumstatZ(text) {
  const stats = new Map()
  const tokens = text.split('\0')
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token === '') continue
    const parts = token.split('\t')
    if (parts.length < 3) continue
    const additions = parts[0] === '-' ? 0 : Number.parseInt(parts[0], 10) || 0
    const deletions = parts[1] === '-' ? 0 : Number.parseInt(parts[1], 10) || 0
    const binary = parts[0] === '-' || parts[1] === '-'
    let path = parts.slice(2).join('\t')
    if (path === '') {
      // A rename puts the original and new paths in the next two NUL fields.
      const origPath = tokens[index + 1]
      const nextPath = tokens[index + 2]
      if (nextPath === undefined) break
      index += 2
      path = nextPath
      stats.set(path, { additions, deletions, binary, origPath })
      continue
    }
    stats.set(path, { additions, deletions, binary })
  }
  return stats
}

/**
 * Convert a glob to a regular expression. `**` crosses directories, `*` and
 * `?` stay inside one segment, and a pattern without a slash matches the
 * basename at any depth.
 * @param {string} pattern - glob.
 * @returns {RegExp}
 */
export function globToRegExp(pattern) {
  const normalized = pattern.replace(/\\/gu, '/').replace(/^\.\//u, '')
  let source = ''
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index]
    if (character === '*') {
      if (normalized[index + 1] === '*') {
        index += 1
        if (normalized[index + 1] === '/') {
          index += 1
          source += '(?:.*/)?'
        } else {
          source += '.*'
        }
      } else {
        source += '[^/]*'
      }
      continue
    }
    if (character === '?') {
      source += '[^/]'
      continue
    }
    source += character.replace(/[.+^${}()|[\]\\]/gu, '\\$&')
  }
  if (!normalized.includes('/')) source = `(?:.*/)?${source}`
  return new RegExp(`^${source}$`, 'u')
}

/**
 * Match one path against one pattern.
 * @param {string} pattern - glob.
 * @param {string} path - repository-relative path.
 * @returns {boolean}
 */
export function matchGlob(pattern, path) {
  const candidate = String(path).replace(/\\/gu, '/')
  if (pattern.endsWith('/')) {
    const prefix = pattern.replace(/\/+$/u, '')
    return candidate === prefix || candidate.startsWith(`${prefix}/`) || candidate.includes(`/${prefix}/`)
  }
  try {
    return globToRegExp(pattern).test(candidate)
  } catch {
    return false
  }
}

/**
 * The category id one path belongs to.
 * @param {string} path - repository-relative path.
 * @param {readonly object[]} groups - effective groups.
 * @returns {string}
 */
export function classify(path, groups = DEFAULT_GROUPS) {
  for (const group of groups) {
    for (const pattern of group.patterns ?? []) {
      if (matchGlob(pattern, path)) return group.id
    }
  }
  const catchAll = groups.find((group) => (group.patterns ?? []).length === 0)
  if (catchAll !== undefined) return catchAll.id
  return groups.some((group) => group.id === 'other') ? 'other' : (groups[0]?.id ?? 'other')
}

/**
 * Validate a group list read from a workspace rules file or a tool call.
 * @param {unknown} value - candidate groups.
 * @returns {object[] | undefined}
 */
export function normalizeGroups(value) {
  if (!Array.isArray(value)) return undefined
  const groups = []
  const seen = new Set()
  for (const entry of value) {
    if (entry === null || typeof entry !== 'object') return undefined
    const id = typeof entry.id === 'string' ? entry.id.trim() : ''
    const label = typeof entry.label === 'string' ? entry.label.trim() : ''
    if (id === '' || label === '' || seen.has(id)) return undefined
    seen.add(id)
    const patterns = Array.isArray(entry.patterns)
      ? entry.patterns.filter((pattern) => typeof pattern === 'string' && pattern.trim() !== '').map((pattern) => pattern.trim())
      : []
    groups.push({ id, label, patterns })
  }
  return groups.length === 0 ? undefined : groups
}

/**
 * The groups in force for one workspace: the default set, overridden by the
 * workspace rules file when it exists and parses.
 * @param {string} workspace - workspace root.
 * @returns {Promise<{ groups: object[], source: 'default' | 'workspace', path: string, warning?: string }>}
 */
export async function effectiveGroups(workspace) {
  const path = join(workspace, '.dsh', 'changes-groups.json')
  const text = await readFile(path, 'utf8').catch(() => undefined)
  if (text === undefined) return { groups: DEFAULT_GROUPS, source: 'default', path }
  try {
    const parsed = JSON.parse(text)
    const custom = normalizeGroups(parsed?.groups)
    if (custom === undefined) return { groups: DEFAULT_GROUPS, source: 'default', path, warning: 'The workspace rules file has no valid groups; defaults are in force.' }
    const extendsDefaults = parsed?.extends !== 'none'
    if (!extendsDefaults) return { groups: custom, source: 'workspace', path }
    const byId = new Map(DEFAULT_GROUPS.map((group) => [group.id, group]))
    for (const group of custom) byId.set(group.id, group)
    const ordered = [...custom.map((group) => group.id)]
    for (const group of DEFAULT_GROUPS) if (!byId.has(group.id)) byId.set(group.id, group)
    const groups = []
    for (const id of ordered) groups.push(byId.get(id))
    for (const group of DEFAULT_GROUPS) if (!groups.some((existing) => existing.id === group.id)) groups.push(byId.get(group.id))
    return { groups, source: 'workspace', path }
  } catch {
    return { groups: DEFAULT_GROUPS, source: 'default', path, warning: 'The workspace rules file is not valid JSON; defaults are in force.' }
  }
}

/**
 * Save groups to the workspace rules file.
 * @param {string} workspace - workspace root.
 * @param {object[]} groups - validated groups.
 * @returns {Promise<string>} the written path.
 */
export async function saveGroups(workspace, groups, options = {}) {
  const normalized = normalizeGroups(groups)
  if (normalized === undefined) throw failure('The groups are not a valid list of { id, label, patterns }.')
  const directory = join(workspace, '.dsh')
  await mkdir(directory, { recursive: true })
  const path = join(directory, 'changes-groups.json')
  const body = {
    version: 1,
    extends: options.extendsDefaults === true ? 'default' : 'none',
    groups: normalized.map((group) => ({ id: group.id, label: group.label, patterns: group.patterns })),
  }
  await writeFile(path, `${JSON.stringify(body, null, 2)}\n`, 'utf8')
  return path
}

/**
 * Find every git repository at or below one workspace.
 * @param {string} workspace - absolute workspace root.
 * @param {{ maxDepth?: number, maxDirs?: number }} [options] - scan bounds.
 * @returns {Promise<Array<{ root: string, name: string, relPath: string }>>}
 */
export async function findRepos(workspace, options = {}) {
  const root = resolve(workspace)
  const realRoot = await realpath(root).catch(() => root)
  const maxDepth = options.maxDepth ?? SCAN_DEPTH
  const maxDirs = options.maxDirs ?? SCAN_DIRS
  const found = []
  const visited = new Set()
  const queue = [{ dir: root, depth: 0 }]
  let visitedCount = 0
  while (queue.length > 0 && visitedCount < maxDirs) {
    const { dir, depth } = queue.shift()
    let real
    try {
      real = await realpath(dir)
    } catch {
      continue
    }
    if (visited.has(real)) continue
    visited.add(real)
    visitedCount += 1
    if (await exists(join(dir, '.git'))) found.push(dir)
    if (depth >= maxDepth) continue
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('.')) continue
      if (SKIP_DIRS.has(entry.name)) continue
      queue.push({ dir: join(dir, entry.name), depth: depth + 1 })
    }
  }
  const repos = []
  const seenRoots = new Set()
  // A workspace that is a subdirectory of a repository still has one enclosing
  // repository; report it under `.` so the view shows its changes too.
  const enclosing = await git(['rev-parse', '--show-toplevel'], { cwd: root })
  if (enclosing.code === 0) {
    const top = enclosing.stdout.toString('utf8').trim()
    if (top !== '') {
      const realTop = await realpath(top).catch(() => top)
      const steps = relative(realRoot, realTop)
      if (steps.startsWith('..') || isAbsolute(steps)) {
        seenRoots.add(realTop)
        repos.push({ root: realTop, name: realTop.split(sep).pop() ?? '.', relPath: '.', enclosing: true })
      }
    }
  }
  for (const candidate of found) {
    const result = await git(['rev-parse', '--show-toplevel'], { cwd: candidate })
    if (result.code !== 0) continue
    const top = result.stdout.toString('utf8').trim()
    if (top === '') continue
    const realTop = await realpath(top).catch(() => top)
    if (seenRoots.has(realTop)) continue
    const steps = relative(realRoot, top)
    if (steps !== '' && (steps.startsWith('..') || isAbsolute(steps))) continue
    seenRoots.add(realTop)
    const relPath = steps === '' ? '.' : steps.split(sep).join('/')
    repos.push({ root: realTop, name: relPath === '.' ? (top.split(sep).pop() ?? '.') : (relPath.split('/').pop() ?? relPath), relPath })
  }
  return repos.sort((left, right) => left.relPath.localeCompare(right.relPath))
}

/** Workspaces this process has seen on a session, and the session that names each. */
const knownWorkspaces = new Set()
const sessionWorkspaces = new Map()

/**
 * Record one workspace as session-owned.
 * @param {unknown} cwd - the session working directory.
 * @param {unknown} sessionId - the owning session id.
 */
function rememberWorkspace(cwd, sessionId) {
  if (typeof cwd !== 'string' || cwd === '' || !isAbsolute(cwd)) return
  const workspace = resolve(cwd)
  knownWorkspaces.add(workspace)
  if (typeof sessionId === 'string' && sessionId !== '') sessionWorkspaces.set(sessionId, workspace)
}

/**
 * Resolve a request's workspace, refusing one no session in this process names.
 * @param {{ get?: Function, sessions?: object }} scope - the Host scope.
 * @param {unknown} sessionId - the requesting session.
 * @param {unknown} rawCwd - the requested workspace.
 * @returns {string} the absolute workspace.
 */
function workspaceFor(scope, sessionId, rawCwd) {
  if (typeof rawCwd !== 'string' || rawCwd === '' || !isAbsolute(rawCwd)) {
    throw failure('An absolute workspace path is required.', 'bad-workspace')
  }
  const workspace = resolve(rawCwd)
  if (knownWorkspaces.has(workspace)) return workspace
  const remembered = typeof sessionId === 'string' ? sessionWorkspaces.get(sessionId) : undefined
  if (remembered === workspace) {
    knownWorkspaces.add(workspace)
    return workspace
  }
  let sessions
  try {
    sessions = typeof scope.get === 'function' ? scope.get('sessions') : scope.sessions
  } catch {
    sessions = undefined
  }
  const session = typeof sessionId === 'string' && typeof sessions?.get === 'function'
    ? sessions.get(sessionId)
    : undefined
  if (session?.header?.cwd !== undefined && resolve(session.header.cwd) === workspace) {
    rememberWorkspace(workspace, sessionId)
    return workspace
  }
  throw failure('This workspace is not attached to a session in this process.', 'unknown-workspace')
}

/** Repository scans reused briefly so rapid polls share one walk. */
const scanCache = new Map()

/**
 * Cached {@link findRepos}.
 * @param {string} workspace - absolute workspace root.
 * @returns {Promise<Array<{ root: string, name: string, relPath: string }>>}
 */
async function reposOf(workspace) {
  const key = resolve(workspace)
  const cached = scanCache.get(key)
  const now = Date.now()
  if (cached !== undefined && now - cached.at < SCAN_TTL_MS) return cached.repos
  const repos = await findRepos(key)
  scanCache.set(key, { at: now, repos })
  return repos
}

/**
 * The current HEAD commit of a repository, or undefined before the first commit.
 * @param {string} root - repository top level.
 * @returns {Promise<string | undefined>}
 */
async function headOf(root, signal) {
  const result = await git(['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: root, signal })
  if (result.code !== 0) return undefined
  const oid = result.stdout.toString('utf8').trim()
  return oid === '' ? undefined : oid
}

/**
 * Count the lines of one file without reading it whole.
 * @param {string} path - absolute file path.
 * @returns {Promise<{ additions: number, binary: boolean, bytes: number }>}
 */
async function countLines(path) {
  const info = await stat(path).catch(() => undefined)
  if (info === undefined || !info.isFile()) return { additions: 0, binary: false, bytes: 0 }
  if (info.size > 2 * 1024 * 1024) return { additions: 0, binary: true, bytes: info.size }
  const buffer = await readFile(path)
  if (buffer.includes(0)) return { additions: 0, binary: true, bytes: info.size }
  const text = buffer.toString('utf8')
  const lines = text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  return { additions: lines, binary: false, bytes: info.size }
}

/**
 * One repository's changes against one base.
 * @param {{ root: string, name: string, relPath: string }} repo - repository.
 * @param {string | undefined} base - base commit; undefined means the repository's HEAD.
 * @param {{ groups: object[] }} context - effective groups.
 * @returns {Promise<object>}
 */
export async function repoChanges(repo, base, context) {
  const signal = context.signal
  const [head, status] = await Promise.all([headOf(repo.root, signal), statusOf(repo.root, signal)])
  const baseCommit = base ?? head ?? EMPTY_TREE
  const statusByPath = new Map(status.files.filter((file) => !file.ignored).map((file) => [file.path, file]))
  const files = new Map()

  const nameStatus = parseNameStatusZ((await gitOk(['diff', '--name-status', '-z', '-M', baseCommit, '--'], { cwd: repo.root, signal })).toString('utf8'))
  const numstat = parseNumstatZ((await gitOk(['diff', '--numstat', '-z', '-M', baseCommit, '--'], { cwd: repo.root, signal })).toString('utf8'))
  for (const entry of nameStatus) {
    // `git diff <base>` compares the base tree with the *index*, so a file that
    // exists in the base tree and on disk but never entered the index reads as
    // deleted. The untracked pass below compares the real files instead.
    if (statusByPath.get(entry.path)?.untracked === true) continue
    const stat = numstat.get(entry.path) ?? { additions: 0, deletions: 0, binary: false }
    const flags = statusByPath.get(entry.path)
    files.set(entry.path, {
      path: entry.path,
      oldPath: entry.origPath,
      status: entry.status,
      untracked: false,
      staged: flags === undefined ? false : flags.x !== '.' && flags.x !== '?',
      unstaged: flags === undefined ? false : flags.y !== '.' && flags.y !== '?',
      additions: stat.additions,
      deletions: stat.deletions,
      binary: stat.binary,
      category: classify(entry.path, context.groups),
    })
  }
  for (const entry of status.files) {
    if (entry.ignored) continue
    if (entry.untracked) {
      const category = classify(entry.path, context.groups)
      if (await pathInBase(repo.root, baseCommit, entry.path, context.signal)) {
        // The file was already untracked at the base: report only its delta.
        const delta = await compareUntrackedWithBase(repo.root, baseCommit, entry.path, context.signal)
        if (delta === undefined) continue
        files.set(entry.path, {
          path: entry.path,
          status: delta.deletions > 0 && delta.additions === 0 ? 'D' : 'M',
          untracked: true,
          staged: false,
          unstaged: true,
          additions: delta.additions,
          deletions: delta.deletions,
          binary: delta.binary,
          category,
        })
        continue
      }
      const counted = await countLines(join(repo.root, entry.path))
      files.set(entry.path, {
        path: entry.path,
        status: 'A',
        untracked: true,
        staged: false,
        unstaged: true,
        additions: counted.additions,
        deletions: 0,
        binary: counted.binary,
        category,
      })
      continue
    }
    const existing = files.get(entry.path)
    if (existing !== undefined) {
      existing.staged = entry.x !== '.'
      existing.unstaged = entry.y !== '.'
      if (entry.origPath !== undefined && existing.oldPath === undefined) existing.oldPath = entry.origPath
    }
  }

  const rows = [...files.values()].sort((left, right) => left.path.localeCompare(right.path))
  const limited = rows.slice(0, MAX_FILES)
  const totals = limited.reduce((accumulator, file) => ({
    files: accumulator.files + 1,
    additions: accumulator.additions + file.additions,
    deletions: accumulator.deletions + file.deletions,
  }), { files: 0, additions: 0, deletions: 0 })
  return {
    ...repo,
    head: head ?? null,
    base: baseCommit,
    branch: status.branch,
    files: limited,
    totals,
    truncated: rows.length > limited.length,
  }
}

/**
 * The checkpoints recorded for one session across repositories.
 * @param {string} sessionId - session id.
 * @param {readonly { root: string }[]} repos - repositories up to their top level.
 * @returns {Promise<Array<{ turn: number, at?: number, repos: Record<string, string> }>>}
 */
export async function checkpointsOf(sessionId, repos) {
  const byTurn = new Map()
  const safeId = sanitizeRefPart(sessionId)
  for (const repo of repos) {
    const result = await git(['for-each-ref', `--format=%(refname)%00%(objectname)%00%(contents:subject)`, `${REF_PREFIX}/${safeId}/`], { cwd: repo.root })
    if (result.code !== 0) continue
    for (const line of result.stdout.toString('utf8').split('\n')) {
      if (line.trim() === '') continue
      const [refname, commit, subject] = line.split('\0')
      if (refname === undefined || commit === undefined) continue
      const segment = refname.slice(refname.lastIndexOf('/') + 1)
      const dashed = /-([0-9]+)$/u.exec(segment)
      const own = segment.startsWith(`${repoRefKey(repo.root)}-`)
      const legacy = dashed === null && /^[0-9]+$/u.test(segment)
      if (!own && !legacy) continue
      const turn = Number.parseInt(dashed === null ? segment : dashed[1], 10)
      if (!Number.isFinite(turn)) continue
      let entry = byTurn.get(turn)
      if (entry === undefined) {
        entry = { turn, repos: {} }
        byTurn.set(turn, entry)
      }
      entry.repos[repo.root] = commit
      if (entry.at === undefined && subject !== undefined) {
        try {
          const meta = JSON.parse(subject)
          if (typeof meta.at === 'number') entry.at = meta.at
        } catch {
          // A commit message that is not our JSON is still a valid checkpoint.
        }
      }
    }
  }
  return [...byTurn.values()].sort((left, right) => left.turn - right.turn)
}

/** A short, stable key for one repository path, so linked worktrees never share a ref. */
function repoRefKey(root) {
  return createHash('sha1').update(String(root)).digest('hex').slice(0, 10)
}

/** A ref-safe session part. */
function sanitizeRefPart(value) {
  return String(value).replace(/[^A-Za-z0-9._-]/gu, '_')
}

/**
 * Drop `undefined` fields and other non-JSON values so a tool result is lossless
 * JSON, which the tool layer validates.
 * @template T
 * @param {T} value - candidate value.
 * @returns {T}
 */
function jsonSafe(value) {
  return JSON.parse(JSON.stringify(value))
}

/**
 * Create one turn checkpoint in every repository under a workspace.
 * @param {object} session - the live Session.
 * @param {number} turn - turn number.
 * @param {(message: string) => void} [warn] - warning sink.
 * @returns {Promise<void>}
 */
export async function checkpointTurn(session, turn, warn = () => {}) {
  const header = session?.header ?? {}
  const cwd = header.cwd
  if (typeof cwd !== 'string' || cwd === '') return
  rememberWorkspace(cwd, session.id)
  if (header.origin === 'subagent' || (header.delegationDepth ?? 0) > 0) return
  const safeId = sanitizeRefPart(session.id)
  const repos = await findRepos(cwd).catch(() => [])
  for (const repo of repos) {
    const ref = `${REF_PREFIX}/${safeId}/${repoRefKey(repo.root)}-${turn}`
    const existing = await git(['rev-parse', '--verify', '--quiet', ref], { cwd: repo.root })
    if (existing.code === 0) continue
    const scratch = await mkdtemp(join(tmpdir(), 'dsh-changes-')).catch(() => undefined)
    if (scratch === undefined) return
    try {
      const env = { GIT_INDEX_FILE: join(scratch, 'index') }
      // Seed the scratch index from HEAD first: `git add --all` on an empty
      // index skips files that are tracked but match .gitignore rules (common
      // for generated *.out files committed with `git add -f`). Those files
      // would then look "added" in every since-last-message diff.
      await git(['read-tree', 'HEAD'], { cwd: repo.root, env })
      await gitOk(['add', '--all', '--ignore-errors'], { cwd: repo.root, env })
      const tree = (await gitOk(['write-tree'], { cwd: repo.root, env })).toString('utf8').trim()
      const message = JSON.stringify({ plugin: 'dsh-changes', session: session.id, turn, at: Date.now(), cwd })
      const commit = (await gitOk(['commit-tree', tree, '-m', message], {
        cwd: repo.root,
        env: { ...env, ...IDENTITY },
      })).toString('utf8').trim()
      await gitOk(['update-ref', ref, commit], { cwd: repo.root })
      await pruneCheckpoints(repo.root, safeId).catch(() => {})
    } catch (error) {
      warn(`checkpoint of ${repo.root} for turn ${turn} failed: ${String(error?.message ?? error)}`)
    } finally {
      await rm(scratch, { recursive: true, force: true }).catch(() => {})
    }
  }
}

/**
 * Drop checkpoints beyond {@link KEEP_CHECKPOINTS}, oldest turns first.
 * @param {string} root - repository top level.
 * @param {string} safeId - ref-safe session id.
 * @returns {Promise<void>}
 */
async function pruneCheckpoints(root, safeId) {
  const result = await git(['for-each-ref', '--format=%(refname)', `${REF_PREFIX}/${safeId}/`], { cwd: root })
  if (result.code !== 0) return
  const ownKey = `${repoRefKey(root)}-`
  const turns = result.stdout.toString('utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((ref) => {
      const segment = ref.slice(ref.lastIndexOf('/') + 1)
      return { ref, segment }
    })
    .filter(({ segment }) => segment.startsWith(ownKey))
    .map(({ ref, segment }) => ({ ref, turn: Number.parseInt(segment.slice(ownKey.length), 10) }))
    .filter(({ turn }) => Number.isFinite(turn))
    .sort((left, right) => left.turn - right.turn)
  for (const { ref } of turns.slice(0, Math.max(0, turns.length - KEEP_CHECKPOINTS))) {
    await git(['update-ref', '-d', ref], { cwd: root }).catch(() => {})
  }
}

/**
 * Whether a base commit contains one path.
 * @param {string} root - repository top level.
 * @param {string} base - base commit.
 * @param {string} path - repository-relative path.
 * @param {AbortSignal} [signal] - caller cancellation.
 * @returns {Promise<boolean>}
 */
async function pathInBase(root, base, path, signal) {
  if (base === EMPTY_TREE) return false
  const result = await git(['cat-file', '-e', `${base}:${path}`], { cwd: root, signal })
  return result.code === 0
}

/**
 * Compare one file with the version the base commit holds. Untracked files that
 * already existed at the checkpoint are not "added": only their own delta is
 * reported, which keeps a since-last-message view honest.
 * @param {string} root - repository top level.
 * @param {string} base - base commit.
 * @param {string} relPath - repository-relative path.
 * @param {AbortSignal} [signal] - caller cancellation.
 * @param {boolean} [patch] - also render the unified diff.
 * @returns {Promise<{ additions: number, deletions: number, binary: boolean, diff?: string } | undefined>}
 *   undefined when the file is byte-identical to the base version.
 */
async function compareUntrackedWithBase(root, base, relPath, signal, patch = false) {
  const absolute = join(root, relPath)
  const workBuffer = await readFile(absolute).catch(() => undefined)
  if (workBuffer === undefined) return undefined
  const baseBuffer = await git(['show', `${base}:${relPath}`], { cwd: root, signal })
  if (baseBuffer.code !== 0) return undefined
  const before = baseBuffer.stdout
  if (before.equals(workBuffer)) return undefined
  if (before.includes(0) || workBuffer.includes(0)) {
    return { additions: 0, deletions: 0, binary: true, ...(patch ? { diff: `diff --git a/${relPath} b/${relPath}\nBinary file ${relPath} changed (${before.length} → ${workBuffer.length} bytes)\n` } : {}) }
  }
  const scratch = await mkdtemp(join(tmpdir(), 'dsh-changes-'))
  try {
    const beforePath = join(scratch, 'before')
    const afterPath = join(scratch, 'after')
    await writeFile(beforePath, before)
    await writeFile(afterPath, workBuffer)
    const result = await git(['diff', '--no-index', '--no-color', '--unified=3', '--', beforePath, afterPath], { cwd: scratch, signal })
    // `--no-index` exits 1 when the files differ, which is the expected case.
    if (result.code !== 0 && result.code !== 1) throw failure(`git diff failed: ${result.stderr.trim()}`, 'git-failed')
    const text = result.stdout.toString('utf8')
    let additions = 0
    let deletions = 0
    for (const line of text.split('\n')) {
      if (line.startsWith('+') && !line.startsWith('+++')) additions += 1
      else if (line.startsWith('-') && !line.startsWith('---')) deletions += 1
    }
    if (!patch) return { additions, deletions, binary: false }
    const rewritten = text
      .replace(/^diff --git a\/.*? b\/.*$/mu, `diff --git a/${relPath} b/${relPath}`)
      .replace(/^--- a\/.*$/mu, `--- a/${relPath}`)
      .replace(/^\+\+\+ b\/.*$/mu, `+++ b/${relPath}`)
    return { additions, deletions, binary: false, diff: rewritten }
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * Build a unified diff for a file that git does not track.
 * @param {string} root - repository top level.
 * @param {string} relPath - repository-relative path.
 * @returns {Promise<{ diff: string, binary: boolean, truncated: boolean }>}
 */
async function untrackedDiff(root, relPath) {
  const absolute = join(root, relPath)
  const info = await stat(absolute).catch(() => undefined)
  if (info === undefined) return { diff: '', binary: false, truncated: false }
  if (info.size > MAX_DIFF_BYTES) {
    return { diff: `diff --git a/${relPath} b/${relPath}\nnew file mode 100644\n--- /dev/null\n+++ b/${relPath}\n\n(File is larger than ${Math.round(MAX_DIFF_BYTES / 1024)} KiB; open it in the sidebar to read it.)\n`, binary: false, truncated: true }
  }
  const buffer = await readFile(absolute)
  if (buffer.includes(0)) {
    return { diff: `diff --git a/${relPath} b/${relPath}\nnew file mode 100644\nBinary file ${relPath} (${info.size} bytes)\n`, binary: true, truncated: false }
  }
  const text = buffer.toString('utf8')
  const lines = text === '' ? [] : text.split('\n')
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  const header = `diff --git a/${relPath} b/${relPath}\nnew file mode 100644\n--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${lines.length} @@\n`
  return { diff: header + lines.map((line) => `+${line}`).join('\n') + (lines.length > 0 ? '\n' : ''), binary: false, truncated: false }
}

/**
 * The unified diff of one changed file.
 * @param {{ root: string, relPath: string }} repo - repository.
 * @param {string} path - repository-relative path.
 * @param {string | undefined} base - base commit; undefined means HEAD.
 * @returns {Promise<{ diff: string, binary: boolean, truncated: boolean, base: string }>}
 */
export async function fileDiff(repo, path, base, signal) {
  const absolute = resolve(repo.root, path)
  const steps = relative(repo.root, absolute)
  if (steps === '' || steps.startsWith('..') || isAbsolute(steps)) {
    throw failure('The file is outside the repository.', 'outside-repo')
  }
  const realRoot = await realpath(repo.root).catch(() => repo.root)
  const info = await stat(absolute).catch(() => undefined)
  if (info !== undefined) {
    if (!info.isFile()) throw failure('The path is not a regular file.', 'not-a-file')
    const resolved = await realpath(absolute).catch(() => absolute)
    const resolvedSteps = relative(realRoot, resolved)
    if (resolvedSteps.startsWith('..') || isAbsolute(resolvedSteps)) {
      throw failure('The file resolves outside the repository.', 'outside-repo')
    }
  }
  const head = await headOf(repo.root, signal)
  const baseCommit = base ?? head ?? EMPTY_TREE
  const tracked = await git(['ls-files', '--error-unmatch', '--', path], { cwd: repo.root, signal })
  if (tracked.code !== 0) {
    if (await pathInBase(repo.root, baseCommit, path, signal)) {
      const comparison = await compareUntrackedWithBase(repo.root, baseCommit, path, signal, true)
      if (comparison === undefined) return { diff: '', binary: false, truncated: false, base: baseCommit }
      const text = comparison.diff ?? ''
      const truncated = text.length > MAX_DIFF_BYTES
      return {
        diff: truncated ? `${text.slice(0, MAX_DIFF_BYTES)}\n\n(Diff truncated at ${Math.round(MAX_DIFF_BYTES / 1024)} KiB.)\n` : text,
        binary: comparison.binary,
        truncated,
        base: baseCommit,
      }
    }
    const result = await untrackedDiff(repo.root, path)
    return { ...result, base: baseCommit }
  }
  const result = await git(['diff', '--no-color', '--no-ext-diff', '--unified=3', '-M', baseCommit, '--', path], { cwd: repo.root, signal })
  if (result.code !== 0) throw failure(`git diff failed: ${result.stderr.trim()}`, 'git-failed')
  const binary = result.stdout.includes(0) || /^Binary files /mu.test(result.stdout.toString('utf8'))
  const text = result.stdout.toString('utf8')
  const truncated = text.length > MAX_DIFF_BYTES
  return {
    diff: truncated ? `${text.slice(0, MAX_DIFF_BYTES)}\n\n(Diff truncated at ${Math.round(MAX_DIFF_BYTES / 1024)} KiB.)\n` : text,
    binary,
    truncated,
    base: baseCommit,
  }
}

/**
 * A category proposal derived from the files currently changed. It is a
 * starting point for the model, which refines labels and patterns and then
 * saves the result.
 * @param {readonly { path: string, category: string }[]} files - changed files.
 * @param {readonly object[]} groups - current groups.
 * @returns {{ groups: Array<{ id: string, label: string, patterns: string[] }>, unmatched: number }}
 */
export function suggestGroups(files, groups = DEFAULT_GROUPS) {
  const byExtension = new Map()
  for (const file of files) {
    const path = String(file.path ?? '')
    const base = path.slice(path.lastIndexOf('/') + 1)
    const dot = base.lastIndexOf('.')
    const extension = dot > 0 ? base.slice(dot).toLowerCase() : '(no extension)'
    const entry = byExtension.get(extension) ?? { count: 0, examples: [] }
    entry.count += 1
    if (entry.examples.length < 3 && !entry.examples.includes(path)) entry.examples.push(path)
    byExtension.set(extension, entry)
  }
  const buckets = new Map()
  for (const [extension, entry] of byExtension) {
    const kind = categoryOfExtension(extension, groups)
    const bucket = buckets.get(kind) ?? { id: kind, patterns: new Set(), examples: [] }
    if (extension !== '(no extension)') bucket.patterns.add(`*${extension}`)
    bucket.examples.push(...entry.examples.slice(0, 2))
    buckets.set(kind, bucket)
  }
  const proposals = []
  const unmatched = []
  for (const [kind, bucket] of buckets) {
    const definition = groups.find((group) => group.id === kind)
    if (definition === undefined) {
      unmatched.push(...bucket.examples)
      continue
    }
    proposals.push({ id: kind, label: definition.label, patterns: [...bucket.patterns], examples: bucket.examples.slice(0, 3) })
  }
  if (unmatched.length > 0 && proposals.length < 8) {
    proposals.push({ id: 'other', label: 'Other', patterns: ['*'], examples: unmatched.slice(0, 3) })
  }
  return { groups: proposals, unmatched: unmatched.length }
}

/** The category one extension belongs to under the current groups. */
function categoryOfExtension(extension, groups) {
  const sample = extension === '(no extension)' ? 'x' : `x${extension}`
  return classify(sample, groups)
}

/**
 * Compose the label for one mode.
 * @param {string} mode - requested mode.
 * @param {number | undefined} turn - explicit turn.
 * @returns {string}
 */
function modeLabel(mode, turn) {
  if (mode === 'worktree') return 'Uncommitted changes'
  if (mode === 'session') return 'Since session start'
  if (mode === 'turn') return `Since turn ${turn ?? '?'}`
  return 'Since last message'
}

/**
 * Resolve the base commits for one mode across repositories.
 * @param {string} mode - one of `worktree`, `last-message`, `session`, `turn`.
 * @param {number | undefined} turn - explicit turn for `turn`.
 * @param {readonly object[]} repos - repositories.
 * @param {string} sessionId - session id.
 * @returns {Promise<{ available: boolean, reason?: string, mode: string, turn?: number, label: string, bases: Map<string, string>, checkpoints: Array<object> }>}
 */
export async function resolveBases(mode, turn, repos, sessionId) {
  const label = modeLabel(mode, turn)
  if (mode === 'worktree') {
    const bases = new Map()
    for (const repo of repos) bases.set(repo.root, await headOf(repo.root) ?? EMPTY_TREE)
    return { available: true, mode, label, bases, checkpoints: [] }
  }
  const checkpoints = await checkpointsOf(sessionId, repos)
  const target = mode === 'session'
    ? checkpoints[0]
    : mode === 'turn'
      ? checkpoints.find((checkpoint) => checkpoint.turn === turn) ?? checkpoints[checkpoints.length - 1]
      : checkpoints[checkpoints.length - 1]
  if (target === undefined) {
    const bases = new Map()
    for (const repo of repos) bases.set(repo.root, await headOf(repo.root) ?? EMPTY_TREE)
    return {
      available: false,
      reason: 'no-checkpoint',
      mode: 'worktree',
      label,
      bases,
      checkpoints,
    }
  }
  const bases = new Map()
  for (const repo of repos) {
    const commit = target.repos[repo.root]
    bases.set(repo.root, commit ?? await headOf(repo.root) ?? EMPTY_TREE)
  }
  return { available: true, mode, turn: target.turn, label, bases, checkpoints }
}

/**
 * The whole overview payload one poll of the view needs.
 * @param {{ cwd: string, sessionId: string, mode?: string, turn?: number }} request - request inputs.
 * @returns {Promise<object>}
 */
export async function overviewOf(request, options = {}) {
  const workspace = resolve(String(request.cwd ?? ''))
  const info = await stat(workspace).catch(() => undefined)
  if (info === undefined || !info.isDirectory()) throw failure('The workspace directory does not exist.', 'missing-workspace')
  const repos = await reposOf(workspace)
  const groupsInfo = await effectiveGroups(workspace)
  const resolved = await resolveBases(request.mode ?? 'last-message', request.turn, repos, String(request.sessionId ?? ''))
  const rows = []
  for (const repo of repos) {
    const base = resolved.bases.get(repo.root)
    try {
      rows.push(await repoChanges(repo, base, { groups: groupsInfo.groups, signal: options.signal }))
    } catch (error) {
      rows.push({ ...repo, files: [], totals: { files: 0, additions: 0, deletions: 0 }, error: String(error?.message ?? error) })
    }
  }
  const totals = rows.reduce((accumulator, repo) => ({
    files: accumulator.files + (repo.totals?.files ?? 0),
    additions: accumulator.additions + (repo.totals?.additions ?? 0),
    deletions: accumulator.deletions + (repo.totals?.deletions ?? 0),
    repos: accumulator.repos + 1,
  }), { files: 0, additions: 0, deletions: 0, repos: 0 })
  return {
    workspace,
    repos: rows,
    totals,
    mode: {
      requested: request.mode ?? 'last-message',
      effective: resolved.available ? resolved.mode : 'worktree',
      label: resolved.label,
      available: resolved.available,
      turn: resolved.turn,
      ...(resolved.reason === undefined ? {} : { reason: resolved.reason }),
      note: resolved.available
        ? undefined
        : request.mode === 'worktree'
          ? undefined
          : 'No checkpoint for this session yet — the session started before dsh-changes was installed, or its turns ran inside a subagent. Showing uncommitted changes instead.',
    },
    checkpoints: resolved.checkpoints,
    groups: groupsInfo.groups,
    groupsSource: groupsInfo.source,
    groupsPath: groupsInfo.path,
    ...(groupsInfo.warning === undefined ? {} : { warning: groupsInfo.warning }),
    scannedAt: Date.now(),
  }
}

/**
 * Read one JSON request body under the route's size cap.
 * @param {import('node:http').IncomingMessage} request - the incoming request.
 * @returns {Promise<object>}
 */
async function readJsonBody(request) {
  const chunks = []
  let total = 0
  for await (const chunk of request) {
    total += chunk.length
    if (total > MAX_REQUEST_BYTES) throw failure('The request body is too large.', 'too-large')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  return text === '' ? {} : JSON.parse(text)
}

/**
 * Dispatch one view request.
 * @param {{ connection: object }} scope - the Host context carrying the services.
 * @param {import('node:http').IncomingMessage} request - the incoming request.
 * @param {import('node:http').ServerResponse} response - the response to complete.
 * @returns {Promise<unknown>}
 */
async function handle(scope, request, response) {
  const send = (status, payload) => {
    if (response.writableEnded) return
    response.statusCode = status
    response.setHeader('content-type', 'application/json; charset=utf-8')
    response.setHeader('cache-control', 'no-store')
    response.end(JSON.stringify(payload))
  }
  try {
    const connection = scope.connection
    const rejection = connection !== undefined && typeof connection.requestRejection === 'function'
      ? connection.requestRejection(request)
      : undefined
    if (rejection !== undefined) {
      return send(rejection, {
        ok: false,
        error: rejection === 401
          ? 'This browser is not signed in.'
          : 'This page is not allowed to call the API.',
      })
    }
    if (request.method !== 'POST') return send(405, { ok: false, error: 'Use POST.' })
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    const operation = pathname.startsWith(ROUTE) ? pathname.slice(ROUTE.length) : ''
    const body = await readJsonBody(request)

    if (operation === '/overview') {
      const workspace = workspaceFor(scope, body.sessionId, body.cwd)
      return send(200, { ok: true, ...(await overviewOf({ ...body, cwd: workspace })) })
    }

    if (operation === '/diff') {
      if (typeof body.path !== 'string' || body.path === '') return send(400, { ok: false, error: 'A file path is required.' })
      const workspace = workspaceFor(scope, body.sessionId, body.cwd)
      const repos = await reposOf(workspace)
      const repo = repos.find((candidate) => candidate.relPath === (body.repo ?? '.')) ?? repos.find((candidate) => candidate.root === body.repo) ?? (repos.length === 1 ? repos[0] : undefined)
      if (repo === undefined) return send(404, { ok: false, error: 'That repository is not under this workspace.' })
      const resolved = await resolveBases(body.mode ?? 'last-message', body.turn, [repo], String(body.sessionId ?? ''))
      const result = await fileDiff(repo, body.path, resolved.bases.get(repo.root))
      return send(200, { ok: true, repo: repo.relPath, path: body.path, ...result })
    }

    if (operation === '/groups') {
      const workspace = workspaceFor(scope, body.sessionId, body.cwd)
      if (body.save === true) {
        const path = await saveGroups(workspace, body.groups)
        return send(200, { ok: true, ...(await effectiveGroups(workspace)), saved: path })
      }
      return send(200, { ok: true, ...(await effectiveGroups(workspace)) })
    }

    if (operation === '/suggest') {
      const workspace = workspaceFor(scope, body.sessionId, body.cwd)
      const overview = await overviewOf({ ...body, cwd: workspace })
      const files = overview.repos.flatMap((repo) => repo.files.map((file) => ({ ...file, repo: repo.relPath })))
      return send(200, { ok: true, files: files.length, ...suggestGroups(files, overview.groups) })
    }

    return send(404, { ok: false, error: 'Unknown operation.' })
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'failed'
    const status = code === 'missing-workspace' ? 404 : code === 'outside-repo' || code === 'unknown-workspace' || code === 'not-a-file' ? 403 : code === 'git-failed' ? 500 : 400
    return send(status, { ok: false, code, error: String(error?.message ?? error) })
  }
}

/**
 * The compact payload the `changes` tool returns to the model and the chat card.
 * @param {object} overview - {@link overviewOf} result.
 * @returns {object}
 */
export function toolSummary(overview) {
  const groups = new Map()
  for (const repo of overview.repos) {
    for (const file of repo.files) {
      const entry = groups.get(file.category) ?? { id: file.category, files: 0, additions: 0, deletions: 0 }
      entry.files += 1
      entry.additions += file.additions
      entry.deletions += file.deletions
      groups.set(file.category, entry)
    }
  }
  const labels = new Map(overview.groups.map((group) => [group.id, group.label]))
  return {
    workspace: overview.workspace,
    mode: overview.mode,
    totals: overview.totals,
    repos: overview.repos.map((repo) => ({
      relPath: repo.relPath,
      root: repo.root,
      branch: repo.branch,
      totals: repo.totals,
      ...(repo.error === undefined ? {} : { error: repo.error }),
      files: repo.files.map((file) => ({
        path: file.path,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        binary: file.binary,
        untracked: file.untracked,
        staged: file.staged,
        unstaged: file.unstaged,
        category: file.category,
        categoryLabel: labels.get(file.category) ?? file.category,
      })),
    })),
    groups: [...groups.values()].map((group) => ({ ...group, label: labels.get(group.id) ?? group.id })),
    checkpoints: overview.checkpoints.map((checkpoint) => ({ turn: checkpoint.turn, at: checkpoint.at })),
    ...(overview.warning === undefined ? {} : { warning: overview.warning }),
  }
}

/** The directory the agent should default to when it was not given one. */
function workspaceOf(exec) {
  const agent = exec?.agent
  const header = agent?.session?.header ?? agent?.session
  const cwd = header?.cwd
  return typeof cwd === 'string' && cwd !== '' ? cwd : undefined
}

/**
 * Register the `changes` tool.
 * @param {{ tools: object, effect: Function, logger?: object }} scope - a context carrying the tools service.
 */
function registerTool(scope) {
  scope.effect(() => scope.tools.register({
    name: 'changes',
    description: 'Inspect the git changes of the session workspace. Call it when the user asks what changed, asks for a review or a summary of the work just done, wants to see a diff, or asks which change categories/groups to use. It scans every git repository at or below the workspace (not only the enclosing one) and reports staged, unstaged and untracked files with per-file line counts and a category; the Web UI renders the result as a Changes card and the same data backs the Changes tab. Actions: `summary` (default) returns the grouped change set; `diff` returns the unified diff of one file (`repo` and `path`); `suggest_groups` proposes categories from the files currently changed; `save_groups` writes the supplied groups to `<workspace>/.dsh/changes-groups.json`, which the Changes tab picks up. When `mode` is `last-message` (default) the comparison base is the checkpoint taken at the start of the current or latest turn, so the result is exactly what the agent has done since the user\'s last message; `session` compares against the session\'s first turn; `worktree` compares against HEAD.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['summary', 'diff', 'suggest_groups', 'save_groups'], description: 'Operation to perform. Defaults to `summary`.' },
        workspace: { type: 'string', description: 'Absolute workspace path. Defaults to the calling session working directory.' },
        mode: { type: 'string', enum: ['last-message', 'session', 'worktree', 'turn'], description: 'Comparison base. Defaults to `last-message`.' },
        turn: { type: 'integer', description: 'For `mode: "turn"`: the turn number to compare against.' },
        repo: { type: 'string', description: 'For `diff`: the repository path relative to the workspace (`"."` for the workspace root).' },
        path: { type: 'string', description: 'For `diff`: the file path relative to that repository.' },
        groups: {
          type: 'array',
          description: 'For `save_groups`: the group list to persist.',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              patterns: { type: 'array', items: { type: 'string' } },
            },
            required: ['id', 'label', 'patterns'],
          },
        },
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    presentCall: (args) => ({
      card: 'generic',
      kind: 'read',
      title: args?.action === 'diff' ? 'Read a file diff' : 'Inspect workspace changes',
    }),
    async execute(args, exec) {
      const action = args?.action ?? 'summary'
      const workspace = String(args?.workspace ?? workspaceOf(exec) ?? '')
      if (workspace === '') throw new Error('No workspace: pass `workspace` explicitly.')
      rememberWorkspace(workspace, String(exec?.agent?.id ?? ''))
      if (action === 'diff') {
        const overview = await overviewOf({ cwd: workspace, sessionId: String(exec?.agent?.id ?? ''), mode: args?.mode ?? 'last-message', turn: args?.turn }, { signal: exec?.signal })
        const repos = overview.repos
        const repo = repos.find((candidate) => candidate.relPath === (args?.repo ?? '.')) ?? (repos.length === 1 ? repos[0] : undefined)
        if (repo === undefined) throw new Error(`No repository "${String(args?.repo)}" under ${workspace}.`)
        if (typeof args?.path !== 'string' || args.path === '') throw new Error('Pass `path` to diff.')
        const result = await fileDiff(repo, args.path, repo.base, exec?.signal)
        return jsonSafe({ ok: true, repo: repo.relPath, path: args.path, base: result.base, binary: result.binary, truncated: result.truncated, diff: result.diff })
      }
      if (action === 'suggest_groups') {
        const overview = await overviewOf({ cwd: workspace, sessionId: String(exec?.agent?.id ?? ''), mode: args?.mode ?? 'last-message', turn: args?.turn }, { signal: exec?.signal })
        const files = overview.repos.flatMap((repo) => repo.files.map((file) => ({ ...file, repo: repo.relPath })))
        const proposal = suggestGroups(files, overview.groups)
        return jsonSafe({
          ok: true,
          files: files.length,
          current: overview.groups.map((group) => ({ id: group.id, label: group.label })),
          proposal: proposal.groups,
          unmatched: proposal.unmatched,
          hint: 'Refine the labels and patterns if the workspace has a clearer vocabulary, then call changes with action "save_groups" and this group list.',
        })
      }
      if (action === 'save_groups') {
        const path = await saveGroups(workspace, args?.groups)
        return jsonSafe({ ok: true, saved: path, groups: (await effectiveGroups(workspace)).groups })
      }
      const overview = await overviewOf({ cwd: workspace, sessionId: String(exec?.agent?.id ?? ''), mode: args?.mode ?? 'last-message', turn: args?.turn }, { signal: exec?.signal })
      return jsonSafe({ ok: true, ...toolSummary(overview) })
    },
  }), 'dsh-changes: agent tool')
}

/**
 * Mount the API route, the turn checkpoints and the agent tool.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 */
export function apply(ctx) {
  const inFlight = new Set()
  ctx.inject(['webServer', 'connection'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: ROUTE,
      handler: (request, response) => handle(scope, request, response),
    }), 'dsh-changes: changes route')
  })
  ctx.inject(['tools'], (scope) => {
    registerTool(scope)
  })
  ctx.on('agent/created', ({ agent }) => {
    rememberWorkspace(agent?.session?.header?.cwd, agent?.session?.id)
  })
  ctx.on('session/event', (session, event) => {
    rememberWorkspace(session?.header?.cwd, session?.id)
    if (event?.type !== 'turn/start') return
    const turn = event.data?.turn
    if (typeof turn !== 'number') return
    const key = `${session.id}:${turn}`
    if (inFlight.has(key)) return
    inFlight.add(key)
    checkpointTurn(session, turn, (message) => {
      ctx.logger?.warn(`dsh-changes: ${message}`)
    })
      .catch((error) => {
        ctx.logger?.warn(`dsh-changes: checkpoint failed: ${String(error?.message ?? error)}`)
      })
      .finally(() => {
        inFlight.delete(key)
      })
  })
}

/** Internal helpers for `npm test`; not part of the plugin API. */
export const __test = {
  handle,
  parseStatusV2Z,
  parseNameStatusZ,
  parseNumstatZ,
  globToRegExp,
  matchGlob,
  classify,
  normalizeGroups,
  findRepos,
  repoChanges,
  checkpointsOf,
  checkpointTurn,
  overviewOf,
  fileDiff,
  suggestGroups,
  saveGroups,
  effectiveGroups,
  DEFAULT_GROUPS,
  EMPTY_TREE,
}
