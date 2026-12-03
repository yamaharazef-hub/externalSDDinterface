# NexusDrive — External SDD Interface

A Windows-first, professional external SSD / HDD / USB console. Plug in a drive and NexusDrive opens itself, shows every partition, and lets you copy, move and organise files between panes with drag & drop or `Ctrl+C` / `Ctrl+V`. A local **Smart Library** indexes the drive and sorts files into Code, Documents, Images, Video, Audio, Archives, Apps and Fonts.

On macOS and Linux the app deliberately **does not intercept** drive mounting: the OS keeps its default behaviour (Finder / Files / your file manager). NexusDrive can still be opened manually on those platforms.

---

## Highlights

- **Auto-open on connect (Windows)** — a lightweight tray process polls Windows storage through PowerShell/CIM every 2.5 s. When a new USB/removable volume appears, the interface opens on that drive. No native Node modules, no drivers, no registry hacks.
- **Dual-pane explorer** — list or grid view, sortable columns, breadcrumbs, per-pane history, drive switcher, folder filter, inspector with image previews, open-in-terminal, reveal-in-Explorer.
- **Fast file operations** — stream-based copy engine with 4 parallel streams, 1 MB buffers, atomic `.nexus-part` writes, cancellation, live speed/ETA, and **never overwrites** (collisions become `name (copy).ext`).
- **Drag & drop** — drag files/folders between panes or onto a folder; drop files from Windows Explorer into a pane; hold `Shift` while dropping to move.
- **Smart Library** — local background indexer (250k-file safety cap, system folders skipped) with configurable rules, search, per-category counts/sizes, and cached indexes per volume.
- **Programmer-grade UI** — command palette (`Ctrl+K` / `Ctrl+Shift+P`), monospace metadata, keyboard-first workflow, status bar, custom title bar, dark aurora glass design.
- **Safe by default** — deletes go to the Recycle Bin, `contextIsolation` + `sandbox` enabled, no Node in the renderer, external links open in the OS browser.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` / `Ctrl+Shift+P` | Command palette / quick file search |
| `Ctrl+,` | Settings |
| `Ctrl+A` | Select all in active pane |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | Copy / cut / paste |
| `Delete` | Move selection to Recycle Bin |
| `F2` | Rename |
| `F5` | Refresh pane |
| `Backspace` | Up one folder |
| `Enter` | Open selection |
| `Ctrl+Tab` | Switch active pane |
| `Ctrl+\` | Toggle dual pane |
| `Shift+click` (sidebar drive) | Open drive in the other pane |
| `Shift` + drop | Move instead of copy |

## Smart Library configuration

Settings → **Smart library rules**. Rules are matched by extension from top to bottom; the first match wins. Extensions are comma-separated and written without dots. Add custom collections, change colours, or reset to defaults. Reindex a drive to apply changes.

Indexes are cached under the app's user-data folder (`library-cache/`) and are rebuilt on demand or when a drive connects (if *Index on connect* is enabled). Indexing is entirely local — no network calls.

## Development

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev          # electron-vite dev server + Electron
npm run typecheck    # strict TypeScript for main, preload, renderer
npm test             # vitest: categorizer, paths, copy engine, indexer
npm run icons        # regenerate build/icon.png + build/tray.png
```

## Production build

```bash
npm run build        # typecheck + electron-vite build
npm run build:win    # Windows NSIS installer + portable exe (run on Windows)
npm run build:unpack # unpacked app for inspection
```

`electron-builder` writes to `release/`. The Windows installer is per-user (no admin required), allows choosing the install directory, and creates desktop/start-menu shortcuts. For the best result run `build:win` on Windows; cross-building the NSIS target from Linux requires Wine.

### Portable use

`NexusDrive-1.0.0-portable.exe` can be copied to an external HDD/SSD/USB stick and run without installation. Settings and the smart-library cache are stored in a `NexusDriveData` folder beside the portable executable, so they travel with the drive. If the drive is read-only, the app falls back to the PC's user profile.

Windows 10/11 does not allow programs on USB drives to launch themselves silently. The portable app must be started manually on each PC. Automatic opening on drive connection requires NexusDrive to already be running on that PC (installed or started from a local shortcut).

> Note: the sandbox used to author this repo has no Windows GUI runtime, so the Windows installer itself is not produced here. The app is fully typechecked, unit-tested and bundled (`out/`) successfully.

## Architecture

```
src/
  main/            Electron main process
    index.ts       Window, tray, single instance, protocol handler, auto-open
    drives.ts      PowerShell/CIM drive query + Windows drive watcher
    fileOps.ts     Stream copy/move engine, directory listing, rename/mkdir
    indexer.ts     Smart-library walker, categorizer, search
    library.ts     Index cache + lifecycle
    config.ts      Typed JSON config with defaults/sanitising
    ipc.ts         All IPC handlers
  preload/         Sandboxed contextBridge API (window.nexus)
  renderer/        React 19 + Zustand UI
    components/    TitleBar, Sidebar, FilePane, Library, Transfers, Palette…
    store.ts       Application state and actions
    styles/        Design system (aurora glass, 2027 concept)
  shared/          Types, IPC channels, categories, format/path utilities
tests/             Vitest unit + integration tests
```

### Performance choices

- No heavy component framework — hand-written CSS design system, GPU-friendly `transform`/`opacity` animations only.
- Virtualized file rows (`@tanstack/react-virtual`) + `content-visibility` keep 100k-entry folders smooth.
- Directory listing uses batched `stat` (64 at a time); the indexer yields to the event loop and skips OS/system folders.
- Copy progress is throttled to ~10 Hz; the transfer dock uses transform-based progress bars.
- Renderer is sandboxed and talks to the filesystem only through typed IPC.

## Behaviour by platform

| Platform | Drive connect behaviour |
| --- | --- |
| Windows 10/11 | NexusDrive auto-opens (if enabled) and can auto-index; tray watcher runs in background; launch-at-sign-in optional |
| macOS | OS default (Finder) handles mounting; NexusDrive is a manual companion |
| Linux | OS default file manager handles mounting; NexusDrive is a manual companion |

## License

MIT
