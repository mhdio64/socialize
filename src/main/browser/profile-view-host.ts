import { WebContentsView, session, type BrowserWindow } from 'electron'
import type { AccountProfile, ViewBounds } from '@shared/types'
import { sanitizeUserAgent } from './user-agent'

export interface ProfileViewHostAdapter {
  showProfile: (profile: AccountProfile, url: string) => void
  reloadProfileUrl: (profile: AccountProfile, url: string) => void
  hideAll: () => void
  suspendProfile: (profileId: string) => void
  destroyProfile: (profileId: string, partitionId: string, wipeStorage: boolean) => Promise<void>
  destroyAll: () => void
  setBounds: (bounds: ViewBounds) => void
}

interface MountedViewEntry {
  view: WebContentsView
  partitionId: string
  currentUrl: string
}

const DEFAULT_BOUNDS: ViewBounds = {
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  visible: false
}

export class ElectronProfileViewHost implements ProfileViewHostAdapter {
  private readonly getWindow: () => BrowserWindow | null
  private readonly appName: string
  private readonly views = new Map<string, MountedViewEntry>()
  private activeProfileId: string | null = null
  private lastBounds: ViewBounds = { ...DEFAULT_BOUNDS }

  constructor(getWindow: () => BrowserWindow | null, appName = 'Socialize') {
    this.getWindow = getWindow
    this.appName = appName
  }

  private getOrCreateEntry(profile: AccountProfile, url: string): MountedViewEntry {
    const existing = this.views.get(profile.id)
    if (existing) return existing

    const profileSession = session.fromPartition(profile.partitionId, { cache: true })
    const cleanUa = sanitizeUserAgent(profileSession.getUserAgent(), this.appName)
    profileSession.setUserAgent(cleanUa)

    const view = new WebContentsView({
      webPreferences: {
        partition: profile.partitionId,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false
      }
    })

    view.webContents.setUserAgent(cleanUa)
    // Basic navigation hardening; full OAuth child-window routing arrives in #7.
    view.webContents.on('will-navigate', (event, targetUrl) => {
      if (targetUrl.startsWith('file://')) {
        event.preventDefault()
      }
    })

    void view.webContents.loadURL(url)

    const entry: MountedViewEntry = {
      view,
      partitionId: profile.partitionId,
      currentUrl: url
    }
    this.views.set(profile.id, entry)
    return entry
  }

  private syncAttachedView(): void {
    const win = this.getWindow()
    if (!win || win.isDestroyed()) return

    // Detach all managed views before re-attaching the single active visible view.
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

  showProfile(profile: AccountProfile, url: string): void {
    this.getOrCreateEntry(profile, url)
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

  suspendProfile(profileId: string): void {
    const entry = this.views.get(profileId)
    if (!entry) return
    const win = this.getWindow()
    if (win && !win.isDestroyed()) {
      win.contentView.removeChildView(entry.view)
    }
    entry.view.webContents.close()
    this.views.delete(profileId)
    if (this.activeProfileId === profileId) {
      this.activeProfileId = null
    }
  }

  async destroyProfile(profileId: string, partitionId: string, wipeStorage: boolean): Promise<void> {
    this.suspendProfile(profileId)
    if (wipeStorage) {
      const profileSession = session.fromPartition(partitionId)
      await profileSession.clearStorageData()
      await profileSession.clearCache()
    }
  }

  destroyAll(): void {
    const win = this.getWindow()
    for (const entry of this.views.values()) {
      if (win && !win.isDestroyed()) {
        win.contentView.removeChildView(entry.view)
      }
      entry.view.webContents.close()
    }
    this.views.clear()
    this.activeProfileId = null
  }

  setBounds(bounds: ViewBounds): void {
    this.lastBounds = { ...bounds }
    this.syncAttachedView()
  }
}
