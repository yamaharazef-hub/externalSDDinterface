/// <reference lib="dom" />
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC } from '@shared/types'
import type {
  AppConfig,
  CopyRequest,
  DriveDiagnostics,
  DriveInfo,
  FileEntry,
  FileProperties,
  LibraryIndex,
  LibraryProgress,
  PlatformInfo,
  SearchResult,
  TransferProgress
} from '@shared/types'

type Unsubscribe = () => void

// Resolve OS file drops here, in the isolated world, where webUtils is
// available and File objects do not need to cross the context bridge.
let droppedPaths: string[] = []
window.addEventListener(
  'drop',
  (event) => {
    try {
      const files = Array.from(event.dataTransfer?.files ?? [])
      droppedPaths = files
        .map((file) => {
          try {
            return webUtils.getPathForFile(file)
          } catch {
            return ''
          }
        })
        .filter(Boolean)
    } catch {
      droppedPaths = []
    }
  },
  true
)

function subscribe<T>(channel: string, callback: (payload: T) => void): Unsubscribe {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api = {
  platform: {
    info: (): Promise<PlatformInfo> => ipcRenderer.invoke(IPC.platformInfo)
  },
  drives: {
    list: (): Promise<DriveInfo[]> => ipcRenderer.invoke(IPC.drivesList),
    diagnostics: (): Promise<DriveDiagnostics> => ipcRenderer.invoke(IPC.drivesDiagnostics),
    onChanged: (callback: (drives: DriveInfo[]) => void): Unsubscribe =>
      subscribe(IPC.drivesChanged, callback),
    onConnected: (callback: (drive: DriveInfo) => void): Unsubscribe =>
      subscribe(IPC.driveConnected, callback)
  },
  fs: {
    list: (path: string): Promise<FileEntry[]> => ipcRenderer.invoke(IPC.fsList, path),
    copy: (request: CopyRequest): Promise<TransferProgress> =>
      ipcRenderer.invoke(IPC.fsCopy, request),
    cancel: (id: string): Promise<boolean> => ipcRenderer.invoke(IPC.fsCancel, id),
    delete: (paths: string[]): Promise<boolean> => ipcRenderer.invoke(IPC.fsDelete, paths),
    rename: (path: string, newName: string): Promise<string> =>
      ipcRenderer.invoke(IPC.fsRename, path, newName),
    mkdir: (parent: string, name: string): Promise<string> =>
      ipcRenderer.invoke(IPC.fsMkdir, parent, name),
    properties: (path: string): Promise<FileProperties> =>
      ipcRenderer.invoke(IPC.fsProperties, path),
    open: (path: string): Promise<boolean | string> => ipcRenderer.invoke(IPC.fsOpen, path),
    reveal: (path: string): Promise<boolean> => ipcRenderer.invoke(IPC.fsReveal, path),
    terminal: (path: string): Promise<boolean> => ipcRenderer.invoke(IPC.fsTerminal, path),
    consumeDroppedPaths: (): string[] => {
      const paths = droppedPaths
      droppedPaths = []
      return paths
    }
  },
  transfers: {
    onProgress: (callback: (progress: TransferProgress) => void): Unsubscribe =>
      subscribe(IPC.transferProgress, callback),
    remove: (id: string): Promise<boolean> => ipcRenderer.invoke(IPC.transferRemove, id)
  },
  library: {
    index: (root: string, driveId: string): Promise<LibraryIndex> =>
      ipcRenderer.invoke(IPC.libraryIndex, root, driveId),
    cancel: (root: string): Promise<boolean> => ipcRenderer.invoke(IPC.libraryCancel, root),
    search: (
      root: string,
      query: string,
      libraryId?: string,
      limit?: number
    ): Promise<SearchResult> => ipcRenderer.invoke(IPC.librarySearch, root, query, libraryId, limit),
    cached: (root: string): Promise<LibraryIndex | null> =>
      ipcRenderer.invoke(IPC.libraryCached, root),
    onProgress: (callback: (progress: LibraryProgress) => void): Unsubscribe =>
      subscribe(IPC.libraryProgress, callback)
  },
  config: {
    get: (): Promise<AppConfig> => ipcRenderer.invoke(IPC.configGet),
    set: (patch: Partial<AppConfig>): Promise<AppConfig> =>
      ipcRenderer.invoke(IPC.configSet, patch),
    onChanged: (callback: (config: AppConfig) => void): Unsubscribe =>
      subscribe(IPC.configChanged, callback)
  },
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke(IPC.windowMinimize),
    maximize: (): Promise<void> => ipcRenderer.invoke(IPC.windowMaximize),
    close: (): Promise<void> => ipcRenderer.invoke(IPC.windowClose),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke(IPC.windowIsMaximized),
    onMaximizedChange: (callback: (maximized: boolean) => void): Unsubscribe =>
      subscribe(IPC.windowMaximizedChanged, callback)
  }
}

contextBridge.exposeInMainWorld('nexus', api)

export type NexusApi = typeof api