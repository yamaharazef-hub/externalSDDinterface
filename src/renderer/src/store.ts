import { create } from 'zustand'
import { FALLBACK_LIBRARY } from '@shared/categories'
import { baseName, parentPath } from '@shared/format'
import type {
  AppConfig,
  DriveInfo,
  FileEntry,
  LibraryIndex,
  LibraryProgress,
  PlatformInfo,
  TransferProgress
} from '@shared/types'

export type ViewId = 'explorer' | 'library' | 'transfers'
export type PaneId = 'left' | 'right'
export type SortKey = 'name' | 'size' | 'mtime' | 'type'
export type SortDirection = 'asc' | 'desc'

export interface PaneState {
  path: string | null
  entries: FileEntry[]
  loading: boolean
  error: string | null
  selected: string[]
  history: string[]
  historyIndex: number
  sortBy: SortKey
  sortDir: SortDirection
}

export interface Toast {
  id: string
  tone: 'info' | 'success' | 'error'
  title: string
  message?: string
}

export interface DialogState {
  kind: 'input' | 'confirm'
  title: string
  label?: string
  message?: string
  value?: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: (value?: string) => void
}

export interface ContextMenuItem {
  id: string
  label: string
  icon?: string
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  separatorBefore?: boolean
  onClick: () => void
}

export interface ContextMenuState {
  x: number
  y: number
  items: ContextMenuItem[]
}

export interface LibraryState {
  root: string | null
  driveId: string | null
  index: LibraryIndex | null
  loading: boolean
  progress: LibraryProgress | null
  selectedLibrary: string | null
  query: string
}

interface NexusState {
  initialized: boolean
  platform: PlatformInfo | null
  config: AppConfig | null
  drives: DriveInfo[]
  view: ViewId
  panes: Record<PaneId, PaneState>
  activePane: PaneId
  dualPane: boolean
  clipboard: { mode: 'copy' | 'cut'; paths: string[] } | null
  transfers: Record<string, TransferProgress>
  library: LibraryState
  toasts: Toast[]
  dialog: DialogState | null
  contextMenu: ContextMenuState | null
  paletteOpen: boolean
  settingsOpen: boolean
  detailsOpen: boolean

  init: () => Promise<void>
  refreshDrives: () => Promise<void>
  setView: (view: ViewId) => void
  setActivePane: (pane: PaneId) => void
  toggleDualPane: () => void
  navigate: (
    pane: PaneId,
    path: string | null,
    options?: { recordHistory?: boolean; historyIndex?: number }
  ) => Promise<void>
  refresh: (pane: PaneId) => Promise<void>
  goBack: (pane: PaneId) => void
  goForward: (pane: PaneId) => void
  goUp: (pane: PaneId) => void
  select: (pane: PaneId, path: string, mode?: 'single' | 'toggle' | 'range') => void
  selectAll: (pane: PaneId) => void
  clearSelection: (pane: PaneId) => void
  setSort: (pane: PaneId, sortBy: SortKey) => void
  openEntry: (pane: PaneId, entry: FileEntry) => Promise<void>
  copySelection: (cut?: boolean) => void
  copyPaths: (paths: string[], destDir: string, move?: boolean) => Promise<void>
  paste: (pane: PaneId) => Promise<void>
  deleteSelection: (pane: PaneId) => void
  newFolder: (pane: PaneId) => void
  renameEntry: (entry: FileEntry) => void
  openTerminal: (path: string) => void
  revealPath: (path: string) => void
  copyText: (text: string, label?: string) => void
  loadLibrary: (root: string, driveId: string) => Promise<void>
  reindexLibrary: () => Promise<void>
  setLibraryFilter: (libraryId: string | null) => void
  setLibraryQuery: (query: string) => void
  updateConfig: (patch: Partial<AppConfig>) => Promise<void>
  addToast: (toast: Omit<Toast, 'id'>) => void
  dismissToast: (id: string) => void
  openDialog: (dialog: DialogState) => void
  closeDialog: () => void
  openContextMenu: (menu: ContextMenuState) => void
  closeContextMenu: () => void
  setPaletteOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  toggleDetails: () => void
  removeTransfer: (id: string) => void
  cancelTransfer: (id: string) => Promise<void>
}

const createPane = (): PaneState => ({
  path: null,
  entries: [],
  loading: false,
  error: null,
  selected: [],
  history: [],
  historyIndex: -1,
  sortBy: 'name',
  sortDir: 'asc'
})

const navigationTokens: Record<PaneId, number> = { left: 0, right: 0 }
const selectionAnchors: Record<PaneId, string | null> = { left: null, right: null }
let initialized = false

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function randomId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export const useNexus = create<NexusState>()((set, get) => ({
  initialized: false,
  platform: null,
  config: null,
  drives: [],
  view: 'explorer',
  panes: { left: createPane(), right: createPane() },
  activePane: 'left',
  dualPane: true,
  clipboard: null,
  transfers: {},
  library: {
    root: null,
    driveId: null,
    index: null,
    loading: false,
    progress: null,
    selectedLibrary: null,
    query: ''
  },
  toasts: [],
  dialog: null,
  contextMenu: null,
  paletteOpen: false,
  settingsOpen: false,
  detailsOpen: true,

  init: async () => {
    if (initialized) return
    initialized = true
    if (typeof window === 'undefined' || !window.nexus) {
      set({ initialized: true })
      get().addToast({
        tone: 'error',
        title: 'Preload bridge unavailable',
        message: 'The Electron preload script did not load. Restart the app after rebuilding.'
      })
      return
    }
    try {
      const [platform, config, drives] = await Promise.all([
        window.nexus.platform.info(),
        window.nexus.config.get(),
        window.nexus.drives.list()
      ])
      set({ platform, config, drives, initialized: true })

      window.nexus.drives.onChanged?.((nextDrives) => {
        set({ drives: nextDrives })
      })

      window.nexus.drives.onConnected?.((drive) => {
        get().addToast({
          tone: 'success',
          title: `${drive.name} connected`,
          message: `${drive.root} is ready`
        })
        const target = get().activePane
        set({ view: 'explorer' })
        void get().navigate(target, drive.root)
      })

      window.nexus.transfers.onProgress((progress) => {
        set((state) => ({
          transfers: { ...state.transfers, [progress.id]: progress }
        }))
        if (progress.phase === 'done') {
          get().addToast({
            tone: 'success',
            title: progress.move ? 'Move complete' : 'Copy complete',
            message: `${progress.completedFiles} file(s) → ${progress.destDir}`
          })
          void get().refresh('left')
          void get().refresh('right')
        } else if (progress.phase === 'error') {
          get().addToast({
            tone: 'error',
            title: 'Transfer failed',
            message: progress.error ?? 'Unknown error'
          })
        }
      })

      window.nexus.library.onProgress((progress) => {
        set((state) => ({
          library: {
            ...state.library,
            loading: !progress.done,
            progress: progress.done ? null : progress
          }
        }))
      })

      window.nexus.config.onChanged?.((nextConfig) => set({ config: nextConfig }))

      const first =
        drives.find((drive) => drive.isExternal) ??
        drives.find((drive) => drive.kind === 'fixed' && drive.id.toUpperCase() !== 'C:') ??
        drives[0]
      if (first) {
        void get().navigate('left', first.root)
      }
    } catch (error) {
      get().addToast({
        tone: 'error',
        title: 'Initialization failed',
        message: errorMessage(error)
      })
    }
  },

  refreshDrives: async () => {
    try {
      const drives = await window.nexus.drives.list()
      set({ drives })
    } catch (error) {
      get().addToast({
        tone: 'error',
        title: 'Drive scan failed',
        message: errorMessage(error)
      })
    }
  },

  setView: (view) => set({ view }),
  setActivePane: (pane) => set({ activePane: pane }),
  toggleDualPane: () => set((state) => ({ dualPane: !state.dualPane })),

  navigate: async (pane, path, options) => {
    if (!path) {
      set((state) => ({
        panes: {
          ...state.panes,
          [pane]: { ...state.panes[pane], path: null, entries: [], selected: [], error: null }
        }
      }))
      return
    }
    const token = ++navigationTokens[pane]
    const current = get().panes[pane]
    const recordHistory = options?.recordHistory !== false
    let history = current.history
    let historyIndex = current.historyIndex
    if (recordHistory && current.path !== path) {
      history = [...current.history.slice(0, current.historyIndex + 1), path]
      historyIndex = history.length - 1
    } else if (typeof options?.historyIndex === 'number') {
      historyIndex = options.historyIndex
    }

    set((state) => ({
      panes: {
        ...state.panes,
        [pane]: {
          ...state.panes[pane],
          path,
          loading: true,
          error: null,
          selected: [],
          history,
          historyIndex
        }
      }
    }))

    try {
      const entries = await window.nexus.fs.list(path)
      if (navigationTokens[pane] !== token) return
      set((state) => ({
        panes: {
          ...state.panes,
          [pane]: { ...state.panes[pane], entries, loading: false, error: null }
        }
      }))
    } catch (error) {
      if (navigationTokens[pane] !== token) return
      set((state) => ({
        panes: {
          ...state.panes,
          [pane]: { ...state.panes[pane], entries: [], loading: false, error: errorMessage(error) }
        }
      }))
    }
  },

  refresh: async (pane) => {
    const path = get().panes[pane].path
    if (!path) return
    try {
      const entries = await window.nexus.fs.list(path)
      set((state) => {
        const existing = new Set(entries.map((entry) => entry.path))
        return {
          panes: {
            ...state.panes,
            [pane]: {
              ...state.panes[pane],
              entries,
              loading: false,
              error: null,
              selected: state.panes[pane].selected.filter((selected) => existing.has(selected))
            }
          }
        }
      })
    } catch (error) {
      set((state) => ({
        panes: {
          ...state.panes,
          [pane]: { ...state.panes[pane], loading: false, error: errorMessage(error) }
        }
      }))
    }
  },

  goBack: (pane) => {
    const current = get().panes[pane]
    if (current.historyIndex <= 0) return
    const nextIndex = current.historyIndex - 1
    const target = current.history[nextIndex]
    void get().navigate(pane, target, { recordHistory: false, historyIndex: nextIndex })
  },

  goForward: (pane) => {
    const current = get().panes[pane]
    if (current.historyIndex < 0 || current.historyIndex >= current.history.length - 1) return
    const nextIndex = current.historyIndex + 1
    const target = current.history[nextIndex]
    void get().navigate(pane, target, { recordHistory: false, historyIndex: nextIndex })
  },

  goUp: (pane) => {
    const current = get().panes[pane]
    if (!current.path) return
    const parent = parentPath(current.path)
    if (parent) void get().navigate(pane, parent)
    else void get().navigate(pane, null)
  },

  select: (pane, path, mode = 'single') => {
    const current = get().panes[pane]
    let selected: string[] = []
    if (mode === 'toggle') {
      selected = current.selected.includes(path)
        ? current.selected.filter((item) => item !== path)
        : [...current.selected, path]
      selectionAnchors[pane] = path
    } else if (mode === 'range' && selectionAnchors[pane]) {
      const start = current.entries.findIndex((entry) => entry.path === selectionAnchors[pane])
      const end = current.entries.findIndex((entry) => entry.path === path)
      if (start >= 0 && end >= 0) {
        const [from, to] = start < end ? [start, end] : [end, start]
        selected = current.entries.slice(from, to + 1).map((entry) => entry.path)
      } else {
        selected = [path]
      }
    } else {
      selected = [path]
      selectionAnchors[pane] = path
    }
    set((state) => ({
      activePane: pane,
      panes: { ...state.panes, [pane]: { ...state.panes[pane], selected } }
    }))
  },

  selectAll: (pane) => {
    const current = get().panes[pane]
    set((state) => ({
      panes: {
        ...state.panes,
        [pane]: { ...state.panes[pane], selected: current.entries.map((entry) => entry.path) }
      }
    }))
  },

  clearSelection: (pane) => {
    set((state) => ({
      panes: {
        ...state.panes,
        [pane]: { ...state.panes[pane], selected: [] }
      }
    }))
  },

  setSort: (pane, sortBy) => {
    const current = get().panes[pane]
    const sortDir: SortDirection =
      current.sortBy === sortBy ? (current.sortDir === 'asc' ? 'desc' : 'asc') : 'asc'
    set((state) => ({
      panes: { ...state.panes, [pane]: { ...state.panes[pane], sortBy, sortDir } }
    }))
  },

  openEntry: async (pane, entry) => {
    if (entry.isDirectory) {
      await get().navigate(pane, entry.path)
    } else {
      const result = await window.nexus.fs.open(entry.path)
      if (result !== true) {
        get().addToast({ tone: 'error', title: 'Cannot open file', message: String(result) })
      }
    }
  },

  copySelection: (cut = false) => {
    const state = get()
    const pane = state.panes[state.activePane]
    if (pane.selected.length === 0) return
    set({ clipboard: { mode: cut ? 'cut' : 'copy', paths: [...pane.selected] } })
    get().addToast({
      tone: 'info',
      title: cut ? 'Cut to clipboard' : 'Copied to clipboard',
      message: `${pane.selected.length} item(s) — press Ctrl+V in the destination`
    })
  },

  copyPaths: async (paths, destDir, move = false) => {
    if (paths.length === 0) return
    const invalid = paths.some((source) => {
      const normalizedSource = source.replace(/[\\/]+$/, '').toLowerCase()
      const normalizedDest = destDir.replace(/[\\/]+$/, '').toLowerCase()
      return (
        normalizedDest === normalizedSource ||
        normalizedDest.startsWith(`${normalizedSource}\\`) ||
        normalizedDest.startsWith(`${normalizedSource}/`)
      )
    })
    if (invalid) {
      get().addToast({
        tone: 'error',
        title: 'Invalid destination',
        message: 'A folder cannot be copied into itself.'
      })
      return
    }
    const request = { id: randomId(), sources: paths, destDir, move }
    get().addToast({
      tone: 'info',
      title: move ? 'Moving items…' : 'Copying items…',
      message: `${paths.length} item(s) → ${destDir}`
    })
    await window.nexus.fs.copy(request)
    await Promise.all([get().refresh('left'), get().refresh('right')])
  },

  paste: async (pane) => {
    const state = get()
    const target = state.panes[pane]
    const clipboard = state.clipboard
    if (!clipboard || !target.path) return
    if (clipboard.mode === 'cut') set({ clipboard: null })
    await get().copyPaths(clipboard.paths, target.path, clipboard.mode === 'cut')
  },

  deleteSelection: (pane) => {
    const current = get().panes[pane]
    if (current.selected.length === 0) return
    const paths = [...current.selected]
    get().openDialog({
      kind: 'confirm',
      title: 'Move to Recycle Bin',
      message: `Move ${paths.length} item(s) to the Recycle Bin?`,
      confirmLabel: 'Move to Bin',
      danger: true,
      onConfirm: () => {
        void window.nexus.fs
          .delete(paths)
          .then(() => get().refresh(pane))
          .catch((error) =>
            get().addToast({ tone: 'error', title: 'Delete failed', message: errorMessage(error) })
          )
      }
    })
  },

  newFolder: (pane) => {
    const current = get().panes[pane]
    if (!current.path) return
    get().openDialog({
      kind: 'input',
      title: 'New folder',
      label: 'Folder name',
      value: 'New folder',
      confirmLabel: 'Create',
      onConfirm: (value) => {
        if (!value) return
        void window.nexus.fs
          .mkdir(current.path as string, value)
          .then(() => get().refresh(pane))
          .catch((error) =>
            get().addToast({
              tone: 'error',
              title: 'Cannot create folder',
              message: errorMessage(error)
            })
          )
      }
    })
  },

  renameEntry: (entry) => {
    get().openDialog({
      kind: 'input',
      title: 'Rename',
      label: 'New name',
      value: entry.name,
      confirmLabel: 'Rename',
      onConfirm: (value) => {
        if (!value || value === entry.name) return
        void window.nexus.fs
          .rename(entry.path, value)
          .then(() => {
            void get().refresh('left')
            void get().refresh('right')
          })
          .catch((error) =>
            get().addToast({ tone: 'error', title: 'Rename failed', message: errorMessage(error) })
          )
      }
    })
  },

  openTerminal: (path) => {
    void window.nexus.fs.terminal(path).catch((error) =>
      get().addToast({ tone: 'error', title: 'Terminal failed', message: errorMessage(error) })
    )
  },

  revealPath: (path) => {
    void window.nexus.fs.reveal(path)
  },

  copyText: (text, label = 'Path') => {
    void navigator.clipboard?.writeText(text)
    get().addToast({ tone: 'info', title: `${label} copied`, message: text })
  },

  loadLibrary: async (root, driveId) => {
    set((state) => ({
      library: {
        ...state.library,
        root,
        driveId,
        loading: true,
        index: state.library.root === root ? state.library.index : null,
        selectedLibrary: state.library.root === root ? state.library.selectedLibrary : null,
        query: state.library.root === root ? state.library.query : ''
      }
    }))
    try {
      const index = await window.nexus.library.cached(root)
      set((state) => ({
        library: { ...state.library, root, driveId, index, loading: false }
      }))
    } catch {
      set((state) => ({ library: { ...state.library, loading: false } }))
    }
  },

  reindexLibrary: async () => {
    const { root, driveId } = get().library
    if (!root || !driveId) return
    set((state) => ({ library: { ...state.library, loading: true, progress: null } }))
    try {
      const index = await window.nexus.library.index(root, driveId)
      set((state) => ({
        library: { ...state.library, index, loading: false, progress: null }
      }))
      get().addToast({
        tone: 'success',
        title: 'Smart library ready',
        message: `${index.fileCount.toLocaleString()} files indexed in ${(index.durationMs / 1000).toFixed(1)}s`
      })
    } catch (error) {
      set((state) => ({ library: { ...state.library, loading: false, progress: null } }))
      if (!errorMessage(error).includes('IndexCanceled')) {
        get().addToast({
          tone: 'error',
          title: 'Indexing failed',
          message: errorMessage(error)
        })
      }
    }
  },

  setLibraryFilter: (libraryId) =>
    set((state) => ({ library: { ...state.library, selectedLibrary: libraryId } })),

  setLibraryQuery: (query) =>
    set((state) => ({ library: { ...state.library, query } })),

  updateConfig: async (patch) => {
    const next = await window.nexus.config.set(patch)
    set({ config: next })
  },

  addToast: (toast) => {
    const id = randomId()
    set((state) => ({ toasts: [...state.toasts.slice(-4), { ...toast, id }] }))
    setTimeout(() => get().dismissToast(id), 5000)
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),

  openDialog: (dialog) => set({ dialog, contextMenu: null }),
  closeDialog: () => set({ dialog: null }),
  openContextMenu: (menu) => set({ contextMenu: menu }),
  closeContextMenu: () => set({ contextMenu: null }),
  setPaletteOpen: (open) => set({ paletteOpen: open }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  toggleDetails: () => set((state) => ({ detailsOpen: !state.detailsOpen })),

  removeTransfer: (id) => {
    void window.nexus.transfers.remove(id)
    set((state) => {
      const next = { ...state.transfers }
      delete next[id]
      return { transfers: next }
    })
  },

  cancelTransfer: async (id) => {
    await window.nexus.fs.cancel(id)
  }
}))

export function activePane(state: NexusState): PaneState {
  return state.panes[state.activePane]
}

export function selectedEntries(pane: PaneState): FileEntry[] {
  if (pane.selected.length === 0) return []
  const selected = new Set(pane.selected)
  return pane.entries.filter((entry) => selected.has(entry.path))
}

export function libraryName(state: NexusState, libraryId: string): string {
  if (libraryId === FALLBACK_LIBRARY.id) return FALLBACK_LIBRARY.name
  return state.config?.libraries.find((rule) => rule.id === libraryId)?.name ?? libraryId
}

export function selectedDrive(state: NexusState): DriveInfo | null {
  const path = state.panes[state.activePane].path
  if (!path) return null
  return (
    state.drives.find((drive) => path.toLowerCase().startsWith(drive.root.toLowerCase())) ?? null
  )
}

export { baseName }
