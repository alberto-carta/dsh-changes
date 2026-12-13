# dsh-changes

A **Changes** tab beside **Chat** and **Trajectory**, and a chat card for when the
model is asked directly: every git repository at or below the session workspace,
grouped into categories you can edit, with a real unified-diff reader.

The point is the glance: after the agent does work, open the tab (or ask
"what changed?") and see the files it touched — without leaving the GUI or walking
the folder by hand.

## Preview

![The Changes tab: repositories, mode switch, category groups and a diff](docs/changes-tab.png)

![The changes tool rendered as a chat card](docs/changes-card.png)

These are rendered from the plugin's own components with example data — not
mock-ups. Regenerate them with `npm run preview` (headless Firefox).

## What it shows

- **Every repository under the workspace**, not only the one enclosing it. The
  workspace itself may be a repository, or merely contain several (nested ones
  included); each is reported separately, with its branch and per-file counts.
- **Three comparison lenses**:
  - *Since last message* (default) — the turn checkpoint taken when the current
    or latest turn started, i.e. exactly what the agent did after your prompt.
  - *Since session start* — the first turn's checkpoint.
  - *Uncommitted* — the classic status view: staged, unstaged and untracked files
    against `HEAD`.
- **Categories**: Code, Tests, Config, Data & inputs, Text & docs, Output & logs,
  and Assets & binaries, matched by glob against the file path. Edit them in the
  tab (label + patterns), or group by folder/status instead.
- **Diffs**: a unified diff per file with line numbers, add/remove coloring from
  the host theme tokens, binary and size-limit handling, and an *Open in sidebar*
  action that reveals the file in the right sidebar.
- **A chat card**: the `changes` tool returns structured data that renders as a
  compact card in the conversation — grouped file rows with `+/-` counts, and an
  inline diff when you expand a row.

## Checkpoints

At the start of every top-level turn the host snapshots each repository's work
tree as a commit built through a scratch index. The repository's real index, work
tree, branches and tags are never modified. Checkpoints are anchored under
`refs/dsh-changes/<session>/<worktree-key>-<turn>` (the key separates linked
worktrees) and pruned to the newest 40 turns per session. They make the *since
last message* lens survive a restart of the host.

A file that was already untracked when the checkpoint was taken is compared with
its own checkpoint content, so it appears only once it actually changes — and an
unchanged untracked file never shows up as an addition.

Sessions that started before the plugin was installed, and turns that ran inside
a subagent, have no checkpoint: the tab then says so and falls back to
*Uncommitted* instead of pretending.

## Categories on disk

The default groups can be replaced per workspace with:

```json
{
  "version": 1,
  "extends": "none",
  "groups": [
    { "id": "code", "label": "Code", "patterns": ["*.ts", "*.tsx"] },
    { "id": "data", "label": "Data", "patterns": ["*.csv", "*.parquet"] },
    { "id": "other", "label": "Other", "patterns": [] }
  ]
}
```

That is `<workspace>/.dsh/changes-groups.json`; `extends` is `"default"` to merge
over the shipped groups or `"none"` to replace them.

The first group whose pattern matches claims the file; a group with an empty
pattern list is the catch-all. A pattern without a slash matches the file name at
any depth.

Ask the model for a proposal ("suggest change categories for this workspace") and
it calls the `changes` tool to derive a grouping from the files currently changed,
then writes this file with `save_groups`. The tab picks it up on its next poll.
Local overrides saved from the editor live in the browser's `localStorage` and
take precedence over the workspace file.

## The tool

`changes` — actions:

| Action | Returns |
|---|---|
| `summary` (default) | Grouped change set: repos, files, categories, line counts, checkpoints |
| `diff` | The unified diff of one file (`repo`, `path`) |
| `suggest_groups` | Category proposal derived from the changed files |
| `save_groups` | Writes `.dsh/changes-groups.json` |

`mode` selects the comparison base (`last-message`, `session`, `worktree`,
`turn`). The Web UI renders `summary` as the Changes card.

## Limits

- Read-only for your work: no commit, checkout, stash or reset ever runs, and the
  checkpoint's `git add` writes only a scratch index under the temp directory.
- A turn checkpoint covers the whole work tree, including untracked files that
  `.gitignore` does not exclude; very large trees make the checkpoint slower.
- Untracked diffs are synthesized from the file contents; binary files report a
  placeholder instead of a textual diff.
- Per-file diffs are capped at 512 KiB and the overview at 2 000 files.
- Repository discovery searches six levels down, adds the repository that
  encloses the workspace when there is one, and skips `node_modules`, build
  outputs, virtual environments and other common heavy directories.
- The HTTP route only serves a workspace that a session in this process names, so
  a same-origin client cannot use it to scan or write arbitrary directories.

## Install

This machine installs it as a linked checkout, so edits reload into the running
GUI:

```sh
dsh plugin --profile web add link:/path/to/dsh-changes
```

From a clone, the same command works; `pnpm`'s git spec is accepted too
(`dsh plugin --profile web add github:alberto-carta/dsh-changes`). The bundle is
a profile layer: after installing, hard-refresh the browser once.

## Build and test

Plain ES modules, no build step. The client half is a browser module loaded by
`window.__ModuleLoader__`.

```sh
npm test        # host engine, HTTP route and a DOM-free render of both UI seats
npm run preview # regenerate docs/*.png from the real components (needs firefox)
```

## License

MIT — see [LICENSE](LICENSE).
