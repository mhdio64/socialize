import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, session } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { NetworkRoute, UpdateCheckResult } from '@shared/types'
import { buildElectronProxyConfig, isMatchingProxyAuth } from '../network/network-route'
import { checkGitHubReleases } from './update-checker'
import {
  downloadDebResumable,
  installDebWithPkexec,
  parseLatestLinuxDebEntry
} from './resumable-deb-updater'
import { supportsInAppInstall, type UpdaterDriver } from './app-updater'

// Matches electron-updater's internal NET_SESSION_NAME partition so our global
// Network Route proxy applies to update checks and downloads cleanly.
const UPDATER_SESSION_PARTITION = 'electron-updater'

function detectLinuxPackageType(): string | null {
  if (process.platform !== 'linux') return null
  try {
    const markerPath = join(process.resourcesPath, 'package-type')
    if (!existsSync(markerPath)) return null
    return readFileSync(markerPath, 'utf8').trim() || null
  } catch {
    return null
  }
}

export interface ElectronUpdaterDriverOptions {
  repo?: string
  getNetworkRoute?: () => NetworkRoute
}

export function createElectronUpdaterDriver(
  repoOrOptions: string | ElectronUpdaterDriverOptions = 'mhdio64/socialize'
): UpdaterDriver {
  const options =
    typeof repoOrOptions === 'string' ? { repo: repoOrOptions } : repoOrOptions
  const repo = options.repo ?? 'mhdio64/socialize'
  const getNetworkRoute = options.getNetworkRoute ?? (() => ({ mode: 'system' as const }))

  // Track a downloaded, SHA-512-verified .deb path when using the resumable
  // HTTP Range downloader on Linux .deb installs.
  let downloadedDebPath: string | null = null

  // Never download or install executables silently without explicit user action.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowDowngrade = false

  // Handle proxy auth only for non-WebContents requests (updater net.request).
  app.on('login', (event, webContents, _request, authInfo, callback) => {
    if (webContents) return
    const route = getNetworkRoute()
    if (
      authInfo.isProxy &&
      route.mode === 'proxy' &&
      route.username &&
      isMatchingProxyAuth(route, authInfo.host, authInfo.port)
    ) {
      event.preventDefault()
      callback(route.username, route.password ?? '')
    }
  })

  const configureUpdaterSession = async () => {
    const updaterSession = session.fromPartition(UPDATER_SESSION_PARTITION, { cache: false })
    const route = getNetworkRoute()
    await updaterSession.setProxy(buildElectronProxyConfig(route))
    return updaterSession
  }

  const isResumableDebMode = () =>
    process.platform === 'linux' &&
    !process.env['APPIMAGE'] &&
    detectLinuxPackageType() === 'deb'

  const canInstall = () =>
    supportsInAppInstall({
      platform: process.platform,
      env: process.env,
      isPackaged: app.isPackaged,
      packageType: detectLinuxPackageType()
    })

  return {
    canInAppInstall: canInstall,
    check: async (): Promise<UpdateCheckResult> => {
      const updaterSession = await configureUpdaterSession()
      // Use GitHub Releases API directly via the proxy-aware updater session so
      // update alerts respect the user's configured default Network Route.
      return checkGitHubReleases({
        currentVersion: app.getVersion(),
        repo,
        fetchFn: (url, init) => updaterSession.fetch(url, init)
      })
    },
    download: async (onProgress) => {
      const updaterSession = await configureUpdaterSession()

      // Linux .deb packages lack blockmap delta updates and download ~98 MB.
      // Use HTTP Range resume so transient drops never restart from byte 0.
      if (isResumableDebMode()) {
        const manifestUrl = `https://github.com/${repo}/releases/latest/download/latest-linux.yml`
        const manifestRes = await updaterSession.fetch(manifestUrl, {
          headers: { 'User-Agent': 'Socialize-Updater' }
        })
        if (!manifestRes.ok) {
          throw new Error(`Could not fetch update manifest (HTTP ${manifestRes.status})`)
        }
        const manifestText = await manifestRes.text()
        const debAsset = parseLatestLinuxDebEntry(manifestText)
        if (!debAsset) {
          throw new Error('Could not locate .deb update metadata in latest-linux.yml')
        }
        const downloadUrl = `https://github.com/${repo}/releases/download/v${debAsset.version}/${debAsset.filename}`
        downloadedDebPath = await downloadDebResumable({
          asset: debAsset,
          downloadUrl,
          cacheDir: join(app.getPath('temp'), 'socialize-updates'),
          fetchFn: (url, init) => updaterSession.fetch(url, init),
          onProgress
        })
        return
      }

      const progressListener = (info: {
        percent: number
        transferred?: number
        total?: number
        bytesPerSecond?: number
      }) => {
        onProgress({
          percent: info.percent,
          transferred: info.transferred,
          total: info.total,
          bytesPerSecond: info.bytesPerSecond
        })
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
      if (downloadedDebPath) {
        installDebWithPkexec(downloadedDebPath)
        app.relaunch()
        app.exit(0)
        return
      }
      autoUpdater.quitAndInstall(false, true)
    }
  }
}
