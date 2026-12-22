import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { FileVaultStorage } from './storage/file-vault-storage'
import { ElectronProfileViewHost } from './browser/profile-view-host'
import { VaultService } from './vault/vault-service'
import { registerIpcHandlers } from './ipc/register-ipc'

let mainWindow: BrowserWindow | null = null
let vaultService: VaultService | null = null

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 900,
    minHeight: 620,
    show: false,
    title: 'Socialize',
    backgroundColor: '#f8fafc',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  })

  // Prevent shell hijacking or opening arbitrary windows from the renderer shell.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, targetUrl) => {
    const devServerUrl = process.env['ELECTRON_RENDERER_URL']
    if (devServerUrl && targetUrl.startsWith(devServerUrl)) return
    event.preventDefault()
  })

  win.once('ready-to-show', () => {
    win.show()
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (devServerUrl) {
    void win.loadURL(devServerUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    const vaultDir = join(app.getPath('userData'), 'vault')
    const viewHost = new ElectronProfileViewHost(() => mainWindow, app.getName())
    vaultService = new VaultService({
      storage: new FileVaultStorage(vaultDir),
      viewHost
    })

    registerIpcHandlers(vaultService)
    mainWindow = createMainWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow()
      }
    })
  })

  app.on('before-quit', () => {
    if (vaultService) {
      void vaultService.lockVault()
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
