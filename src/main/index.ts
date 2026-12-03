import { app, BrowserWindow, Menu, nativeImage, protocol, Tray } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { net } from 'electron'
import { IPC } from '@shared/types'
import type { AppConfig, DriveInfo, LibraryProgress, PlatformInfo } from '@shared/types'
import { ConfigStore } from './config'
import { DriveWatcher, listDrives } from './drives'
import { broadcast, registerIpc } from './ipc'
import { LibraryService } from './library'
import { appDataDirectory } from './storagePath'

const isWindows = process.platform === 'win32'
const startHidden = isWindows && process.argv.includes('--hidden')

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

const config = new ConfigStore()
const watcher = new DriveWatcher()

const library = new LibraryService(
  join(appDataDirectory(), 'library-cache'),
  () => config.get().libraries,
  (progress: LibraryProgress) => broadcast(IPC.libraryProgress, progress)
)

const platformInfo: PlatformInfo = {
  platform: process.platform,
  version: app.getVersion(),
  isWindows,
  autoOpenSupported: isWindows,
  appName: 'NexusDrive'
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'nexus-file',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
])

function resourcePath(name: string): string {
  const candidates = [
    join(process.resourcesPath, name),
    join(__dirname, '..', '..', 'build', name),
    join(process.cwd(), 'build', name)
  ]
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]
}

function showMainWindow(): BrowserWindow {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createWindow()
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
  return mainWindow
}

function createWindow(): BrowserWindow {
  const preloadDir = join(__dirname, '..', 'preload')
  const preloadFile =
    ['index.mjs', 'index.js'].find((file) => existsSync(join(preloadDir, file))) ?? 'index.mjs'

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    frame: false,
    backgroundColor: '#f3f5f9',
    title: 'NexusDrive',
    icon: resourcePath('icon.png'),
    webPreferences: {
      preload: join(preloadDir, preloadFile),
      contextIsolation: true,
      nodeIntegration: false,
      // The preload bundle is ESM (index.mjs). Electron only supports ESM
      // preloads when the renderer sandbox is disabled; with sandbox: true
      // the bridge silently fails and window.nexus is undefined.
      sandbox: false,
      spellcheck: false
    }
  })

  window.once('ready-to-show', () => {
    if (!startHidden) window.show()
  })

  window.on('close', (event) => {
    if (isWindows && config.get().minimizeToTray && !isQuitting) {
      event.preventDefault()
      window.hide()
    }
  })

  const sendMaximized = (): void => {
    if (!window.isDestroyed()) {
      window.webContents.send(IPC.windowMaximizedChanged, window.isMaximized())
    }
  }
  window.on('maximize', sendMaximized)
  window.on('unmaximize', sendMaximized)

  window.webContents.setWindowOpenHandler(({ url }) => {
    void import('electron').then(({ shell }) => shell.openExternal(url))
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '..', 'renderer', 'index.html'))
  }

  return window
}

function buildTrayMenu(): Menu {
  return Menu.buildFromTemplate([
    { label: 'Open NexusDrive', click: () => showMainWindow() },
    {
      label: 'Auto-open on drive connect',
      type: 'checkbox',
      checked: config.get().autoOpenOnConnect,
      enabled: isWindows,
      click: (item) => {
        void config.set({ autoOpenOnConnect: item.checked }).then((next) => {
          applyConfig(next)
          broadcast(IPC.configChanged, next)
        })
      }
    },
    {
      label: 'Game Mode (reduce background activity)',
      type: 'checkbox',
      checked: config.get().gameMode,
      click: (item) => {
        void config.set({ gameMode: item.checked }).then((next) => {
          applyConfig(next)
          broadcast(IPC.configChanged, next)
        })
      }
    },
    { type: 'separator' },
    {
      label: 'Quit NexusDrive',
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])
}

function createTray(): void {
  if (tray) return
  const iconPath = resourcePath('tray.png')
  const image = existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty()
  tray = new Tray(image)
  tray.setToolTip('NexusDrive — external storage console')
  tray.setContextMenu(buildTrayMenu())
  tray.on('click', () => showMainWindow())
}

function applyConfig(next: AppConfig): void {
  if (isWindows) {
    app.setLoginItemSettings({
      openAtLogin: next.launchAtLogin,
      args: ['--hidden']
    })
  }
  // Game Mode slows drive polling and stops background indexing. It cannot
  // make the physical disk faster, but it avoids competing for disk/CPU.
  watcher.setPollInterval(next.gameMode ? 10000 : 2500)
  if (next.gameMode) library.cancelAll()
  tray?.setContextMenu(buildTrayMenu())
}

function handleDriveConnected(drive: DriveInfo): void {
  const current = config.get()
  if (current.autoOpenOnConnect) {
    const window = showMainWindow()
    const send = (): void => window.webContents.send(IPC.driveConnected, drive)
    if (window.webContents.isLoading()) {
      window.webContents.once('did-finish-load', send)
    } else {
      send()
    }
  }
  if (current.autoIndexOnConnect && !current.gameMode) {
    void library.index(drive.root, drive.id).catch(() => undefined)
  }
}

const singleInstance = app.requestSingleInstanceLock()
if (!singleInstance) {
  app.quit()
} else {
  app.on('second-instance', () => showMainWindow())

  app.whenReady().then(async () => {
    await config.load()
    applyConfig(config.get())

    protocol.handle('nexus-file', (request) => {
      try {
        const url = new URL(request.url)
        let filePath = decodeURIComponent(url.pathname)
        if (isWindows && /^\/[A-Za-z]:\//.test(filePath)) filePath = filePath.slice(1)
        return net.fetch(pathToFileURL(filePath).toString())
      } catch {
        return new Response('Not found', { status: 404 })
      }
    })

    registerIpc({
      config,
      watcher,
      library,
      platformInfo,
      onConfigChanged: applyConfig
    })

    Menu.setApplicationMenu(null)
    createTray()
    mainWindow = createWindow()
    if (startHidden) mainWindow.hide()

    if (isWindows) {
      watcher.on('changed', (drives) => broadcast(IPC.drivesChanged, drives))
      watcher.on('connected', handleDriveConnected)
      watcher.start()
    } else {
      // Non-Windows: do not intercept drive mounting. The OS default
      // (Finder / Files / file manager) keeps control of the experience.
      void listDrives().then((drives) => broadcast(IPC.drivesChanged, drives))
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow()
      else showMainWindow()
    })
  })
}

app.on('before-quit', () => {
  isQuitting = true
  watcher.stop()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event, url) => {
    const current = contents.getURL()
    if (current && url !== current) event.preventDefault()
  })
})