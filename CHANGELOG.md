# Changelog

All notable changes to this plugin. The version is the one in `package.json`.

## 0.1.0 — 2026-12-13

First release.

### Added

- **Changes tab** beside Chat and Trajectory: every git repository at or below
  the session workspace, with branch, per-file line counts and a unified-diff
  reader (line numbers, theme-token colors, binary and size handling, *Open in
  sidebar*).
- **Three comparison lenses**: since the last message (a checkpoint taken at the
  start of each turn), since session start, and uncommitted changes against
  `HEAD`.
- **Turn checkpoints** anchored under `refs/dsh-changes/<session>/<worktree>-<turn>`,
  built through a scratch index, pruned to 40 turns per session, and surviving a
  restart of the host.
- **Configurable categories** (Tests, Code, Config, Data & inputs, Text & docs,
  Output & logs, Assets & binaries, Other) with an editor in the tab, a
  workspace rules file at `<workspace>/.dsh/changes-groups.json`, and grouping by
  folder or status instead.
- **`changes` agent tool**: `summary`, `diff`, `suggest_groups` and `save_groups`,
  so the model can answer "what changed?" and propose a category scheme on
  request.
- **Chat card** for the tool result: grouped file rows with `+/-` counts and an
  inline diff per row.
- Reproducible preview renders for the README (`npm run preview`), MIT license,
  repository metadata, and 27 tests (engine, HTTP routes, DOM-free UI render).

### Hardened

- Rename records keep the new path as `path` and the old one as `origPath`.
- A subdirectory workspace reports the repository that encloses it; a symlinked
  workspace resolves to its real root.
- Linked worktrees use distinct checkpoint refs and prune only their own.
- The diff route refuses symlinks that resolve outside the repository; the API
  only serves workspaces a session in the process names.
- Untracked files compare with their checkpoint version instead of reading as
  deleted-then-added.
- Tool results are lossless JSON; cancellation propagates to running git.
- The category editor keeps its draft across polls; overview requests do not
  stack.
