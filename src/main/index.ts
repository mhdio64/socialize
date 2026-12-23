import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, Menu, Notification, powerMonitor, safeStorage, shell, systemPreferences, type Tray } from 'electron'
import { IPC_EVENTS } from '@shared/ipc'
import type { AppStateSnapshot, UpdateStatus } from '@shared/types'
import { FileVaultStorage } from './storage/file-vault-storage'
import { TempSessionStore } from './vault/temp-session-store'
import { ElectronProfileViewHost } from './browser/profile-view-host'
import { AutoLockController } from './security/auto-lock'
import { ElectronSafeStorageKeychain } from './security/os-keychain'
import { NotificationCoordinator } from './notifications/notification-manager'
import { createSystemTray } from './tray/system-tray'
import { AppUpdaterCoordinator } from './updates/app-updater'
import { createElectronUpdaterDriver } from './updates/electron-updater-driver'
import { VaultService } from './vault/vault-service'
import { registerIpcHandlers } from './ipc/register-ipc'

let mainWindow: BrowserWindow | null = null
let vaultService: VaultService | null = null
let autoLock: AutoLockController | null = null
let notifications: NotificationCoordinator | null = null
let appUpdater: AppUpdaterCoordinator | null = null
let tray: Tray | null = null
let isQuitting = false
let checkpointTimer: NodeJS.Timeout | null = null

function startSessionCheckpointing(): void {
  if (checkpointTimer) return
  checkpointTimer = setInterval(() => {
    if (vaultService?.isUnlocked()) {
      void vaultService.checkpointSessions().catch((error) => {
        console.error('Periodic session checkpoint failed:', error)
      })
    }
  }, 60_000)
  checkpointTimer.unref()
}

function stopSessionCheckpointing(): void {
  if (!checkpointTimer) return
  clearInterval(checkpointTimer)
  checkpointTimer = null
}

function gracefulSignalShutdown(): void {
  if (isQuitting) return
  isQuitting = true
  stopSessionCheckpointing()
  autoLock?.stop()
  if (!vaultService?.isUnlocked()) {
    app.exit(0)
    return
  }
  const forceTimer = setTimeout(() => {
    app.exit(0)
  }, 6_000)
  forceTimer.unref()
  void vaultService
    .lockVault()
    .catch((error) => {
      console.error('Failed to lock Vault during signal shutdown:', error)
    })
    .finally(() => {
      clearTimeout(forceTimer)
      app.exit(0)
    })
}

function broadcastState(snapshot: AppStateSnapshot): void {
  if (snapshot.status !== 'unlocked') {
    notifications?.clearAll()
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_EVENTS.STATE_CHANGED, snapshot)
  }
}

function broadcastBadges(counts: Record<string, number>): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_EVENTS.BADGES_CHANGED, counts)
  }
}

function broadcastUpdateStatus(status: UpdateStatus): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_EVENTS.UPDATE_STATUS, status)
  }
}

function broadcastMediaCounts(counts: Record<string, number>): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_EVENTS.MEDIA_COUNT_CHANGED, counts)
  }
}

function broadcastOpenMediaCapture(profileId: string): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_EVENTS.OPEN_MEDIA_CAPTURE, profileId)
  }
}

function isManualLockShortcut(input: Electron.Input): boolean {
  if (input.type !== 'keyDown') return false
  const hasPrimaryModifier = process.platform === 'darwin' ? input.meta : input.control
  return hasPrimaryModifier && input.shift && input.key.toLowerCase() === 'l'
}

function resolveWindowIconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath, 'icon.png'),
    join(__dirname, '../../build/icon.png')
  ]
  return candidates.find((candidate) => existsSync(candidate))
}

function createMainWindow(): BrowserWindow {
  const windowIcon = resolveWindowIconPath()
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 900,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    title: 'Socialize',
    backgroundColor: '#f8fafc',
    ...(windowIcon ? { icon: windowIcon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  })

  if (process.platform !== 'darwin') {
    win.setMenuBarVisibility(false)
    win.removeMenu()
  }

  // Prevent shell hijacking or opening arbitrary windows from the renderer shell.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, targetUrl) => {
    const devServerUrl = process.env['ELECTRON_RENDERER_URL']
    if (devServerUrl && targetUrl.startsWith(devServerUrl)) return
    event.preventDefault()
  })

  win.webContents.on('before-input-event', (event, input) => {
    if (isManualLockShortcut(input)) {
      event.preventDefault()
      void autoLock?.trigger('manual')
    }
  })

  win.once('ready-to-show', () => {
    win.show()
  })

  // Minimize to tray while running so unlocked desktop notifications continue arriving.
  win.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault()
      win.hide()
    }
  })
  win.on('hide', () => {
    if (vaultService?.isUnlocked()) {
      void vaultService.checkpointSessions().catch((error) => {
        console.error('Hide session checkpoint failed:', error)
      })
    }
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (devServerUrl) {
    void win.loadURL(devServerUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow()
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(async () => {
    if (process.platform !== 'darwin') {
      Menu.setApplicationMenu(null)
    }
    const vaultDir = join(app.getPath('userData'), 'vault')
    const sessionStore = new TempSessionStore()
    const keychain = new ElectronSafeStorageKeychain({
      vaultDir,
      isEncryptionAvailable: () => safeStorage.isEncryptionAvailable(),
      getSelectedStorageBackend: () =>
        typeof safeStorage.getSelectedStorageBackend === 'function'
          ? safeStorage.getSelectedStorageBackend()
          : 'unknown',
      encryptString: (plainText) => safeStorage.encryptString(plainText),
      decryptString: (encrypted) => safeStorage.decryptString(encrypted),
      canPromptTouchId: () =>
        process.platform === 'darwin' && systemPreferences.canPromptTouchID(),
      promptTouchId: (reason) => systemPreferences.promptTouchID(reason)
    })
    const viewHost = new ElectronProfileViewHost({
      getWindow: () => mainWindow,
      appName: app.getName(),
      getLocale: () => vaultService?.getLocale() ?? 'fa',
      onManualLockShortcut: () => {
        void autoLock?.trigger('manual')
      },
      getProfilePermissions: (profileId) => vaultService?.getProfilePermissions(profileId) ?? {},
      onSaveProfilePermission: async (profileId, permission, decision) => {
        await vaultService?.setProfilePermission(profileId, permission, decision)
      },
      onPageTitleUpdated: (profileId, title) => {
        notifications?.updateUnreadFromTitle(profileId, title)
      },
      onMediaCountChanged: broadcastMediaCounts,
      onOpenMediaCapture: broadcastOpenMediaCapture
    })

    notifications = new NotificationCoordinator({
      isUnlocked: () => vaultService?.isUnlocked() ?? false,
      getPrivacyMode: () => vaultService?.getNotificationPrivacyMode() ?? true,
      getLocale: () => vaultService?.getLocale() ?? 'fa',
      showOsNotification: (payload) => {
        if (!Notification.isSupported()) return
        const n = new Notification({ title: payload.title, body: payload.body })
        n.on('click', () => {
          showMainWindow()
        })
        n.show()
      },
      onBadgesChanged: broadcastBadges
    })

    appUpdater = new AppUpdaterCoordinator({
      currentVersion: app.getVersion(),
      repo: 'mhdio64/socialize',
      driver: createElectronUpdaterDriver({
        repo: 'mhdio64/socialize',
        getNetworkRoute: () => vaultService?.getDefaultNetworkRoute() ?? { mode: 'system' }
      }),
      beforeQuitAndInstall: async () => {
        isQuitting = true
        stopSessionCheckpointing()
        autoLock?.stop()
        if (vaultService?.isUnlocked()) {
          await vaultService.lockVault()
        }
      },
      openExternalUrl: async (url) => {
        await shell.openExternal(url)
      },
      onStatusChanged: broadcastUpdateStatus
    })

    vaultService = new VaultService({
      storage: new FileVaultStorage(vaultDir),
      viewHost,
      sessionStore,
      keychain,
      updater: appUpdater,
      backupIo: {
        saveBackup: async (serialized) => {
          const result = await dialog.showSaveDialog(mainWindow ?? undefined!, {
            title: 'Export Encrypted Vault Backup',
            defaultPath: join(app.getPath('documents'), 'socialize-backup.svb'),
            filters: [{ name: 'Socialize Encrypted Backup', extensions: ['svb'] }]
          })
          if (result.canceled || !result.filePath) {
            return { saved: false }
          }
          await writeFile(result.filePath, serialized, { encoding: 'utf8', mode: 0o600 })
          return { saved: true, filePath: result.filePath }
        },
        openBackup: async () => {
          const result = await dialog.showOpenDialog(mainWindow ?? undefined!, {
            title: 'Import Encrypted Vault Backup',
            properties: ['openFile'],
            filters: [{ name: 'Socialize Encrypted Backup', extensions: ['svb'] }]
          })
          if (result.canceled || result.filePaths.length === 0) {
            return null
          }
          return readFile(result.filePaths[0], 'utf8')
        }
      },
      onStateChanged: broadcastState
    })

    // Sweep orphaned temporary session directories before any unlock attempt.
    await vaultService.initialize()

    autoLock = new AutoLockController({
      getIdleSeconds: () => powerMonitor.getSystemIdleTime(),
      getIdleTimeoutMinutes: () => vaultService?.getIdleTimeoutMinutes() ?? 0,
      isUnlocked: () => vaultService?.isUnlocked() ?? false,
      onLock: async () => {
        await vaultService?.lockVault()
      }
    })
    autoLock.start()
    startSessionCheckpointing()

    process.on('SIGTERM', gracefulSignalShutdown)
    process.on('SIGINT', gracefulSignalShutdown)

    powerMonitor.on('suspend', () => {
      void autoLock?.trigger('sleep')
    })
    powerMonitor.on('lock-screen', () => {
      void autoLock?.trigger('sleep')
    })

    registerIpcHandlers(vaultService, () =>
      mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null
    )
    mainWindow = createMainWindow()

    // Perform a lightweight release check shortly after launch when enabled
    // (never downloads or installs anything without explicit user confirmation).
    setTimeout(() => {
      if (vaultService?.getAutoCheckUpdates() !== false) {
        void appUpdater?.checkForUpdates()
      }
    }, 5_000).unref()

    try {
      tray = createSystemTray({
        onShow: () => {
          showMainWindow()
        },
        onLock: () => {
          void autoLock?.trigger('manual')
        },
        onQuit: () => {
          app.quit()
        }
      })
    } catch {
      tray = null
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow()
      }
    })
  })

  app.on('before-quit', (event) => {
    if (isQuitting) return
    isQuitting = true
    stopSessionCheckpointing()
    autoLock?.stop()
    if (vaultService?.isUnlocked()) {
      event.preventDefault()
      void vaultService
        .lockVault()
        .catch((error) => {
          console.error('Failed to lock Vault before quit:', error)
        })
        .finally(() => {
          app.quit()
        })
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
