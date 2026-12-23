import {
  WebContentsView,
  app,
  dialog,
  session,
  shell,
  type BrowserWindow,
  type Session,
  type WebContents
} from 'electron'
import type {
  AccountProfile,
  NetworkRoute,
  PermissionDecision,
  PermissionKind,
  ViewBounds
} from '@shared/types'
import {
  buildAcceptLanguageHeader,
  buildElectronProxyConfig,
  getWebRtcPolicyForRoute,
  isMatchingProxyAuth
} from '../network/network-route'
import {
  buildDownloadSavePath,
  classifyNavigationTarget,
  evaluatePermissionRequest,
  mapElectronPermission
} from './security-policy'
import { sanitizeUserAgent } from './user-agent'

export interface ProfileRuntimePolicy {
  route: NetworkRoute
  localeOverride?: string
  timezoneOverride?: string
}

export interface ProfileViewHostAdapter {
  showProfile: (
    profile: AccountProfile,
    url: string,
    sessionPath?: string,
    runtime?: ProfileRuntimePolicy
  ) => Promise<void> | void
  updateProfileRuntime?: (profileId: string, runtime: ProfileRuntimePolicy) => Promise<void> | void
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
  profileLabel: string
  usesCustomPath: boolean
  runtime: ProfileRuntimePolicy
  childWindows: Set<BrowserWindow>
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
  getProfilePermissions?: (profileId: string) => Partial<Record<PermissionKind, PermissionDecision>>
  onSaveProfilePermission?: (
    profileId: string,
    permission: PermissionKind,
    decision: PermissionDecision
  ) => Promise<void> | void
  onPageTitleUpdated?: (profileId: string, title: string) => void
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
  private readonly getProfilePermissions?: ElectronProfileViewHostOptions['getProfilePermissions']
  private readonly onSaveProfilePermission?: ElectronProfileViewHostOptions['onSaveProfilePermission']
  private readonly onPageTitleUpdated?: ElectronProfileViewHostOptions['onPageTitleUpdated']
  private readonly views = new Map<string, MountedViewEntry>()
  private activeProfileId: string | null = null
  private lastBounds: ViewBounds = { ...DEFAULT_BOUNDS }

  constructor(options: ElectronProfileViewHostOptions) {
    this.getWindow = options.getWindow
    this.appName = options.appName ?? 'Socialize'
    this.onManualLockShortcut = options.onManualLockShortcut
    this.getProfilePermissions = options.getProfilePermissions
    this.onSaveProfilePermission = options.onSaveProfilePermission
    this.onPageTitleUpdated = options.onPageTitleUpdated
  }

  private async applyRuntimeToEntry(
    entry: MountedViewEntry,
    runtime: ProfileRuntimePolicy
  ): Promise<void> {
    entry.runtime = runtime
    const proxyConfig = buildElectronProxyConfig(runtime.route)
    await entry.profileSession.setProxy(proxyConfig)

    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.setWebRTCIPHandlingPolicy(getWebRtcPolicyForRoute(runtime.route))
    }
    for (const childWin of entry.childWindows) {
      if (!childWin.isDestroyed() && !childWin.webContents.isDestroyed()) {
        childWin.webContents.setWebRTCIPHandlingPolicy(getWebRtcPolicyForRoute(runtime.route))
      }
    }

    const acceptLanguage = buildAcceptLanguageHeader(runtime.localeOverride)
    entry.profileSession.webRequest.onBeforeSendHeaders(
      acceptLanguage
        ? (details, callback) => {
            callback({
              requestHeaders: {
                ...details.requestHeaders,
                'Accept-Language': acceptLanguage
              }
            })
          }
        : null
    )
  }

  private wireSecurityPolicies(profileId: string, entry: MountedViewEntry): void {
    const { profileSession, view } = entry

    // Deny silent clipboard reads and persist explicit per-profile hardware consent.
    profileSession.setPermissionCheckHandler((_webContents, permission, _requestingOrigin, details) => {
      const savedPermissions = this.getProfilePermissions?.(profileId)
      const resolution = evaluatePermissionRequest({
        permission,
        mediaTypes: details.mediaType ? [details.mediaType] : undefined,
        hasUserGesture: false,
        savedPermissions
      })
      return resolution === 'allow'
    })

    profileSession.setPermissionRequestHandler(
      async (_webContents, permission, callback, details) => {
        const mediaTypes = 'mediaTypes' in details ? details.mediaTypes : undefined
        const hasUserGesture = Boolean(
          'isMainFrame' in details && details.isMainFrame
            ? (details as { userGesture?: boolean }).userGesture
            : false
        )
        const savedPermissions = this.getProfilePermissions?.(profileId)
        const resolution = evaluatePermissionRequest({
          permission,
          mediaTypes,
          hasUserGesture,
          savedPermissions
        })

        if (resolution === 'allow') {
          callback(true)
          return
        }
        if (resolution === 'deny') {
          callback(false)
          return
        }

        const mapped = mapElectronPermission(permission, mediaTypes)
        const parentWin = this.getWindow()
        const response = await dialog.showMessageBox(parentWin ?? undefined!, {
          type: 'question',
          buttons: ['Allow', 'Deny'],
          defaultId: 1,
          cancelId: 1,
          title: 'Permission request',
          message: `"${entry.profileLabel}" is requesting ${mapped === 'other' ? permission : mapped} access.`,
          detail: 'Your decision is saved in your encrypted Vault for this Account Profile only.'
        })

        const decision: PermissionDecision = response.response === 0 ? 'allow' : 'deny'
        if (mapped !== 'clipboard-read' && mapped !== 'other') {
          await this.onSaveProfilePermission?.(profileId, mapped, decision)
        }
        callback(decision === 'allow')
      }
    )

    // Always prompt Save Dialog in OS Downloads and never auto-open downloaded files.
    profileSession.on('will-download', (_event, item) => {
      const downloadsDir = app.getPath('downloads')
      item.setSaveDialogOptions({
        defaultPath: buildDownloadSavePath(downloadsDir, item.getFilename())
      })
    })

    this.attachWebContentsSecurity(view.webContents, entry)
  }

  private attachWebContentsSecurity(contents: WebContents, entry: MountedViewEntry): void {
    const { profileSession } = entry

    contents.setWebRTCIPHandlingPolicy(getWebRtcPolicyForRoute(entry.runtime.route))
    contents.setBackgroundThrottling(true)

    // Same-origin / allowlisted OAuth popups inherit this exact Session & Network Route;
    // other external HTTP(S) links open in the OS default browser.
    contents.setWindowOpenHandler(({ url: targetUrl }) => {
      const action = classifyNavigationTarget(targetUrl, entry.currentUrl)
      if (action === 'same-session-popup') {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            webPreferences: {
              session: profileSession,
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              webSecurity: true,
              allowRunningInsecureContent: false
            }
          }
        }
      }
      if (action === 'external-browser') {
        void shell.openExternal(targetUrl)
      }
      return { action: 'deny' }
    })

    // Ensure child OAuth popup windows receive the exact same WebRTC, navigation,
    // proxy-auth, popup, and manual-lock protections as the primary profile view.
    contents.on('did-create-window', (childWindow) => {
      entry.childWindows.add(childWindow)
      childWindow.once('closed', () => {
        entry.childWindows.delete(childWindow)
      })
      this.attachWebContentsSecurity(childWindow.webContents, entry)
      const isSelected = this.activeProfileId === this.findProfileIdForEntry(entry)
      if (!childWindow.webContents.isDestroyed()) {
        childWindow.webContents.setAudioMuted(!isSelected)
      }
    })

    contents.on('will-navigate', (event, targetUrl) => {
      const action = classifyNavigationTarget(targetUrl, entry.currentUrl)
      if (action === 'block') {
        event.preventDefault()
      }
    })

    contents.on('login', (event, _request, authInfo, callback) => {
      if (
        authInfo.isProxy &&
        entry.runtime.route.mode === 'proxy' &&
        isMatchingProxyAuth(entry.runtime.route, authInfo.host, authInfo.port)
      ) {
        event.preventDefault()
        callback(entry.runtime.route.username ?? '', entry.runtime.route.password ?? '')
      }
    })

    contents.on('before-input-event', (event, input) => {
      if (isManualLockShortcut(input)) {
        event.preventDefault()
        this.onManualLockShortcut?.()
      }
    })
  }

  private async getOrCreateEntry(
    profile: AccountProfile,
    url: string,
    sessionPath?: string,
    runtime: ProfileRuntimePolicy = { route: { mode: 'system' } }
  ): Promise<MountedViewEntry> {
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

    const entry: MountedViewEntry = {
      view,
      profileSession,
      partitionId: profile.partitionId,
      currentUrl: url,
      profileLabel: profile.label,
      usesCustomPath,
      runtime,
      childWindows: new Set()
    }

    // Apply proxy, WebRTC, and browser security policies BEFORE first navigation.
    await this.applyRuntimeToEntry(entry, runtime)
    this.wireSecurityPolicies(profile.id, entry)

    view.webContents.on('page-title-updated', (_event, title) => {
      this.onPageTitleUpdated?.(profile.id, title)
    })

    void view.webContents.loadURL(url)
    this.views.set(profile.id, entry)
    return entry
  }

  private findProfileIdForEntry(target: MountedViewEntry): string | null {
    for (const [profileId, entry] of this.views.entries()) {
      if (entry === target) return profileId
    }
    return null
  }

  private setEntryPlaybackState(entry: MountedViewEntry, isSelectedProfile: boolean): void {
    // Behave like browser tabs: inactive profiles are hidden (triggering
    // Chromium's Page Visibility API & throttling) and muted so videos/audio
    // do not continue playing behind another Account Profile or Home.
    try {
      entry.view.setVisible(isSelectedProfile)
    } catch {
      // Ignore if native view handle is already torn down.
    }
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.setBackgroundThrottling(true)
      entry.view.webContents.setAudioMuted(!isSelectedProfile)
    }
    for (const childWin of entry.childWindows) {
      if (!childWin.isDestroyed() && !childWin.webContents.isDestroyed()) {
        childWin.webContents.setBackgroundThrottling(true)
        childWin.webContents.setAudioMuted(!isSelectedProfile)
      }
    }
  }

  private syncAttachedView(): void {
    const win = this.getWindow()
    if (!win || win.isDestroyed()) return

    for (const [profileId, entry] of this.views.entries()) {
      win.contentView.removeChildView(entry.view)
      this.setEntryPlaybackState(entry, profileId === this.activeProfileId)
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

  async showProfile(
    profile: AccountProfile,
    url: string,
    sessionPath?: string,
    runtime?: ProfileRuntimePolicy
  ): Promise<void> {
    const entry = await this.getOrCreateEntry(profile, url, sessionPath, runtime)
    entry.profileLabel = profile.label
    this.activeProfileId = profile.id
    this.syncAttachedView()
  }

  async updateProfileRuntime(profileId: string, runtime: ProfileRuntimePolicy): Promise<void> {
    const entry = this.views.get(profileId)
    if (!entry) return
    await this.applyRuntimeToEntry(entry, runtime)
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
    for (const childWin of entry.childWindows) {
      if (!childWin.isDestroyed()) {
        childWin.destroy()
      }
    }
    entry.childWindows.clear()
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
