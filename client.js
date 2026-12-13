/**
 * dsh-changes — Client half.
 *
 * A Changes tab beside Chat and Trajectory (the `conversation.view` slot): every
 * git repository under the session workspace, its changed files grouped into
 * configurable categories, and a unified diff reader. The same component powers
 * the compact card the `changes` tool renders inside the chat, so asking the
 * model and opening the tab show the same truth.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-changes',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-changes'
    const API = '/dsh-changes/api'
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    const POLL_MS = 2500
    const LOCAL_KEY_PREFIX = 'dsh-changes:groups:'
    const THEME = 'var(--dsw-alias-'

    const EN = {
      view: 'Changes',
      viewHint: 'Changed files across every git repository under this workspace',
      title: 'Changes',
      emptyWorkspace: 'No git repository is at or below this workspace.',
      emptyWorkspaceHint: 'Commit a folder, or open the workspace that contains your repositories.',
      clean: 'Nothing changed for this comparison.',
      cleanHint: 'The repositories are clean — no staged, unstaged or untracked files.',
      error: 'The changes could not be read: ',
      modeLast: 'Since last message',
      modeSession: 'Since session start',
      modeWorktree: 'Uncommitted',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      search: 'Filter files',
      groupBy: 'Group by',
      byCategory: 'Category',
      byDirectory: 'Folder',
      byStatus: 'Status',
      flat: 'No grouping',
      allRepos: 'All repositories',
      categories: 'Categories',
      files: 'files',
      noMatches: 'No file matches this filter.',
      selectFile: 'Select a changed file to read its diff.',
      selectFileHint: 'The diff compares the working tree with the chosen base.',
      binary: 'Binary file — no textual diff to show.',
      diffTruncated: 'The diff is truncated.',
      openFile: 'Open in sidebar',
      copyPath: 'Copy path',
      copied: 'Path copied.',
      copyPrompt: 'Copy prompt for the agent',
      copyDone: 'Prompt copied — paste it into the chat.',
      promptLine: 'Suggest change categories for this workspace from the files currently changed, then save them with the changes tool.',
      categoriesTitle: 'Change categories',
      categoriesHelp: 'A file joins the first group whose pattern matches it. Patterns are matched against the path inside each repository; a pattern without a slash matches the file name at any depth.',
      save: 'Save locally',
      reset: 'Reset to defaults',
      applyWorkspace: 'Use workspace rules',
      addGroup: 'Add group',
      label: 'Label',
      patterns: 'Patterns, comma separated',
      saved: 'Saved for this workspace.',
      usingDefault: 'Using the default categories.',
      usingLocal: 'Using your custom categories for this workspace.',
      usingWorkspace: 'Using the workspace rules file.',
      noCheckpoint: 'No checkpoint yet for this session — showing uncommitted changes instead.',
      turnLabel: 'Turn',
      checkpointLabel: 'Checkpoint',
      noChanges: 'No changes',
      changed: 'changed',
      added: 'added',
      deleted: 'deleted',
      status: 'Status',
      repository: 'Repository',
      later: 'more',
      showMore: 'Show all',
      close: 'Close',
      loading: 'Loading…',
      warmup: 'Reading the repositories…',
      baseHead: 'against HEAD',
      baseTurn: 'against the start of turn {turn}',
      baseLast: 'against the start of your last message',
      baseSession: 'against the start of the session',
      noRepoSelected: 'No repository selected.',
    }

    const IT = {
      view: 'Modifiche',
      viewHint: 'File modificati in ogni repository git sotto questo workspace',
      title: 'Modifiche',
      emptyWorkspace: 'Nessun repository git in questo workspace o nelle sue cartelle.',
      emptyWorkspaceHint: 'Inizializza un repository, oppure apri il workspace che contiene i tuoi repository.',
      clean: 'Nessuna modifica per questo confronto.',
      cleanHint: 'I repository sono puliti: nessun file in staging, modificato o non tracciato.',
      error: 'Impossibile leggere le modifiche: ',
      modeLast: 'Dall’ultimo messaggio',
      modeSession: 'Dall’inizio sessione',
      modeWorktree: 'Non committate',
      refresh: 'Aggiorna',
      refreshing: 'Aggiornamento…',
      search: 'Filtra i file',
      groupBy: 'Raggruppa per',
      byCategory: 'Categoria',
      byDirectory: 'Cartella',
      byStatus: 'Stato',
      flat: 'Nessun raggruppamento',
      allRepos: 'Tutti i repository',
      categories: 'Categorie',
      files: 'file',
      noMatches: 'Nessun file corrisponde al filtro.',
      selectFile: 'Seleziona un file modificato per leggerne il diff.',
      selectFileHint: 'Il diff confronta l’albero di lavoro con la base scelta.',
      binary: 'File binario: nessun diff testuale da mostrare.',
      diffTruncated: 'Il diff è troncato.',
      openFile: 'Apri nella barra laterale',
      copyPath: 'Copia percorso',
      copied: 'Percorso copiato.',
      copyPrompt: 'Copia prompt per l’agente',
      copyDone: 'Prompt copiato: incollalo nella chat.',
      promptLine: 'Suggerisci le categorie di modifiche per questo workspace dai file attualmente modificati, poi salvale con il tool changes.',
      categoriesTitle: 'Categorie di modifiche',
      categoriesHelp: 'Un file entra nel primo gruppo il cui pattern corrisponde. I pattern sono confrontati con il percorso dentro ogni repository; un pattern senza slash corrisponde al nome del file a qualsiasi profondità.',
      save: 'Salva localmente',
      reset: 'Ripristina i valori predefiniti',
      applyWorkspace: 'Usa le regole del workspace',
      addGroup: 'Aggiungi gruppo',
      label: 'Etichetta',
      patterns: 'Pattern, separati da virgola',
      saved: 'Salvato per questo workspace.',
      usingDefault: 'Categorie predefinite.',
      usingLocal: 'Categorie personalizzate per questo workspace.',
      usingWorkspace: 'Regole del workspace in uso.',
      noCheckpoint: 'Nessun checkpoint per questa sessione: mostro le modifiche non committate.',
      turnLabel: 'Turno',
      checkpointLabel: 'Checkpoint',
      noChanges: 'Nessuna modifica',
      changed: 'modificati',
      added: 'aggiunte',
      deleted: 'rimozioni',
      status: 'Stato',
      repository: 'Repository',
      later: 'altri',
      showMore: 'Mostra tutti',
      close: 'Chiudi',
      loading: 'Caricamento…',
      warmup: 'Lettura dei repository…',
      baseHead: 'rispetto a HEAD',
      baseTurn: 'rispetto all’inizio del turno {turn}',
      baseLast: 'rispetto all’inizio del tuo ultimo messaggio',
      baseSession: 'rispetto all’inizio della sessione',
      noRepoSelected: 'Nessun repository selezionato.',
    }

    /** The default categories, mirrored from the Host so the editor works before the first poll. */
    const DEFAULT_GROUPS = [
      { id: 'tests', label: 'Tests', patterns: ['**/*.test.*', '**/*.spec.*', '**/__tests__/**', '**/test/**', '**/tests/**', '**/*_test.*', '**/test_*.py', '**/*.snap'] },
      {
        id: 'code',
        label: 'Code',
        patterns: ['*.js', '*.mjs', '*.cjs', '*.jsx', '*.ts', '*.tsx', '*.mts', '*.cts', '*.py', '*.pyi', '*.rs', '*.go', '*.c', '*.h', '*.cc', '*.cpp', '*.cxx', '*.hpp', '*.hh', '*.java', '*.kt', '*.kts', '*.rb', '*.php', '*.sh', '*.bash', '*.zsh', '*.fish', '*.swift', '*.cs', '*.fs', '*.scala', '*.lua', '*.vue', '*.svelte', '*.astro', '*.css', '*.scss', '*.sass', '*.less', '*.html', '*.htm', '*.sql', '*.proto', '*.graphql', '*.gql', '*.ex', '*.exs', '*.erl', '*.hrl', '*.hs', '*.ml', '*.mli', '*.dart', '*.zig', '*.nim', '*.pl', '*.pm', '*.ps1', '*.cmake', '*.tf', '*.hcl', '*.nix', '*.clj', '*.cljs', '*.groovy', '*.jl', '*.R'],
      },
      {
        id: 'config',
        label: 'Config',
        patterns: ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'npm-shrinkwrap.json', 'bun.lockb', '*.lock', 'tsconfig*.json', 'jsconfig*.json', '*.yml', '*.yaml', '*.toml', '*.ini', '*.cfg', '*.conf', '.env', '.env.*', '*.env', '.editorconfig', '.gitignore', '.gitattributes', '.npmrc', '.nvmrc', '.python-version', 'Dockerfile*', 'Makefile', 'makefile', '*.mk', 'Cargo.toml', 'Cargo.lock', 'go.mod', 'go.sum', 'pyproject.toml', 'requirements*.txt', 'setup.py', 'setup.cfg', 'Pipfile', 'Gemfile', 'Gemfile.lock', 'composer.json', 'build.gradle*', 'pom.xml', '*.cabal', 'stack.yaml', 'CMakeLists.txt', '.dockerignore'],
      },
      {
        id: 'data',
        label: 'Data & inputs',
        patterns: ['*.csv', '*.tsv', '*.json', '*.jsonl', '*.ndjson', '*.xml', '*.plist', '*.parquet', '*.arrow', '*.feather', '*.npy', '*.npz', '*.h5', '*.hdf5', '*.mat', '*.pkl', '*.pickle', '*.db', '*.sqlite', '*.sqlite3', '*.xlsx', '*.xls', '*.ods', '*.sav', '*.dta', '*.rds', '*.rdata', '*.nc', '*.geojson', '*.shp', '*.gpkg'],
      },
      {
        id: 'docs',
        label: 'Text & docs',
        patterns: ['*.md', '*.mdx', '*.txt', '*.rst', '*.adoc', '*.org', '*.tex', '*.bib', 'LICENSE*', 'LICENCE*', 'NOTICE*', 'README*', 'CHANGELOG*', 'CHANGES*', 'CONTRIBUTING*', 'CODE_OF_CONDUCT*', 'AUTHORS*', 'COPYING*'],
      },
      {
        id: 'output',
        label: 'Output & logs',
        patterns: ['*.log', '*.out', '*.err', '*.stdout', '*.stderr', '*.trace', '*.prof', '*.bench', '*.report', '**/logs/**', '**/coverage/**', '**/dist/**', '**/build/**', '**/out/**', '**/target/**', '**/.pytest_cache/**'],
      },
      {
        id: 'assets',
        label: 'Assets & binaries',
        patterns: ['*.png', '*.jpg', '*.jpeg', '*.gif', '*.webp', '*.avif', '*.ico', '*.svg', '*.bmp', '*.tiff', '*.psd', '*.ai', '*.pdf', '*.woff', '*.woff2', '*.ttf', '*.otf', '*.eot', '*.mp4', '*.webm', '*.mov', '*.avi', '*.mkv', '*.mp3', '*.wav', '*.ogg', '*.flac', '*.zip', '*.tar', '*.gz', '*.tgz', '*.bz2', '*.xz', '*.7z', '*.rar', '*.so', '*.dll', '*.dylib', '*.exe', '*.bin', '*.wasm', '*.o', '*.a', '*.class', '*.jar', '*.pyc', '*.pyo', '*.node'],
      },
      { id: 'other', label: 'Other', patterns: [] },
    ]


    /** Component-local styles; every color is a Host theme token. */
    const styles = {
      root: {
        isolation: 'isolate',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        width: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
        color: 'var(--dsw-alias-label-primary)',
        background: 'var(--dsw-alias-bg-layer-1)',
        fontSize: 13,
      },
      toolbar: {
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 14px',
        borderBottom: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-base)',
        flex: 'none',
      },
      repoRow: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' },
      repoChip: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        height: 24,
        padding: '0 9px',
        borderRadius: 12,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 12,
        cursor: 'pointer',
        maxWidth: 240,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
      },
      repoChipActive: {
        background: 'var(--dsw-alias-bg-layer-2)',
        borderColor: 'var(--dsw-alias-border-l2)',
        color: 'var(--dsw-alias-label-primary)',
      },
      repoChipCount: { color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums' },
      totals: { display: 'inline-flex', gap: 8, fontSize: 12, color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums' },
      filterRow: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
      segmented: {
        display: 'inline-flex',
        padding: 2,
        borderRadius: 8,
        background: 'var(--dsw-alias-bg-layer-2)',
        gap: 2,
        flex: 'none',
      },
      segment: {
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 12,
        padding: '4px 9px',
        borderRadius: 6,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      segmentActive: {
        background: 'var(--dsw-alias-bg-overlay)',
        color: 'var(--dsw-alias-label-primary)',
        boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
      },
      input: {
        height: 26,
        padding: '0 8px',
        borderRadius: 7,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12,
        outline: 'none',
        minWidth: 0,
      },
      selectLabel: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 },
      select: {
        height: 26,
        padding: '0 6px',
        borderRadius: 7,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12,
      },
      dim: { color: 'var(--dsw-alias-label-tertiary)' },
      toast: {
        fontSize: 11.5,
        color: 'var(--dsw-alias-label-secondary)',
        background: 'var(--dsw-alias-bg-layer-2)',
        border: '1px solid var(--dsw-alias-border-l1)',
        padding: '3px 8px',
        borderRadius: 6,
      },
      note: {
        fontSize: 11.5,
        color: 'var(--dsw-alias-state-warn-label)',
        background: 'var(--dsw-alias-state-warn-tertiary)',
        border: '1px solid var(--dsw-alias-state-warn-secondary)',
        padding: '5px 8px',
        borderRadius: 6,
      },
      body: { display: 'flex', flex: 1, minHeight: 0 },
      list: {
        width: 330,
        flex: 'none',
        overflowY: 'auto',
        overflowX: 'hidden',
        borderRight: '1px solid var(--dsw-alias-border-l1)',
        padding: '4px 0 20px',
      },
      listEmpty: { padding: '16px 14px', color: 'var(--dsw-alias-label-tertiary)', fontSize: 12 },
      diffColumn: { display: 'flex', flex: 1, minWidth: 0, minHeight: 0 },
      center: {
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        color: 'var(--dsw-alias-label-secondary)',
        padding: 24,
        textAlign: 'center',
      },
      emptyGlyph: {
        width: 34,
        height: 34,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        color: 'var(--dsw-alias-state-success-primary)',
        background: 'var(--dsw-alias-state-success-tertiary)',
        fontSize: 16,
        marginBottom: 4,
      },
      emptyTitle: { fontSize: 13.5, color: 'var(--dsw-alias-label-primary)' },
      emptyHint: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', maxWidth: 380, lineHeight: 1.5 },
      group: { display: 'flex', flexDirection: 'column' },
      groupHeader: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        width: '100%',
        padding: '5px 10px 5px 8px',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 11.5,
        letterSpacing: 0.02,
        cursor: 'pointer',
        textAlign: 'left',
        position: 'sticky',
        top: 0,
        zIndex: 1,
      },
      groupLabel: { fontWeight: 600, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      groupCount: { color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums' },
      chevron: { display: 'inline-block', width: 10, color: 'var(--dsw-alias-label-tertiary)', transition: 'transform 120ms ease' },
      fileRow: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        width: '100%',
        padding: '3px 10px 3px 22px',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12,
        cursor: 'pointer',
        textAlign: 'left',
        borderRadius: 0,
      },
      fileRowActive: { background: 'var(--dsw-alias-interactive-bg-active)' },
      statusBadge: {
        flex: 'none',
        width: 13,
        textAlign: 'center',
        fontFamily: MONO,
        fontSize: 11,
        fontWeight: 700,
      },
      fileName: { display: 'flex', minWidth: 0, flex: 1, alignItems: 'baseline', gap: 2 },
      fileRepo: { color: 'var(--dsw-alias-label-tertiary)', fontSize: 11, whiteSpace: 'nowrap' },
      filePathText: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', textAlign: 'left' },
      fileStats: { display: 'inline-flex', gap: 5, fontSize: 10.5, flex: 'none', fontVariantNumeric: 'tabular-nums' },
      diffRoot: { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 },
      diffHeader: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 10,
        padding: '8px 12px',
        borderBottom: '1px solid var(--dsw-alias-border-l1)',
        flex: 'none',
      },
      diffPath: { fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      diffMeta: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, fontSize: 11, color: 'var(--dsw-alias-label-secondary)', flexWrap: 'wrap' },
      diffActions: { display: 'inline-flex', gap: 4, flex: 'none' },
      badge: {
        display: 'inline-grid',
        placeItems: 'center',
        minWidth: 15,
        height: 15,
        padding: '0 3px',
        border: '1px solid',
        borderRadius: 4,
        fontFamily: MONO,
        fontSize: 10,
        fontWeight: 700,
      },
      dot: { color: 'var(--dsw-alias-label-tertiary)' },
      diffBody: { flex: 1, overflow: 'auto', padding: '4px 0 24px', fontSize: 11.5, lineHeight: 1.55 },
      diffBodyEmpty: { padding: 20, color: 'var(--dsw-alias-label-tertiary)', fontSize: 12, display: 'flex', alignItems: 'center' },
      diffRow: {
        display: 'grid',
        gridTemplateColumns: '42px 42px 15px 1fr',
        columnGap: 4,
        padding: '0 10px 0 6px',
        fontFamily: MONO,
        fontSize: 11.5,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        lineHeight: 1.55,
      },
      diffNumber: {
        color: 'var(--dsw-alias-label-tertiary)',
        textAlign: 'right',
        userSelect: 'none',
        fontSize: 10.5,
        lineHeight: '1.7',
        fontVariantNumeric: 'tabular-nums',
      },
      diffMark: { color: 'var(--dsw-alias-label-tertiary)', userSelect: 'none', textAlign: 'center' },
      diffText: { minWidth: 0 },
      diffSpacer: { height: 12 },
      absPath: { display: 'none' },
      diffEmpty: {
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        color: 'var(--dsw-alias-label-secondary)',
        padding: 24,
      },
      diffEmptyTitle: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' },
      diffEmptyHint: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' },
      actionButton: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 26,
        height: 26,
        padding: '0 6px',
        borderRadius: 7,
        border: '1px solid transparent',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        fontFamily: 'inherit',
        fontSize: 13,
        cursor: 'pointer',
      },
      editor: {
        marginTop: 4,
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 9,
        background: 'var(--dsw-alias-bg-layer-1)',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        maxHeight: 300,
        overflow: 'auto',
      },
      editorHeader: { display: 'flex', alignItems: 'center', gap: 8 },
      editorTitle: { fontSize: 12.5, fontWeight: 600 },
      editorHelp: { fontSize: 11.5, color: 'var(--dsw-alias-label-tertiary)', lineHeight: 1.5 },
      editorRows: { display: 'flex', flexDirection: 'column', gap: 5 },
      editorRow: { display: 'flex', alignItems: 'center', gap: 6 },
      editorFooter: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
      primaryButton: {
        height: 26,
        padding: '0 12px',
        borderRadius: 7,
        border: '1px solid var(--dsw-alias-brand-primary)',
        background: 'var(--dsw-alias-brand-primary)',
        color: 'var(--dsw-alias-label-primary-inverted)',
        fontSize: 12,
        cursor: 'pointer',
      },
      secondaryButton: {
        height: 26,
        padding: '0 10px',
        borderRadius: 7,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 12,
        cursor: 'pointer',
      },
      card: {
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 10,
        background: 'var(--dsw-alias-bg-layer-1)',
        margin: '6px 0',
        overflow: 'hidden',
        fontSize: 12.5,
        maxWidth: 760,
      },
      cardHeader: {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 11px',
        borderBottom: '1px solid var(--dsw-alias-border-l1)',
      },
      cardIcon: {
        display: 'inline-grid',
        placeItems: 'center',
        width: 20,
        height: 20,
        borderRadius: 6,
        background: 'var(--dsw-alias-bg-layer-2)',
        color: 'var(--dsw-alias-label-secondary)',
        fontSize: 12,
        fontFamily: MONO,
      },
      cardTitle: { fontWeight: 600 },
      cardMode: {
        fontSize: 11,
        color: 'var(--dsw-alias-label-secondary)',
        background: 'var(--dsw-alias-bg-layer-2)',
        borderRadius: 5,
        padding: '1px 6px',
      },
      cardBody: { display: 'flex', flexDirection: 'column', padding: '4px 0 6px' },
      cardFileWrap: { display: 'flex', flexDirection: 'column' },
      cardFile: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        width: '100%',
        padding: '3px 11px',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 12,
        cursor: 'pointer',
        textAlign: 'left',
      },
      cardFileOpen: { background: 'var(--dsw-alias-bg-layer-2)' },
      categoryChip: {
        flex: 'none',
        fontSize: 10.5,
        color: 'var(--dsw-alias-label-secondary)',
        background: 'var(--dsw-alias-bg-layer-2)',
        borderRadius: 4,
        padding: '1px 5px',
        marginLeft: 4,
        whiteSpace: 'nowrap',
      },
      cardOpen: {
        width: 18,
        textAlign: 'center',
        color: 'var(--dsw-alias-label-tertiary)',
        fontSize: 11,
        cursor: 'pointer',
        flex: 'none',
        marginLeft: 6,
      },
      cardDiff: { borderTop: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-base)' },
      cardDiffBody: {
        maxHeight: 340,
        overflow: 'auto',
        padding: '4px 0 10px',
        fontFamily: MONO,
        fontSize: 11,
        lineHeight: 1.5,
      },
      cardDiffEmpty: { padding: '9px 12px', color: 'var(--dsw-alias-label-tertiary)', fontSize: 11.5, display: 'flex', alignItems: 'center' },
      cardFooter: {
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
        padding: '6px 11px 9px',
        borderTop: '1px solid var(--dsw-alias-border-l1)',
      },
    }

    /* ------------------------------------------------------------------ */
    /* Small helpers                                                       */
    /* ------------------------------------------------------------------ */

    /** POST one API operation and normalize its payload. */
    async function post(op, body, signal) {
      const response = await fetch(`${API}/${op}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
        signal,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data?.ok === false) {
        throw new Error(String(data?.error ?? `HTTP ${response.status}`))
      }
      return data
    }

    /** Encode one address segment, keeping drive colons literal. */
    function encodeSegment(segment) {
      return encodeURIComponent(segment).replace(/%3A/gi, ':')
    }

    /** The `dsh-resource://file/session/<id>/<path>` address of one file. */
    function fileAddress(sessionId, path) {
      const normalized = String(path).replace(/\\/gu, '/').replace(/^(?:\.\/)+/u, '')
      return `dsh-resource://file/session/${encodeSegment(sessionId)}/${normalized.split('/').map(encodeSegment).join('/')}`
    }

    /** Format one count. */
    function number(value) {
      return Number.isFinite(value) ? String(value) : '0'
    }

    /** The short status letter of one changed file. */
    function statusLetter(file) {
      if (file.untracked) return 'U'
      const status = String(file.status ?? 'M').charAt(0)
      return status === '' ? 'M' : status
    }

    /** The human status of one changed file. */
    function statusTitle(file) {
      if (file.untracked) return 'Untracked'
      switch (String(file.status ?? 'M').charAt(0)) {
        case 'A': return 'Added'
        case 'D': return 'Deleted'
        case 'R': return 'Renamed'
        case 'C': return 'Copied'
        case 'U': return 'Conflicted'
        case 'T': return 'Type changed'
        default: return file.staged && !file.unstaged ? 'Staged' : 'Modified'
      }
    }

    /** The color of one status letter. */
    function statusColor(file) {
      switch (String(file.status ?? 'M').charAt(0)) {
        case 'A': return 'var(--dsw-alias-state-success-primary)'
        case 'D': return 'var(--dsw-alias-state-error-primary)'
        case 'R':
        case 'C': return 'var(--dsw-alias-state-business-primary)'
        case 'U': return 'var(--dsw-alias-state-warn-primary)'
        default: return file.untracked ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-warn-primary)'
      }
    }

    /** The last path segment. */
    function baseName(path) {
      const parts = String(path).split('/')
      return parts[parts.length - 1] ?? String(path)
    }

    /** The directory part of a repository-relative path. */
    function directoryOf(path) {
      const index = String(path).lastIndexOf('/')
      return index === -1 ? '.' : String(path).slice(0, index)
    }

    /** Convert a glob into the same regular expression the Host uses. */
    function globToRegExp(pattern) {
      const normalized = String(pattern).replace(/\\/gu, '/').replace(/^\.\//u, '')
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

    /** Whether one path matches one pattern. */
    function matchGlob(pattern, path) {
      const candidate = String(path).replace(/\\/gu, '/')
      if (String(pattern).endsWith('/')) {
        const prefix = String(pattern).replace(/\/+$/u, '')
        return candidate === prefix || candidate.startsWith(`${prefix}/`) || candidate.includes(`/${prefix}/`)
      }
      try {
        return globToRegExp(pattern).test(candidate)
      } catch {
        return false
      }
    }

    /** The category id of one path under a group list. */
    function classify(path, groups) {
      for (const group of groups) {
        for (const pattern of group.patterns ?? []) {
          if (matchGlob(pattern, path)) return group.id
        }
      }
      const catchAll = groups.find((group) => (group.patterns ?? []).length === 0)
      if (catchAll !== undefined) return catchAll.id
      return groups.some((group) => group.id === 'other') ? 'other' : (groups[0]?.id ?? 'other')
    }

    /** Read this workspace's local category overrides. */
    function loadLocalGroups(cwd) {
      try {
        const raw = window.localStorage.getItem(LOCAL_KEY_PREFIX + cwd)
        if (raw === null) return null
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed) || parsed.length === 0) return null
        const groups = parsed
          .filter((group) => group !== null && typeof group === 'object' && typeof group.id === 'string' && typeof group.label === 'string')
          .map((group) => ({
            id: group.id,
            label: group.label,
            patterns: Array.isArray(group.patterns) ? group.patterns.filter((pattern) => typeof pattern === 'string') : [],
          }))
        return groups.length === 0 ? null : groups
      } catch {
        return null
      }
    }

    /** Save this workspace's local category overrides; `null` clears them. */
    function saveLocalGroups(cwd, groups) {
      try {
        if (groups === null) window.localStorage.removeItem(LOCAL_KEY_PREFIX + cwd)
        else window.localStorage.setItem(LOCAL_KEY_PREFIX + cwd, JSON.stringify(groups))
        return true
      } catch {
        return false
      }
    }

    /** The diff base label for one mode. */
    function baseLabel(t, mode) {
      if (mode?.requested === 'worktree') return t('baseHead')
      if (mode?.requested === 'session') return t('baseSession')
      if (mode?.requested === 'turn' && mode.turn !== undefined) return String(t('baseTurn')).replace('{turn}', String(mode.turn))
      if (mode?.requested === 'last-message') return t('baseLast')
      if (mode?.turn !== undefined) return String(t('baseTurn')).replace('{turn}', String(mode.turn))
      return t('baseHead')
    }

    /* ------------------------------------------------------------------ */
    /* Diff parsing and rendering                                          */
    /* ------------------------------------------------------------------ */

    /**
     * Turn unified diff text into rows with old/new line numbers.
     * @param {string} diff - unified diff text.
     * @returns {Array<object>}
     */
    function parseUnified(diff) {
      const rows = []
      let oldNumber = 0
      let newNumber = 0
      const lines = String(diff).split('\n')
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index]
        if (line === '' && index === lines.length - 1) continue
        if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('old mode') || line.startsWith('new mode') || line.startsWith('deleted file mode') || line.startsWith('new file mode') || line.startsWith('similarity index') || line.startsWith('rename from') || line.startsWith('rename to') || line.startsWith('Binary files')) {
          rows.push({ kind: 'meta', text: line })
          continue
        }
        if (line.startsWith('--- ') || line.startsWith('+++ ')) {
          rows.push({ kind: 'fileheader', text: line })
          continue
        }
        if (line.startsWith('@@')) {
          const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/u.exec(line)
          if (match !== null) {
            oldNumber = Number.parseInt(match[1], 10)
            newNumber = Number.parseInt(match[3], 10)
          }
          rows.push({ kind: 'hunk', text: line })
          continue
        }
        if (line.startsWith('+')) {
          rows.push({ kind: 'add', text: line.slice(1), oldNumber: null, newNumber })
          newNumber += 1
          continue
        }
        if (line.startsWith('-')) {
          rows.push({ kind: 'del', text: line.slice(1), oldNumber, newNumber: null })
          oldNumber += 1
          continue
        }
        if (line.startsWith('\\')) {
          rows.push({ kind: 'note', text: line })
          continue
        }
        rows.push({ kind: 'ctx', text: line.startsWith(' ') ? line.slice(1) : line, oldNumber, newNumber })
        oldNumber += 1
        newNumber += 1
      }
      return rows
    }

    /** One rendered diff line. */
    function diffLine(row, index) {
      const palette = {
        add: { background: 'var(--dsw-alias-file-diff-added-bg)', color: 'var(--dsw-alias-label-primary)' },
        del: { background: 'var(--dsw-alias-file-diff-deleted-bg)', color: 'var(--dsw-alias-label-primary)' },
        hunk: { background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' },
        meta: { color: 'var(--dsw-alias-label-tertiary)' },
        fileheader: { color: 'var(--dsw-alias-label-tertiary)' },
        note: { color: 'var(--dsw-alias-label-tertiary)' },
        ctx: {},
      }
      const style = palette[row.kind] ?? {}
      return h('div', {
        key: `line-${index}`,
        style: { ...styles.diffRow, ...style },
        'data-kind': row.kind,
      },
      h('span', { style: styles.diffNumber }, row.oldNumber === null || row.oldNumber === undefined ? '' : String(row.oldNumber)),
      h('span', { style: styles.diffNumber }, row.newNumber === null || row.newNumber === undefined ? '' : String(row.newNumber)),
      h('span', { style: styles.diffMark }, row.kind === 'add' ? '+' : row.kind === 'del' ? '−' : ' '),
      h('span', { style: styles.diffText }, row.text))
    }

    /** The unified diff reader. */
    function DiffPane(props) {
      const { t, diff, loading, error, file, sessionId, cwd, onOpen, onCopy, repo } = props
      if (file === undefined || file === null) {
        return h('div', { style: styles.diffEmpty },
          h('div', { style: styles.diffEmptyTitle }, t('selectFile')),
          h('div', { style: styles.diffEmptyHint }, t('selectFileHint')))
      }
      const absolute = repo === undefined ? undefined : `${repo.root}/${file.path}`
      return h('div', { style: styles.diffRoot },
        h('div', { style: styles.diffHeader },
          h('div', { style: { minWidth: 0, flex: 1 } },
            h('div', { style: styles.diffPath, title: file.path }, file.path),
            h('div', { style: styles.diffMeta },
              h('span', { style: { ...styles.badge, color: statusColor(file), borderColor: statusColor(file) } }, statusLetter(file)),
              h('span', null, statusTitle(file)),
              repo === undefined ? null : h('span', { style: styles.dot }, '·'),
              repo === undefined ? null : h('span', { style: styles.dim }, repo.relPath),
              h('span', { style: styles.dot }, '·'),
              h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, `+${number(file.additions)}`),
              h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `−${number(file.deletions)}`),
              h('span', { style: styles.dim }, baseLabel(t, props.mode)))),
          h('div', { style: styles.diffActions },
            h(ActionButton, { label: t('openFile'), title: t('openFile'), disabled: onOpen === undefined, onClick: onOpen }, h(IconOpen)),
            h(ActionButton, { label: t('copyPath'), title: t('copyPath'), onClick: onCopy }, h(IconCopy)))),
        loading
          ? h('div', { style: styles.diffBodyEmpty }, h(Spinner, { size: 12 }), t('loading'))
          : error !== undefined && error !== null
            ? h('div', { style: styles.diffBodyEmpty }, t('error') + String(error))
            : file.binary === true
              ? h('div', { style: styles.diffBodyEmpty }, t('binary'))
              : diff === undefined || diff === null
                ? h('div', { style: styles.diffBodyEmpty }, t('loading'))
                : h('div', { style: styles.diffBody },
                  ...parseUnified(diff).map(diffLine),
                  h('div', { style: styles.diffSpacer })),
        absPathNote(absolute))
    }

    /** A hidden absolute path line (useful with inspect, harmless otherwise). */
    function absPathNote(absolute) {
      return absolute === undefined ? null : h('div', { style: styles.absPath, title: absolute }, absolute)
    }

    /** A compact text action button. */
    function ActionButton(props) {
      return h('button', {
        type: 'button',
        title: props.title,
        'aria-label': props.label,
        disabled: props.disabled === true,
        onClick: props.onClick,
        style: { ...styles.actionButton, ...(props.disabled === true ? { opacity: 0.45, cursor: 'default' } : {}), ...(props.style ?? {}) },
      }, props.children)
    }

    /** The outbound-arrow icon of the diff header's open action. */
function IconOpen() {
  return h('svg', {
    width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
    style: { display: 'block' },
  },
  h('path', {
    d: 'M6.2 3.2H13v6.8M13 3.2 4.6 11.6',
    stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
  }))
}

/** The copy icon of the diff header's path action. */
function IconCopy() {
  return h('svg', {
    width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true',
    style: { display: 'block' },
  },
  h('rect', { x: 5.6, y: 5.6, width: 7.6, height: 7.6, rx: 1.4, stroke: 'currentColor', strokeWidth: 1.3 }),
  h('path', {
    d: 'M10.4 5.6V4.2A1.4 1.4 0 0 0 9 2.8H4.2A1.4 1.4 0 0 0 2.8 4.2V9a1.4 1.4 0 0 0 1.4 1.4h1.4',
    stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round',
  }))
}

/** A small spinner. */
    function Spinner(props) {
      const size = props?.size ?? 13
      return h('span', {
        'aria-hidden': 'true',
        style: {
          display: 'inline-block',
          width: size,
          height: size,
          marginRight: 8,
          borderRadius: '50%',
          border: '1.5px solid var(--dsw-alias-border-l2)',
          borderTopColor: 'var(--dsw-alias-brand-primary)',
          animation: 'dsh-changes-spin 800ms linear infinite',
          verticalAlign: '-2px',
        },
      })
    }

    /* ------------------------------------------------------------------ */
    /* Grouping                                                            */
    /* ------------------------------------------------------------------ */

    /**
     * Group a flat file list for one grouping mode.
     * @param {object[]} files - files across repositories, with `repo` and `category` filled.
     * @param {string} groupBy - `category`, `directory`, `status` or `none`.
     * @param {object[]} groups - effective category groups.
     * @param {Function} t - translate.
     * @returns {Array<{ key: string, label: string, order: number, files: object[] }>}
     */
    function groupFiles(files, groupBy, groups, t) {
      if (groupBy === 'none') return [{ key: 'all', label: '', order: 0, files }]
      const buckets = new Map()
      const labelOf = new Map(groups.map((group, index) => [group.id, { label: group.label, order: index }]))
      for (const file of files) {
        let key
        let label
        let order
        if (groupBy === 'directory') {
          const directory = directoryOf(file.path)
          key = directory
          label = directory === '.' ? baseName(file.repo ?? '') || '.' : directory
          order = 0
        } else if (groupBy === 'status') {
          const title = statusTitle(file)
          key = title
          label = title
          order = ['Added', 'Modified', 'Staged', 'Untracked', 'Renamed', 'Deleted', 'Conflicted'].indexOf(title)
        } else {
          key = file.category ?? 'other'
          label = labelOf.get(key)?.label ?? key
          order = labelOf.get(key)?.order ?? 99
        }
        const bucket = buckets.get(key) ?? { key, label, order, files: [] }
        bucket.files.push(file)
        buckets.set(key, bucket)
      }
      return [...buckets.values()].sort((left, right) => {
        if (left.order !== right.order) return left.order - right.order
        return left.key.localeCompare(right.key)
      })
    }

    /** The status badge of one file row. */
    function StatusBadge(props) {
      return h('span', {
        title: statusTitle(props.file),
        style: { ...styles.statusBadge, color: statusColor(props.file) },
      }, statusLetter(props.file))
    }

    /** One file row in the list. */
    function FileRow(props) {
      const { file, active, showRepo, onClick, t } = props
      return h('button', {
        type: 'button',
        onClick,
        title: `${file.repo ? `${file.repo}/` : ''}${file.path}`,
        style: { ...styles.fileRow, ...(active ? styles.fileRowActive : {}) },
      },
      h(StatusBadge, { file }),
      h('span', { style: styles.fileName },
        showRepo && file.repo ? h('span', { style: styles.fileRepo }, `${file.repo}/`) : null,
        h('span', { style: styles.filePathText }, file.path)),
      h('span', { style: styles.fileStats },
        file.additions > 0 ? h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, `+${number(file.additions)}`) : null,
        file.deletions > 0 ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `−${number(file.deletions)}`) : null))
    }

    /** A collapsible group section. */
    function GroupSection(props) {
      const { group, collapsed, onToggle, renderFile } = props
      const additions = group.files.reduce((sum, file) => sum + (file.additions ?? 0), 0)
      const deletions = group.files.reduce((sum, file) => sum + (file.deletions ?? 0), 0)
      return h('div', { style: styles.group },
        h('button', {
          type: 'button',
          onClick: onToggle,
          style: styles.groupHeader,
          'aria-expanded': collapsed ? 'false' : 'true',
        },
        h('span', { style: { ...styles.chevron, transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)' } }, '▾'),
        h('span', { style: styles.groupLabel }, group.label === '' ? group.key : group.label),
        h('span', { style: styles.groupCount }, number(group.files.length)),
        h('span', { style: { flex: 1 } }),
        h('span', { style: { color: 'var(--dsw-alias-state-success-primary)', fontSize: 11 } }, additions > 0 ? `+${number(additions)}` : ''),
        h('span', { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 11 } }, deletions > 0 ? `−${number(deletions)}` : '')),
        collapsed ? null : h('div', null, ...group.files.map(renderFile)))
    }

    /* ------------------------------------------------------------------ */
    /* Category editor                                                     */
    /* ------------------------------------------------------------------ */

    /** The category editor: reorder-free list of groups with labels and patterns. */
    function CategoryEditor(props) {
      const { t, groups, onSave, onReset, onApplyWorkspace, onClose, onCopyPrompt, usingLocal, usingWorkspace } = props
      const [draft, setDraft] = React.useState(() => groups.map((group) => ({ ...group, patternsText: (group.patterns ?? []).join(', ') })))
      const [note, setNote] = React.useState('')
      // Polling hands over a fresh array every few seconds; reset the draft only
      // when the groups' content actually changed, never on array identity.
      const signature = groups
        .map((group) => `${group.id}\u0000${group.label}\u0000${(group.patterns ?? []).join(',')}`)
        .join('\u0001')
      React.useEffect(() => {
        setDraft(groups.map((group) => ({ ...group, patternsText: (group.patterns ?? []).join(', ') })))
      }, [signature])
      const update = (index, patch) => {
        setDraft((current) => current.map((group, position) => (position === index ? { ...group, ...patch } : group)))
      }
      const save = () => {
        const next = draft
          .map((group) => ({
            id: group.id,
            label: group.label.trim() === '' ? group.id : group.label.trim(),
            patterns: String(group.patternsText ?? '')
              .split(',')
              .map((pattern) => pattern.trim())
              .filter((pattern) => pattern !== ''),
          }))
          .filter((group) => group.id !== '')
        onSave(next)
        setNote(t('saved'))
      }
      return h('div', { style: styles.editor },
        h('div', { style: styles.editorHeader },
          h('div', { style: styles.editorTitle }, t('categoriesTitle')),
          h('div', { style: { flex: 1 } }),
          h('span', { style: styles.dim }, usingLocal ? t('usingLocal') : usingWorkspace ? t('usingWorkspace') : t('usingDefault')),
          h(ActionButton, { label: t('close'), title: t('close'), onClick: onClose }, '✕')),
        h('div', { style: styles.editorHelp }, t('categoriesHelp')),
        h('div', { style: styles.editorRows },
          ...draft.map((group, index) => h('div', { key: group.id, style: styles.editorRow },
            h('input', {
              value: group.label,
              'aria-label': t('label'),
              placeholder: t('label'),
              onChange: (event) => update(index, { label: event.target.value }),
              style: { ...styles.input, width: 130, flex: 'none' },
            }),
            h('input', {
              value: group.patternsText,
              'aria-label': t('patterns'),
              placeholder: t('patterns'),
              onChange: (event) => update(index, { patternsText: event.target.value }),
              style: { ...styles.input, flex: 1, fontFamily: MONO, fontSize: 11 },
            }),
            h(ActionButton, {
              label: 'Remove group',
              title: 'Remove group',
              onClick: () => setDraft((current) => current.filter((_group, position) => position !== index)),
            }, '✕')))),
        h('div', { style: styles.editorFooter },
          h('button', {
            type: 'button',
            style: styles.secondaryButton,
            onClick: () => setDraft((current) => [...current, { id: `custom-${Date.now().toString(36)}`, label: 'New group', patterns: [], patternsText: '' }]),
          }, t('addGroup')),
          h('button', { type: 'button', style: styles.primaryButton, onClick: save }, t('save')),
          h('button', {
            type: 'button',
            style: styles.secondaryButton,
            onClick: () => {
              setDraft(DEFAULT_GROUPS.map((group) => ({ ...group, patternsText: group.patterns.join(', ') })))
              onReset()
            },
          }, t('reset')),
          h('button', { type: 'button', style: styles.secondaryButton, onClick: onApplyWorkspace }, t('applyWorkspace')),
          h('button', { type: 'button', style: styles.secondaryButton, onClick: onCopyPrompt }, t('copyPrompt')),
          h('span', { style: { flex: 1 } }),
          note === '' ? null : h('span', { style: styles.dim }, note)))
    }

    /* ------------------------------------------------------------------ */
    /* The conversation view                                               */
    /* ------------------------------------------------------------------ */

    /** The Changes tab. */
    function ChangesView(props) {
      const t = typeof props?.t === 'function' ? props.t : (key) => key
      const sessionId = props?.sessionId
      const useSessions = typeof props?.useSessions === 'function' ? props.useSessions : () => undefined
      const cwd = useSessions((snapshot) => (sessionId === undefined ? undefined : snapshot?.byId?.[sessionId]?.cwd))
      const [mode, setMode] = React.useState('last-message')
      const [overview, setOverview] = React.useState(undefined)
      const [error, setError] = React.useState(undefined)
      const [loading, setLoading] = React.useState(true)
      const [repoFilter, setRepoFilter] = React.useState('all')
      const [search, setSearch] = React.useState('')
      const [groupBy, setGroupBy] = React.useState('category')
      const [collapsed, setCollapsed] = React.useState(() => new Set())
      const [selected, setSelected] = React.useState(undefined)
      const [diff, setDiff] = React.useState(undefined)
      const [diffError, setDiffError] = React.useState(undefined)
      const [diffLoading, setDiffLoading] = React.useState(false)
      const [localGroups, setLocalGroups] = React.useState(null)
      const [editorOpen, setEditorOpen] = React.useState(false)
      const [copied, setCopied] = React.useState('')
      const requestRef = React.useRef(0)
      const diffRequestRef = React.useRef(0)
      const inFlightRef = React.useRef(false)

      React.useEffect(() => {
        setLocalGroups(cwd === undefined ? null : loadLocalGroups(cwd))
        setSelected(undefined)
        setDiff(undefined)
        setRepoFilter('all')
      }, [cwd])

      const fetchOverview = React.useCallback(async (options = {}) => {
        if (cwd === undefined || cwd === '' || sessionId === undefined) return
        if (inFlightRef.current) return
        inFlightRef.current = true
        const serial = requestRef.current + 1
        requestRef.current = serial
        if (options.quiet !== true) setLoading(true)
        try {
          const data = await post('overview', { cwd, sessionId, mode }, AbortSignal.timeout(20_000))
          if (requestRef.current !== serial) return
          setOverview(data)
          setError(undefined)
        } catch (caught) {
          if (requestRef.current !== serial) return
          if (caught?.name !== 'AbortError' || options.quiet !== true) setError(String(caught?.message ?? caught))
        } finally {
          inFlightRef.current = false
          if (requestRef.current === serial) setLoading(false)
        }
      }, [cwd, sessionId, mode])

      React.useEffect(() => {
        setOverview(undefined)
        void fetchOverview()
      }, [fetchOverview])

      React.useEffect(() => {
        if (cwd === undefined) return undefined
        const tick = () => {
          if (document.visibilityState !== 'visible') return
          void fetchOverview({ quiet: true })
        }
        const interval = window.setInterval(tick, POLL_MS)
        const onVisible = () => {
          if (document.visibilityState === 'visible') tick()
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          window.clearInterval(interval)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [cwd, fetchOverview])

      const groups = localGroups ?? overview?.groups ?? DEFAULT_GROUPS
      const allFiles = React.useMemo(() => {
        const rows = []
        for (const repo of overview?.repos ?? []) {
          for (const file of repo.files ?? []) {
            rows.push({ ...file, repo: repo.relPath, root: repo.root, category: classify(file.path, groups) })
          }
        }
        return rows
      }, [overview, groups])

      const repoOptions = React.useMemo(() => {
        const options = [{ id: 'all', label: `${t('allRepos')}`, count: allFiles.length }]
        for (const repo of overview?.repos ?? []) {
          options.push({ id: repo.relPath, label: repo.relPath === '.' ? baseName(cwd ?? '') || '.' : repo.relPath, count: repo.files.length, branch: repo.branch?.head })
        }
        return options
      }, [overview, allFiles, cwd])

      const visibleFiles = React.useMemo(() => {
        const needle = search.trim().toLowerCase()
        return allFiles.filter((file) => {
          if (repoFilter !== 'all' && file.repo !== repoFilter) return false
          if (needle === '') return true
          return `${file.repo}/${file.path}`.toLowerCase().includes(needle)
        })
      }, [allFiles, repoFilter, search])

      const sections = React.useMemo(() => groupFiles(visibleFiles, groupBy, groups, t), [visibleFiles, groupBy, groups, t])

      const activeFile = React.useMemo(() => {
        if (selected === undefined) return undefined
        return allFiles.find((file) => file.repo === selected.repo && file.path === selected.path)
      }, [allFiles, selected])

      const repoOf = React.useCallback((file) => {
        if (file === undefined) return undefined
        return (overview?.repos ?? []).find((repo) => repo.relPath === file.repo)
      }, [overview])

      const activeRepo = activeFile?.repo
      const activePath = activeFile?.path
      const activeAdditions = activeFile?.additions
      const activeDeletions = activeFile?.deletions
      const activeTurn = overview?.mode?.turn
      React.useEffect(() => {
        if (activeRepo === undefined || activePath === undefined) {
          setDiff(undefined)
          setDiffError(undefined)
          return undefined
        }
        const serial = diffRequestRef.current + 1
        diffRequestRef.current = serial
        setDiffLoading(true)
        setDiffError(undefined)
        post('diff', { cwd, sessionId, mode, turn: activeTurn, repo: activeRepo, path: activePath }, AbortSignal.timeout(20_000))
          .then((data) => {
            if (diffRequestRef.current !== serial) return
            setDiff(String(data.diff ?? ''))
          })
          .catch((caught) => {
            if (diffRequestRef.current !== serial) return
            setDiffError(String(caught?.message ?? caught))
          })
          .finally(() => {
            if (diffRequestRef.current === serial) setDiffLoading(false)
          })
        return undefined
      }, [activeRepo, activePath, activeAdditions, activeDeletions, cwd, sessionId, mode, activeTurn])

      const openInSidebar = React.useCallback((file) => {
        if (file === undefined || sessionId === undefined) return
        let sidebar
        try {
          sidebar = typeof ctxRef.current?.get === 'function' ? ctxRef.current.get('sidebarRight') : undefined
        } catch {
          sidebar = undefined
        }
        if (sidebar === undefined || typeof sidebar.openResource !== 'function') return
        try {
          sidebar.openResource(fileAddress(sessionId, `${file.root}/${file.path}`))
        } catch {
          // The resource layer declines addresses it cannot authorize; nothing to do.
        }
      }, [sessionId])

      const copyPath = React.useCallback(async (file) => {
        if (file === undefined) return
        try {
          await navigator.clipboard.writeText(`${file.root}/${file.path}`)
          setCopied(t('copied'))
          window.setTimeout(() => setCopied(''), 1800)
        } catch {
          setCopied('')
        }
      }, [t])

      const copyPrompt = React.useCallback(async () => {
        try {
          await navigator.clipboard.writeText(t('promptLine'))
          setCopied(t('copyDone'))
          window.setTimeout(() => setCopied(''), 2400)
        } catch {
          setCopied('')
        }
      }, [t])

      if (sessionId === undefined) return null

      if (cwd === undefined || cwd === '') {
        return h('div', { style: styles.center }, h(Spinner), t('warmup'))
      }

      const totals = overview?.totals ?? { files: 0, additions: 0, deletions: 0, repos: 0 }
      const showRepoPrefix = repoFilter === 'all' && (overview?.repos?.length ?? 0) > 1
      const toggleGroup = (key) => {
        setCollapsed((current) => {
          const next = new Set(current)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          return next
        })
      }
      const selectFile = (file) => setSelected({ repo: file.repo, path: file.path })
      const relativeRepoOf = (file) => repoOf(file)

      const renderFile = (file) => h(FileRow, {
        key: `${file.repo}:${file.path}`,
        file,
        active: selected !== undefined && selected.repo === file.repo && selected.path === file.path,
        showRepo: showRepoPrefix,
        onClick: () => selectFile(file),
        t,
      })

      const empty = overview !== undefined && (overview.repos ?? []).length === 0
      const clean = totals.files === 0

      return h('div', { style: styles.root, 'data-dsh-changes': '' },
        h(StyleBlock, null),
        h('div', { style: styles.toolbar },
          h('div', { style: styles.repoRow },
            ...repoOptions.map((option) => h('button', {
              key: option.id,
              type: 'button',
              onClick: () => setRepoFilter(option.id),
              title: option.branch === undefined ? option.label : `${option.label} (${option.branch})`,
              style: { ...styles.repoChip, ...(repoFilter === option.id ? styles.repoChipActive : {}) },
            },
            h('span', null, option.label),
            h('span', { style: styles.repoChipCount }, number(option.count)))),
            h('div', { style: { flex: 1 } }),
            h('div', { style: styles.totals },
              h('span', null, `${number(totals.files)} ${t('files')}`),
              h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, `+${number(totals.additions)}`),
              h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `−${number(totals.deletions)}`)),
            h(ActionButton, { label: t('refresh'), title: t('refresh'), onClick: () => void fetchOverview() }, loading ? h(Spinner, { size: 11 }) : '⟳'),
            h(ActionButton, { label: t('categories'), title: t('categories'), onClick: () => setEditorOpen((open) => !open) }, '☰')),
          h('div', { style: styles.filterRow },
            h('div', { style: styles.segmented },
              ...[['last-message', t('modeLast')], ['session', t('modeSession')], ['worktree', t('modeWorktree')]].map(([id, label]) => h('button', {
                key: id,
                type: 'button',
                onClick: () => setMode(id),
                style: { ...styles.segment, ...(mode === id ? styles.segmentActive : {}) },
              }, label))),
            h('input', {
              value: search,
              placeholder: t('search'),
              'aria-label': t('search'),
              onChange: (event) => setSearch(event.target.value),
              style: { ...styles.input, maxWidth: 240, flex: 1 },
            }),
            h('label', { style: styles.selectLabel },
              h('span', { style: styles.dim }, t('groupBy')),
              h('select', {
                value: groupBy,
                onChange: (event) => setGroupBy(event.target.value),
                style: styles.select,
              },
              h('option', { value: 'category' }, t('byCategory')),
              h('option', { value: 'directory' }, t('byDirectory')),
              h('option', { value: 'status' }, t('byStatus')),
              h('option', { value: 'none' }, t('flat')))),
            copied === '' ? null : h('span', { style: styles.toast }, copied)),
          overview?.mode?.note !== undefined || (overview?.mode?.available === false)
            ? h('div', { style: styles.note }, overview?.mode?.note ?? t('noCheckpoint'))
            : null,
          editorOpen
            ? h(CategoryEditor, {
              t,
              groups,
              usingLocal: localGroups !== null,
              usingWorkspace: overview?.groupsSource === 'workspace',
              onClose: () => setEditorOpen(false),
              onSave: (next) => {
                if (cwd === undefined) return
                saveLocalGroups(cwd, next)
                setLocalGroups(next)
              },
              onReset: () => {
                if (cwd === undefined) return
                saveLocalGroups(cwd, null)
                setLocalGroups(null)
              },
              onApplyWorkspace: () => {
                if (cwd === undefined) return
                saveLocalGroups(cwd, null)
                setLocalGroups(null)
                setEditorOpen(false)
              },
              onCopyPrompt: () => void copyPrompt(),
            })
            : null),
        error !== undefined && overview === undefined
          ? h('div', { style: styles.center }, t('error') + error)
          : h('div', { style: styles.body },
            empty
              ? h('div', { style: styles.center },
                h('div', { style: styles.emptyTitle }, t('emptyWorkspace')),
                h('div', { style: styles.emptyHint }, t('emptyWorkspaceHint')))
              : clean
                ? h('div', { style: styles.center },
                  h('div', { style: styles.emptyGlyph }, '✓'),
                  h('div', { style: styles.emptyTitle }, t('clean')),
                  h('div', { style: styles.emptyHint }, t('cleanHint')))
                : h(React.Fragment, null,
                  h('div', { style: styles.list },
                    visibleFiles.length === 0
                      ? h('div', { style: styles.listEmpty }, t('noMatches'))
                      : sections.map((group) => h(GroupSection, {
                        key: group.key,
                        group,
                        collapsed: collapsed.has(group.key),
                        onToggle: () => toggleGroup(group.key),
                        renderFile,
                      }))),
                  h('div', { style: styles.diffColumn },
                    h(DiffPane, {
                      t,
                      mode: overview?.mode,
                      file: activeFile,
                      repo: activeFile === undefined ? undefined : relativeRepoOf(activeFile),
                      diff,
                      loading: diffLoading,
                      error: diffError,
                      sessionId,
                      cwd,
                      onOpen: activeFile === undefined ? undefined : () => openInSidebar(activeFile),
                      onCopy: () => void copyPath(activeFile),
                    })))))
    }

    /** Component-local keyframes and scrollbar polish. */
    function StyleBlock() {
      return h('style', null, [
        '@keyframes dsh-changes-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
        'html[data-theme]{scrollbar-color:var(--dsw-alias-scrollbar-bg-l2) transparent}',
        '[data-dsh-changes] ::-webkit-scrollbar{width:9px;height:9px}',
        '[data-dsh-changes] ::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l2);border-radius:5px}',
        '@media (prefers-reduced-motion: reduce){[style*="dsh-changes-spin"]{animation:none !important}}',
      ].join(''))
    }

    /* ------------------------------------------------------------------ */
    /* The chat card                                                       */
    /* ------------------------------------------------------------------ */

    /**
     * Parse the `changes` tool result into its structured payload.
     * @param {object} block - the tool result block.
     * @returns {object | undefined}
     */
    function toolPayload(block) {
      if (block === undefined || block === null || !('kind' in block)) return undefined
      const content = Array.isArray(block.content) ? block.content : []
      for (const part of content) {
        if (part?.type !== 'text' || typeof part.text !== 'string') continue
        const text = part.text.trim()
        if (!text.startsWith('{')) continue
        try {
          const parsed = JSON.parse(text)
          if (parsed !== null && typeof parsed === 'object') return parsed
        } catch {
          // Not our payload.
        }
      }
      return undefined
    }

    /** The Changes card rendered for the `changes` tool. */
    function ChangesToolCard(props) {
      const t = typeof props?.t === 'function' ? props.t : (key) => key
      const { phase, block, sessionId, cwd, openFile } = props
      const [expanded, setExpanded] = React.useState(() => new Set())
      const [diffs, setDiffs] = React.useState(() => ({}))
      const [loadingKey, setLoadingKey] = React.useState('')
      const [errorKey, setErrorKey] = React.useState('')
      if (phase !== 'result') {
        return h('div', { style: styles.card },
          h('div', { style: styles.cardHeader },
            h('span', { style: styles.cardIcon }, '±'),
            h('span', { style: styles.cardTitle }, t('title')),
            h('span', { style: styles.dim }, t('warmup'))))
      }
      const payload = toolPayload(block)
      if (payload === undefined || payload.ok === false) {
        const text = Array.isArray(block?.content)
          ? block.content.flatMap((part) => (part?.type === 'text' ? [part.text] : [])).join('\n')
          : ''
        return h('div', { style: styles.card },
          h('div', { style: styles.cardHeader },
            h('span', { style: styles.cardIcon }, '±'),
            h('span', { style: styles.cardTitle }, t('title'))),
          h('div', { style: styles.cardBody }, text.trim() === '' ? t('noChanges') : text))
      }
      const repos = Array.isArray(payload.repos) ? payload.repos : []
      const totals = payload.totals ?? { files: 0, additions: 0, deletions: 0, repos: repos.length }
      const groups = Array.isArray(payload.groups) ? payload.groups : []
      const modeLabel = payload.mode?.requested === 'worktree' ? t('modeWorktree') : payload.mode?.requested === 'session' ? t('modeSession') : t('modeLast')

      const loadDiff = async (file) => {
        const key = `${file.relPath}:${file.path}`
        if (diffs[key] !== undefined) return
        if (cwd === undefined || sessionId === undefined) return
        setLoadingKey(key)
        setErrorKey('')
        try {
          const data = await post('diff', { cwd, sessionId, mode: payload.mode?.requested ?? 'last-message', turn: payload.mode?.turn, repo: file.relPath, path: file.path })
          setDiffs((current) => ({ ...current, [key]: String(data.diff ?? '') }))
        } catch (caught) {
          setErrorKey(`${key}:${String(caught?.message ?? caught)}`)
        } finally {
          setLoadingKey('')
        }
      }
      const toggle = (file) => {
        const key = `${file.relPath}:${file.path}`
        setExpanded((current) => {
          const next = new Set(current)
          if (next.has(key)) next.delete(key)
          else {
            next.add(key)
            void loadDiff(file)
          }
          return next
        })
      }
      const rowFor = (file) => {
        const key = `${file.relPath}:${file.path}`
        const isOpen = expanded.has(key)
        const fullPath = `${file.relPath === '.' ? '' : `${file.relPath}/`}${file.path}`
        return h('div', { key, style: styles.cardFileWrap },
          h('button', {
            type: 'button',
            onClick: () => toggle(file),
            style: { ...styles.cardFile, ...(isOpen ? styles.cardFileOpen : {}) },
          },
          h(StatusBadge, { file }),
          h('span', { style: styles.fileName },
            h('span', { style: styles.filePathText }, fullPath)),
          h('span', { style: styles.categoryChip }, file.categoryLabel ?? file.category),
          h('span', { style: styles.fileStats },
            file.additions > 0 ? h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, `+${number(file.additions)}`) : null,
            file.deletions > 0 ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `−${number(file.deletions)}`) : null),
          h('span', { style: { ...styles.chevron, marginLeft: 6, transform: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)' } }, '▾'),
          isOpen === false && openFile !== undefined
            ? h('span', {
              role: 'button',
              title: t('openFile'),
              onClick: (event) => {
                event.stopPropagation()
                openFile(`${file.relPath === '.' ? '' : `${file.relPath}/`}${file.path}`)
              },
              style: styles.cardOpen,
            }, '↗')
            : null),
          isOpen
            ? h('div', { style: styles.cardDiff },
              loadingKey === key
                ? h('div', { style: styles.cardDiffEmpty }, h(Spinner, { size: 11 }), t('loading'))
                : errorKey.startsWith(`${key}:`)
                  ? h('div', { style: styles.cardDiffEmpty }, t('error') + errorKey.slice(key.length + 1))
                  : file.binary === true
                    ? h('div', { style: styles.cardDiffEmpty }, t('binary'))
                    : h('div', { style: styles.cardDiffBody }, ...parseUnified(diffs[key] ?? '').map(diffLine)))
            : null)
      }

      return h('div', { style: styles.card },
        h('div', { style: styles.cardHeader },
          h('span', { style: styles.cardIcon }, '±'),
          h('span', { style: styles.cardTitle }, t('title')),
          h('span', { style: styles.cardMode }, modeLabel),
          h('span', { style: { flex: 1 } }),
          h('span', { style: styles.totals },
            h('span', null, `${number(totals.files ?? 0)} ${t('files')}`),
            h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, `+${number(totals.additions ?? 0)}`),
            h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `−${number(totals.deletions ?? 0)}`))),
        h('div', { style: styles.cardBody },
          payload.mode?.available === false
            ? h('div', { style: styles.note }, payload.mode?.note ?? t('noCheckpoint'))
            : null,
          repos.length === 0
            ? h('div', { style: styles.cardDiffEmpty }, t('noChanges'))
            : h(React.Fragment, null,
              ...repos.flatMap((repo) => (repo.files ?? []).length === 0
                ? []
                : (repo.files ?? []).map((file) => rowFor({ ...file, relPath: repo.relPath }))))),
        groups.length === 0
          ? null
          : h('div', { style: styles.cardFooter },
            ...groups.map((group) => h('span', { key: group.id, style: styles.categoryChip },
              group.label,
              h('span', { style: { opacity: 0.7, marginLeft: 4 } }, number(group.files))))))
    }

    /* ------------------------------------------------------------------ */
    /* Plugin body                                                         */
    /* ------------------------------------------------------------------ */

    /** The plugin context, so deep callbacks can reach optional services. */
    const ctxRef = { current: undefined }

    return {
      inject: ['slots', 'locale', 'sessions'],
      apply(ctx) {
        ctxRef.current = ctx
        ctx.effect(() => ctx.locale.register(NS, { en: EN, it: IT }), 'dsh-changes: dictionaries')
        const bound = ctx.locale.bind(NS)

        function withLocale(Component) {
          return function ChangesWithLocale(props) {
            const t = typeof props?.t === 'function' ? props.t : bound
            return h(Component, { ...props, t })
          }
        }

        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'changes',
          order: 20,
          locale: NS,
          label: () => bound('view'),
        }, withLocale(ChangesView)))

        ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
          name: 'tool.call.toolview',
          key: 'changes',
          locale: NS,
        }, withLocale(ChangesToolCard)))
      },
    }
  },
})
