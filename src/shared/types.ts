// Shared domain model between the Electron main process and the renderer.

export type DriveKind = 'removable' | 'fixed' | 'network' | 'cdrom' | 'unknown'

export interface DriveInfo {
  /** Stable id, e.g. "E:" on Windows or "/Volumes/Backup" on POSIX. */
  id: string
  /** Volume label or a friendly fallback. */
  name: string
  /** Root path with trailing separator, e.g. "E:\\". */
  root: string
  kind: DriveKind
  fileSystem?: string
  totalBytes: number
  freeBytes: number
  isExternal: boolean
  busType?: string
  serial?: string
}

export interface FileEntry {
  name: string
  path: string
  isDirectory: boolean
  isSymlink: boolean
  size: number
  mtimeMs: number
  ctimeMs: number
  ext: string
  isHidden: boolean
}

export interface ListOptions {
  showHidden: boolean
}

export type TransferPhase =
  | 'queued'
  | 'scanning'
  | 'copying'
  | 'verifying'
  | 'done'
  | 'error'
  | 'canceled'

export interface TransferProgress {
  id: string
  phase: TransferPhase
  sources: string[]
  destDir: string
  move: boolean
  totalBytes: number
  transferredBytes: number
  totalFiles: number
  completedFiles: number
  currentFile: string
  bytesPerSecond: number
  startedAt: number
  finishedAt?: number
  error?: string
}

export interface CopyRequest {
  id: string
  sources: string[]
  destDir: string
  move?: boolean
}

export interface LibraryRule {
  id: string
  name: string
  /** Icon key resolved by the renderer (see components/icons). */
  icon: string
  /** Accent color used by cards and chips. */
  color: string
  /** Lower-case extensions without dot. */
  extensions: string[]
}

export type ViewMode = 'list' | 'grid'

export interface AppConfig {
  /** Windows only: open NexusDrive when an external drive is connected. */
  autoOpenOnConnect: boolean
  /** Windows only: start NexusDrive in the tray when the user signs in. */
  launchAtLogin: boolean
  /** Build/refresh the smart library index when an external drive connects. */
  autoIndexOnConnect: boolean
  /** Reduce background disk/CPU activity while gaming. Does not change hardware speed. */
  gameMode: boolean
  showHidden: boolean
  viewMode: ViewMode
  minimizeToTray: boolean
  libraries: LibraryRule[]
}

export interface LibraryItem {
  path: string
  name: string
  ext: string
  size: number
  mtimeMs: number
  libraryId: string
}

export interface LibraryStats {
  libraryId: string
  count: number
  totalBytes: number
}

export interface LibraryIndex {
  root: string
  driveId: string
  builtAt: number
  durationMs: number
  fileCount: number
  totalBytes: number
  truncated: boolean
  stats: LibraryStats[]
  items: LibraryItem[]
}

export interface LibraryProgress {
  root: string
  scannedFiles: number
  scannedDirs: number
  done: boolean
}

export interface SearchResult {
  items: LibraryItem[]
  total: number
}

export interface FileProperties {
  path: string
  name: string
  isDirectory: boolean
  size: number
  mtimeMs: number
  ctimeMs: number
  birthtimeMs: number
  mode: string
  ext: string
}

export interface PlatformInfo {
  platform: NodeJS.Platform
  version: string
  isWindows: boolean
  autoOpenSupported: boolean
  appName: string
}

export interface DriveDiagnostics {
  lastError: string | null
  lastScanAt: number
  driveCount: number
  source: 'powershell' | 'native' | 'merged' | 'unknown'
}

/** IPC channel names — single source of truth for main + preload. */
export const IPC = {
  platformInfo: 'app:platform-info',
  drivesList: 'drives:list',
  drivesDiagnostics: 'drives:diagnostics',
  drivesChanged: 'drives:changed',
  driveConnected: 'drives:connected',
  fsList: 'fs:list',
  fsCopy: 'fs:copy',
  fsCancel: 'fs:cancel',
  fsDelete: 'fs:delete',
  fsRename: 'fs:rename',
  fsMkdir: 'fs:mkdir',
  fsProperties: 'fs:properties',
  fsOpen: 'fs:open',
  fsReveal: 'fs:reveal',
  fsTerminal: 'fs:terminal',
  transferProgress: 'transfer:progress',
  transferRemove: 'transfer:remove',
  libraryIndex: 'library:index',
  libraryCancel: 'library:cancel',
  librarySearch: 'library:search',
  libraryCached: 'library:cached',
  libraryProgress: 'library:progress',
  configGet: 'config:get',
  configSet: 'config:set',
  configChanged: 'config:changed',
  windowMinimize: 'window:minimize',
  windowMaximize: 'window:maximize',
  windowClose: 'window:close',
  windowIsMaximized: 'window:is-maximized',
  windowMaximizedChanged: 'window:maximized-changed'
} as const