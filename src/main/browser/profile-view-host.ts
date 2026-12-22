import { WebContentsView, session, type BrowserWindow, type Session } from 'electron'
import type { AccountProfile, ViewBounds } from '@shared/types'
import { sanitizeUserAgent } from './user-agent'

export interface ProfileViewHostAdapter {
  showProfile: (profile: AccountProfile, url: string, sessionPath?: string) => void
  reloadProfileUrl: (profile: AccountProfile, url: string) => void
  hideAll: () => void
  suspendProfile: (profileId: string) => Promise<void> | void
  destroyProfile: (profileId: string, partitionId: string, wipeStorage: boolean) => Promise<void>
  destroyAll: () => Promise<void> | void
  setBounds: (bounds: ViewBounds) => void
}

interface MountedViewEntry {
  view: WebContentsView
  profileSession: Session
  partitionId: string
  currentUrl: string
  usesCustomPath: boolean
}

const DEFAULT_BOUNDS: ViewBounds = {
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  visible: false
}

export interface ElectronProfileViewHostOptions {
  getWindow: () => BrowserWindow | null
  appName?: string
  onManualLockShortcut?: () => void
}

function isManualLockShortcut(input: Electron.Input): boolean {
  if (input.type !== 'keyDown') return false
  const hasPrimaryModifier = process.platform === 'darwin' ? input.meta : input.control
  return hasPrimaryModifier && input.shift && input.key.toLowerCase() === 'l'
}

export class ElectronProfileViewHost implements ProfileViewHostAdapter {
  private readonly getWindow: () => BrowserWindow | null
  private readonly appName: string
  private readonly onManualLockShortcut?: () => void
  private readonly views = new Map<string, MountedViewEntry>()
  private activeProfileId: string | null = null
  private lastBounds: ViewBounds = { ...DEFAULT_BOUNDS }

  constructor(options: ElectronProfileViewHostOptions) {
    this.getWindow = options.getWindow
    this.appName = options.appName ?? 'Socialize'
    this.onManualLockShortcut = options.onManualLockShortcut
  }

  private getOrCreateEntry(profile: AccountProfile, url: string, sessionPath?: string): MountedViewEntry {
    const existing = this.views.get(profile.id)
    if (existing) return existing

    // ADR-0004: active unlocked partitions run from a private 0700 temp path
    // with persistent HTTP cache disabled.
    const usesCustomPath = Boolean(sessionPath)
    const profileSession = sessionPath
      ? session.fromPath(sessionPath, { cache: false })
      : session.fromPartition(profile.partitionId, { cache: false })

    const cleanUa = sanitizeUserAgent(profileSession.getUserAgent(), this.appName)
    profileSession.setUserAgent(cleanUa)

    const view = new WebContentsView({
      webPreferences: {
        session: profileSession,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false
      }
    })

    view.webContents.setUserAgent(cleanUa)

    view.webContents.on('before-input-event', (event, input) => {
      if (isManualLockShortcut(input)) {
        event.preventDefault()
        this.onManualLockShortcut?.()
      }
    })

    // Basic navigation hardening; full OAuth child-window routing arrives in #7.
    view.webContents.on('will-navigate', (event, targetUrl) => {
      if (targetUrl.startsWith('file://')) {
        event.preventDefault()
      }
    })

    void view.webContents.loadURL(url)

    const entry: MountedViewEntry = {
      view,
      profileSession,
      partitionId: profile.partitionId,
      currentUrl: url,
      usesCustomPath
    }
    this.views.set(profile.id, entry)
    return entry
  }

  private syncAttachedView(): void {
    const win = this.getWindow()
    if (!win || win.isDestroyed()) return

    for (const entry of this.views.values()) {
      win.contentView.removeChildView(entry.view)
    }

    if (!this.activeProfileId || !this.lastBounds.visible) return
    if (this.lastBounds.width <= 0 || this.lastBounds.height <= 0) return

    const active = this.views.get(this.activeProfileId)
    if (!active) return

    active.view.setBounds({
      x: Math.round(this.lastBounds.x),
      y: Math.round(this.lastBounds.y),
      width: Math.round(this.lastBounds.width),
      height: Math.round(this.lastBounds.height)
    })
    win.contentView.addChildView(active.view)
  }

  showProfile(profile: AccountProfile, url: string, sessionPath?: string): void {
    this.getOrCreateEntry(profile, url, sessionPath)
    this.activeProfileId = profile.id
    this.syncAttachedView()
  }

  reloadProfileUrl(profile: AccountProfile, url: string): void {
    const entry = this.views.get(profile.id)
    if (!entry) return
    if (entry.currentUrl === url) return
    entry.currentUrl = url
    void entry.view.webContents.loadURL(url)
  }

  hideAll(): void {
    this.activeProfileId = null
    this.syncAttachedView()
  }

  private async closeEntry(entry: MountedViewEntry): Promise<void> {
    const win = this.getWindow()
    if (win && !win.isDestroyed()) {
      win.contentView.removeChildView(entry.view)
    }
    try {
      await entry.profileSession.cookies.flushStore()
    } catch {
      // Best-effort flush before closing handles.
    }
    try {
      entry.profileSession.flushStorageData()
    } catch {
      // Best-effort flush before closing handles.
    }
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.close()
    }
  }

  async suspendProfile(profileId: string): Promise<void> {
    const entry = this.views.get(profileId)
    if (!entry) return
    this.views.delete(profileId)
    if (this.activeProfileId === profileId) {
      this.activeProfileId = null
    }
    await this.closeEntry(entry)
  }

  async destroyProfile(profileId: string, partitionId: string, wipeStorage: boolean): Promise<void> {
    const existing = this.views.get(profileId)
    await this.suspendProfile(profileId)
    if (wipeStorage && !existing?.usesCustomPath) {
      const profileSession = session.fromPartition(partitionId)
      await profileSession.clearStorageData()
      await profileSession.clearCache()
    }
  }

  async destroyAll(): Promise<void> {
    const entries = Array.from(this.views.values())
    this.views.clear()
    this.activeProfileId = null
    for (const entry of entries) {
      await this.closeEntry(entry)
    }
  }

  setBounds(bounds: ViewBounds): void {
    this.lastBounds = { ...bounds }
    this.syncAttachedView()
  }
}
