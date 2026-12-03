import { BrowserWindow, ipcMain, shell } from 'electron'
import { spawn } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { IPC } from '@shared/types'
import type {
  AppConfig,
  CopyRequest,
  DriveInfo,
  LibraryIndex,
  LibraryProgress,
  ListOptions,
  PlatformInfo,
  TransferProgress
} from '@shared/types'
import type { ConfigStore } from './config'
import { DriveWatcher, getDriveDiagnostics, listDrives } from './drives'
import {
  copyItems,
  getProperties,
  listDirectory,
  makeDirectory,
  renamePath
} from './fileOps'
import type { LibraryService } from './library'

interface IpcDependencies {
  config: ConfigStore
  watcher: DriveWatcher
  library: LibraryService
  platformInfo: PlatformInfo
  onConfigChanged: (config: AppConfig) => void
}

export function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }
}

function launchDetached(
  command: string,
  args: string[],
  options: Parameters<typeof spawn>[2]
): boolean {
  try {
    const child = spawn(command, args, { ...options, detached: true, stdio: 'ignore' })
    child.on('error', () => undefined)
    child.unref()
    return true
  } catch {
    return false
  }
}

export function registerIpc(deps: IpcDependencies): {
  transfers: Map<string, TransferProgress>
  startTransfer: (request: CopyRequest) => Promise<TransferProgress>
} {
  const { config, watcher, library, platformInfo, onConfigChanged } = deps
  const transfers = new Map<string, TransferProgress>()
  const controllers = new Map<string, AbortController>()

  const startTransfer = async (request: CopyRequest): Promise<TransferProgress> => {
    const controller = new AbortController()
    controllers.set(request.id, controller)
    try {
      const result = await copyItems(
        request,
        (progress) => {
          transfers.set(request.id, progress)
          broadcast(IPC.transferProgress, progress)
        },
        controller.signal
      )
      transfers.set(request.id, result)
      broadcast(IPC.transferProgress, result)
      return result
    } catch {
      const failed = transfers.get(request.id)
      if (failed) return failed
      const fallback: TransferProgress = {
        id: request.id,
        phase: 'error',
        sources: request.sources,
        destDir: request.destDir,
        move: Boolean(request.move),
        totalBytes: 0,
        transferredBytes: 0,
        totalFiles: 0,
        completedFiles: 0,
        currentFile: '',
        bytesPerSecond: 0,
        startedAt: Date.now(),
        finishedAt: Date.now(),
        error: 'Transfer failed'
      }
      transfers.set(request.id, fallback)
      return fallback
    } finally {
      controllers.delete(request.id)
    }
  }

  ipcMain.handle(IPC.platformInfo, () => platformInfo)

  ipcMain.handle(IPC.drivesList, async (): Promise<DriveInfo[]> => {
    const snapshot = watcher.snapshot()
    return snapshot.length > 0 ? snapshot : listDrives()
  })

  ipcMain.handle(IPC.drivesDiagnostics, () => getDriveDiagnostics())

  ipcMain.handle(IPC.fsList, async (_event, dirPath: string) => {
    const options: ListOptions = { showHidden: config.get().showHidden }
    return listDirectory(dirPath, options)
  })

  ipcMain.handle(IPC.fsCopy, async (_event, request: CopyRequest) => startTransfer(request))

  ipcMain.handle(IPC.fsCancel, (_event, id: string) => {
    const controller = controllers.get(id)
    if (!controller) return false
    controller.abort()
    return true
  })

  ipcMain.handle(IPC.transferRemove, (_event, id: string) => {
    transfers.delete(id)
    return true
  })

  ipcMain.handle(IPC.fsDelete, async (_event, paths: string[]) => {
    for (const target of paths) {
      try {
        await shell.trashItem(target)
      } catch {
        await rm(target, { recursive: true, force: true })
      }
    }
    return true
  })

  ipcMain.handle(IPC.fsRename, async (_event, oldPath: string, newName: string) =>
    renamePath(oldPath, newName)
  )

  ipcMain.handle(IPC.fsMkdir, async (_event, parent: string, name: string) =>
    makeDirectory(parent, name)
  )

  ipcMain.handle(IPC.fsProperties, async (_event, target: string) => getProperties(target))

  ipcMain.handle(IPC.fsOpen, async (_event, target: string) => {
    const error = await shell.openPath(target)
    return error === '' ? true : error
  })

  ipcMain.handle(IPC.fsReveal, (_event, target: string) => {
    shell.showItemInFolder(target)
    return true
  })

  ipcMain.handle(IPC.fsTerminal, (_event, target: string) => {
    const directory = target
    if (process.platform === 'win32') {
      const escaped = directory.replace(/'/g, "''")
      return launchDetached(
        'powershell.exe',
        ['-NoExit', '-Command', `Set-Location -LiteralPath '${escaped}'`],
        { cwd: directory, windowsHide: false }
      )
    }
    if (process.platform === 'darwin') {
      return launchDetached('open', ['-a', 'Terminal', directory], {})
    }
    return launchDetached('x-terminal-emulator', [], { cwd: directory })
  })

  // The renderer only needs metadata/stats; full item lists stay in the main
  // process and are queried through library:search. This keeps IPC payloads
  // small even for 250k-file indexes.
  const summarize = (index: LibraryIndex | null): LibraryIndex | null =>
    index ? { ...index, items: [] } : null

  ipcMain.handle(IPC.libraryIndex, async (_event, root: string, driveId: string) =>
    summarize(await library.index(root, driveId))
  )

  ipcMain.handle(IPC.libraryCancel, (_event, root: string) => {
    library.cancel(root)
    return true
  })

  ipcMain.handle(
    IPC.librarySearch,
    async (_event, root: string, query: string, libraryId?: string, limit?: number) =>
      library.search(root, query, libraryId, limit)
  )

  ipcMain.handle(IPC.libraryCached, async (_event, root: string): Promise<LibraryIndex | null> =>
    summarize(await library.getCached(root))
  )

  ipcMain.handle(IPC.configGet, () => config.get())

  ipcMain.handle(IPC.configSet, async (_event, patch: Partial<AppConfig>) => {
    const next = await config.set(patch)
    onConfigChanged(next)
    broadcast(IPC.configChanged, next)
    return next
  })

  ipcMain.handle(IPC.windowMinimize, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.handle(IPC.windowMaximize, (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
  })

  ipcMain.handle(IPC.windowClose, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle(IPC.windowIsMaximized, (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  })

  return { transfers, startTransfer }
}