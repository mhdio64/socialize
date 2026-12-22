import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateCheckResult } from '@shared/types'
import { checkGitHubReleases } from './update-checker'
import { supportsInAppInstall, type UpdaterDriver } from './app-updater'

export function createElectronUpdaterDriver(repo = 'mhdio64/socialize'): UpdaterDriver {
  // Never download or install executables silently without explicit user action.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowDowngrade = false

  const canInstall = () =>
    supportsInAppInstall({
      platform: process.platform,
      env: process.env,
      isPackaged: app.isPackaged
    })

  return {
    canInAppInstall: canInstall,
    check: async (): Promise<UpdateCheckResult> => {
      // Use GitHub Releases API directly for update alerts so unpackaged/dev and
      // .deb builds also receive accurate notifications with zero extra overhead.
      return checkGitHubReleases({
        currentVersion: app.getVersion(),
        repo
      })
    },
    download: async (onProgress) => {
      const progressListener = (info: { percent: number }) => {
        onProgress(info.percent)
      }
      autoUpdater.on('download-progress', progressListener)
      try {
        const result = await autoUpdater.checkForUpdates()
        if (!result || !result.updateInfo) {
          throw new Error('Could not resolve update metadata from GitHub Releases')
        }
        await autoUpdater.downloadUpdate()
      } finally {
        autoUpdater.removeListener('download-progress', progressListener)
      }
    },
    quitAndInstall: () => {
      autoUpdater.quitAndInstall(false, true)
    }
  }
}
