import type { UpdateCheckResult, UpdateStatus } from '@shared/types'
import { compareSemver } from './update-checker'

export interface UpdaterDriver {
  check: () => Promise<UpdateCheckResult>
  download: (onProgress: (percent: number) => void) => Promise<void>
  quitAndInstall: () => void
  canInAppInstall: () => boolean
}

export interface AppUpdaterCoordinatorOptions {
  currentVersion: string
  repo?: string
  driver: UpdaterDriver
  beforeQuitAndInstall: () => Promise<void>
  openExternalUrl: (url: string) => Promise<void> | void
  onStatusChanged: (status: UpdateStatus) => void
}

/**
 * Coordinates in-app update alerts, user-confirmed downloads, and safe
 * restarts that always trigger Strict Lock before installing an update.
 */
export class AppUpdaterCoordinator {
  private readonly currentVersion: string
  private readonly repo: string
  private readonly driver: UpdaterDriver
  private readonly beforeQuitAndInstall: () => Promise<void>
  private readonly openExternalUrl: (url: string) => Promise<void> | void
  private readonly onStatusChanged: (status: UpdateStatus) => void

  private status: UpdateStatus
  private latestReleaseUrl: string
  private latestVersion: string | null = null

  constructor(options: AppUpdaterCoordinatorOptions) {
    this.currentVersion = options.currentVersion
    this.repo = options.repo ?? 'mhdio64/socialize'
    this.driver = options.driver
    this.beforeQuitAndInstall = options.beforeQuitAndInstall
    this.openExternalUrl = options.openExternalUrl
    this.onStatusChanged = options.onStatusChanged

    this.status = { state: 'idle', currentVersion: this.currentVersion }
    this.latestReleaseUrl = `https://github.com/${this.repo}/releases`
  }

  private setStatus(next: UpdateStatus): UpdateStatus {
    this.status = next
    this.onStatusChanged(next)
    return next
  }

  getStatus(): UpdateStatus {
    return this.status
  }

  async checkForUpdates(): Promise<UpdateCheckResult> {
    if (this.status.state === 'downloading' || this.status.state === 'downloaded') {
      return {
        currentVersion: this.currentVersion,
        latestVersion: this.latestVersion ?? undefined,
        updateAvailable: Boolean(this.latestVersion),
        releaseUrl: this.latestReleaseUrl
      }
    }

    this.setStatus({ state: 'checking', currentVersion: this.currentVersion })
    const result = await this.driver.check()

    if (result.error) {
      this.setStatus({
        state: 'error',
        currentVersion: this.currentVersion,
        message: result.error
      })
      return result
    }

    const latest = result.latestVersion ?? this.currentVersion
    const isNewer =
      result.updateAvailable || compareSemver(this.currentVersion, latest) < 0

    if (isNewer) {
      this.latestVersion = latest
      if (result.releaseUrl && result.releaseUrl.startsWith('https://github.com/')) {
        this.latestReleaseUrl = result.releaseUrl
      }
      this.setStatus({
        state: 'available',
        currentVersion: this.currentVersion,
        latestVersion: latest,
        releaseUrl: this.latestReleaseUrl,
        canInAppInstall: this.driver.canInAppInstall()
      })
    } else {
      this.latestVersion = null
      this.setStatus({ state: 'up-to-date', currentVersion: this.currentVersion })
    }

    return {
      ...result,
      updateAvailable: isNewer,
      latestVersion: latest,
      releaseUrl: this.latestReleaseUrl
    }
  }

  async downloadUpdate(): Promise<UpdateStatus> {
    if (this.status.state !== 'available' || !this.latestVersion) {
      return this.status
    }
    if (!this.driver.canInAppInstall()) {
      await this.openExternalUrl(this.latestReleaseUrl)
      return this.status
    }

    const targetVersion = this.latestVersion
    this.setStatus({
      state: 'downloading',
      currentVersion: this.currentVersion,
      latestVersion: targetVersion,
      percent: 0
    })

    try {
      await this.driver.download((rawPercent) => {
        const clamped = Math.max(0, Math.min(100, Math.round(rawPercent)))
        this.setStatus({
          state: 'downloading',
          currentVersion: this.currentVersion,
          latestVersion: targetVersion,
          percent: clamped
        })
      })
      return this.setStatus({
        state: 'downloaded',
        currentVersion: this.currentVersion,
        latestVersion: targetVersion
      })
    } catch (error) {
      return this.setStatus({
        state: 'error',
        currentVersion: this.currentVersion,
        message: error instanceof Error ? error.message : 'Failed to download update'
      })
    }
  }

  async installUpdate(): Promise<void> {
    if (this.status.state !== 'downloaded') return
    // Always enforce Strict Lock & flush the encrypted Vault before restarting.
    await this.beforeQuitAndInstall()
    this.driver.quitAndInstall()
  }

  async openReleasePage(): Promise<void> {
    if (!this.latestReleaseUrl.startsWith('https://github.com/')) return
    await this.openExternalUrl(this.latestReleaseUrl)
  }
}

/**
 * Determines whether the current packaged platform supports safe in-place
 * self-updates via electron-updater without manual browser downloads.
 */
export function supportsInAppInstall(options: {
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  isPackaged: boolean
  packageType?: string | null
}): boolean {
  if (!options.isPackaged) return false
  if (options.platform === 'win32') return true
  if (options.platform === 'linux') {
    if (Boolean(options.env['APPIMAGE'])) return true
    const pkg = options.packageType?.trim().toLowerCase()
    return pkg === 'deb' || pkg === 'rpm' || pkg === 'pacman'
  }
  // Unsigned macOS builds cannot apply Squirrel.Mac updates automatically.
  return false
}
