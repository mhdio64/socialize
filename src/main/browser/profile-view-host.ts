import {
  Menu,
  WebContentsView,
  app,
  clipboard,
  dialog,
  session,
  shell,
  type BrowserWindow,
  type MenuItemConstructorOptions,
  type Session,
  type WebContents
} from 'electron'
import type {
  AccountProfile,
  CapturedMediaItem,
  CapturedMediaPreviewResult,
  Locale,
  MediaDownloadResult,
  NetworkRoute,
  PermissionDecision,
  PermissionKind,
  ProfileNavigationAction,
  ViewBounds
} from '@shared/types'
import {
  buildAcceptLanguageHeader,
  buildElectronProxyConfig,
  getWebRtcPolicyForRoute,
  isMatchingProxyAuth
} from '../network/network-route'
import {
  MAX_IMAGE_PREVIEW_BYTES,
  MAX_MEDIA_PREVIEW_BYTES,
  ProfileMediaCaptureStore,
  isAllowedPreviewMime,
  readResponseBytesWithLimit
} from './media-capture'
import { downloadMediaWithResume } from './media-downloader'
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
  flushAllSessions?: () => Promise<void>
  setBounds: (bounds: ViewBounds) => void
  listCapturedMedia?: (profileId: string) => CapturedMediaItem[]
  clearCapturedMedia?: (profileId: string) => void
  getCapturedMediaPreview?: (
    profileId: string,
    mediaId: string
  ) => Promise<CapturedMediaPreviewResult>
  downloadCapturedMedia?: (profileId: string, mediaId: string) => Promise<MediaDownloadResult>
  copyProfileSelection?: (profileId: string) => void
  navigateProfile?: (profileId: string, action: ProfileNavigationAction) => void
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
  getLocale?: () => Locale
  onManualLockShortcut?: () => void
  getProfilePermissions?: (profileId: string) => Partial<Record<PermissionKind, PermissionDecision>>
  onSaveProfilePermission?: (
    profileId: string,
    permission: PermissionKind,
    decision: PermissionDecision
  ) => Promise<void> | void
  onPageTitleUpdated?: (profileId: string, title: string) => void
  onMediaCountChanged?: (counts: Record<string, number>) => void
  onOpenMediaCapture?: (profileId: string) => void
}

function isHttpOrHttpsUrl(raw: string | undefined): boolean {
  if (!raw) return false
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function isManualLockShortcut(input: Electron.Input): boolean {
  if (input.type !== 'keyDown') return false
  const hasPrimaryModifier = process.platform === 'darwin' ? input.meta : input.control
  return hasPrimaryModifier && input.shift && input.key.toLowerCase() === 'l'
}

export class ElectronProfileViewHost implements ProfileViewHostAdapter {
  private readonly getWindow: () => BrowserWindow | null
  private readonly appName: string
  private readonly getLocale?: () => Locale
  private readonly onManualLockShortcut?: () => void
  private readonly getProfilePermissions?: ElectronProfileViewHostOptions['getProfilePermissions']
  private readonly onSaveProfilePermission?: ElectronProfileViewHostOptions['onSaveProfilePermission']
  private readonly onPageTitleUpdated?: ElectronProfileViewHostOptions['onPageTitleUpdated']
  private readonly onMediaCountChanged?: ElectronProfileViewHostOptions['onMediaCountChanged']
  private readonly onOpenMediaCapture?: ElectronProfileViewHostOptions['onOpenMediaCapture']
  private readonly mediaStore = new ProfileMediaCaptureStore()
  private readonly views = new Map<string, MountedViewEntry>()
  private activeProfileId: string | null = null
  private lastBounds: ViewBounds = { ...DEFAULT_BOUNDS }

  constructor(options: ElectronProfileViewHostOptions) {
    this.getWindow = options.getWindow
    this.appName = options.appName ?? 'Socialize'
    this.getLocale = options.getLocale
    this.onManualLockShortcut = options.onManualLockShortcut
    this.getProfilePermissions = options.getProfilePermissions
    this.onSaveProfilePermission = options.onSaveProfilePermission
    this.onPageTitleUpdated = options.onPageTitleUpdated
    this.onMediaCountChanged = options.onMediaCountChanged
    this.onOpenMediaCapture = options.onOpenMediaCapture
  }

  private emitMediaCounts(): void {
    if (!this.onMediaCountChanged) return
    const counts: Record<string, number> = {}
    for (const profileId of this.views.keys()) {
      const c = this.mediaStore.count(profileId)
      if (c > 0) counts[profileId] = c
    }
    this.onMediaCountChanged(counts)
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

    // Passive network-layer media observation (zero DOM scripts, zero extra requests).
    profileSession.webRequest.onCompleted((details) => {
      if (details.statusCode < 200 || details.statusCode >= 300) return
      const pageUrl = view.webContents.isDestroyed() ? undefined : view.webContents.getURL()
      const changed = this.mediaStore.record(profileId, {
        url: details.url,
        headers: details.responseHeaders,
        pageUrl,
        referrer: details.referrer
      })
      if (changed) {
        this.emitMediaCounts()
      }
    })

    this.attachWebContentsSecurity(view.webContents, entry, profileId)
  }

  private buildNativeContextMenu(
    contents: WebContents,
    params: Electron.ContextMenuParams,
    profileId: string
  ): Menu {
    const isFa = (this.getLocale?.() ?? 'fa') === 'fa'
    const template: MenuItemConstructorOptions[] = []

    const hasEditable = params.isEditable
    const hasSelection = Boolean(params.selectionText && params.selectionText.trim().length > 0)

    if (hasEditable || hasSelection) {
      if (hasEditable) {
        template.push({
          label: isFa ? 'برش' : 'Cut',
          enabled: params.editFlags.canCut,
          click: () => contents.cut()
        })
      }
      template.push({
        label: isFa ? 'کپی' : 'Copy',
        enabled: hasSelection || params.editFlags.canCopy,
        click: () => contents.copy()
      })
      if (hasEditable) {
        template.push({
          label: isFa ? 'جای‌گذاری' : 'Paste',
          enabled: params.editFlags.canPaste,
          click: () => contents.paste()
        })
      }
      template.push({
        label: isFa ? 'انتخاب همه' : 'Select All',
        click: () => contents.selectAll()
      })
    }

    if (params.mediaType === 'image' && isHttpOrHttpsUrl(params.srcURL)) {
      if (template.length > 0) template.push({ type: 'separator' })
      template.push(
        {
          label: isFa ? 'ذخیره تصویر...' : 'Save Image As...',
          click: () => contents.downloadURL(params.srcURL)
        },
        {
          label: isFa ? 'کپی تصویر' : 'Copy Image',
          click: () => contents.copyImageAt(params.x, params.y)
        },
        {
          label: isFa ? 'کپی لینک تصویر' : 'Copy Image Address',
          click: () => clipboard.writeText(params.srcURL)
        }
      )
    } else if (
      (params.mediaType === 'video' || params.mediaType === 'audio') &&
      isHttpOrHttpsUrl(params.srcURL)
    ) {
      if (template.length > 0) template.push({ type: 'separator' })
      template.push(
        {
          label:
            params.mediaType === 'video'
              ? isFa
                ? 'ذخیره ویدیو...'
                : 'Save Video As...'
              : isFa
                ? 'ذخیره صوت...'
                : 'Save Audio As...',
          click: () => contents.downloadURL(params.srcURL)
        },
        {
          label: isFa ? 'کپی لینک مدیا' : 'Copy Media Address',
          click: () => clipboard.writeText(params.srcURL)
        }
      )
    }

    if (isHttpOrHttpsUrl(params.linkURL)) {
      if (template.length > 0) template.push({ type: 'separator' })
      template.push(
        {
          label: isFa ? 'کپی لینک' : 'Copy Link Address',
          click: () => clipboard.writeText(params.linkURL)
        },
        {
          label: isFa ? 'باز کردن لینک در مرورگر سیستم' : 'Open Link in Browser',
          click: () => void shell.openExternal(params.linkURL)
        }
      )
    }

    if (template.length > 0) template.push({ type: 'separator' })
    const count = this.mediaStore.count(profileId)
    template.push({
      label: isFa
        ? count > 0
          ? `دانلود مدیاهای این صفحه... (${count})`
          : 'دانلود مدیاهای این صفحه...'
        : count > 0
          ? `Download Page Media... (${count})`
          : 'Download Page Media...',
      click: () => this.onOpenMediaCapture?.(profileId)
    })

    if (contents.navigationHistory.canGoBack()) {
      template.push({
        label: isFa ? 'بازگشت' : 'Back',
        click: () => contents.navigationHistory.goBack()
      })
    }
    template.push({
      label: isFa ? 'تازه‌سازی صفحه' : 'Reload',
      click: () => contents.reload()
    })

    return Menu.buildFromTemplate(template)
  }

  private attachWebContentsSecurity(
    contents: WebContents,
    entry: MountedViewEntry,
    profileId: string
  ): void {
    const { profileSession } = entry

    contents.setWebRTCIPHandlingPolicy(getWebRtcPolicyForRoute(entry.runtime.route))
    contents.setBackgroundThrottling(true)

    contents.on('context-menu', (_event, params) => {
      const menu = this.buildNativeContextMenu(contents, params, profileId)
      const parentWin = this.getWindow()
      menu.popup(parentWin ? { window: parentWin } : undefined)
    })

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
    // proxy-auth, popup, context-menu, and manual-lock protections as the primary profile view.
    contents.on('did-create-window', (childWindow) => {
      if (process.platform !== 'darwin') {
        childWindow.setMenuBarVisibility(false)
        childWindow.removeMenu()
      }
      entry.childWindows.add(childWindow)
      childWindow.once('closed', () => {
        entry.childWindows.delete(childWindow)
      })
      this.attachWebContentsSecurity(childWindow.webContents, entry, profileId)
      const isSelected = this.activeProfileId === profileId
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

  private async flushEntrySession(entry: MountedViewEntry): Promise<void> {
    try {
      await entry.profileSession.cookies.flushStore()
    } catch {
      // Best-effort flush.
    }
    try {
      entry.profileSession.flushStorageData()
    } catch {
      // Best-effort flush.
    }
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

    await this.flushEntrySession(entry)

    // Wait for WebContents teardown so Chromium releases SQLite/LevelDB handles
    // before the encrypted session archive packs the directory.
    if (!entry.view.webContents.isDestroyed()) {
      const contents = entry.view.webContents
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 2_500)
        contents.once('destroyed', () => {
          clearTimeout(timer)
          resolve()
        })
        contents.close()
      })
    }

    await this.flushEntrySession(entry)
  }

  async flushAllSessions(): Promise<void> {
    const entries = Array.from(this.views.values())
    await Promise.all(entries.map((entry) => this.flushEntrySession(entry)))
  }

  async suspendProfile(profileId: string): Promise<void> {
    this.mediaStore.clearProfile(profileId)
    const entry = this.views.get(profileId)
    if (!entry) {
      this.emitMediaCounts()
      return
    }
    this.views.delete(profileId)
    if (this.activeProfileId === profileId) {
      this.activeProfileId = null
    }
    await this.closeEntry(entry)
    this.emitMediaCounts()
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
    this.mediaStore.clearAll()
    const entries = Array.from(this.views.values())
    this.views.clear()
    this.activeProfileId = null
    for (const entry of entries) {
      await this.closeEntry(entry)
    }
    this.emitMediaCounts()
  }

  listCapturedMedia(profileId: string): CapturedMediaItem[] {
    return this.mediaStore.list(profileId)
  }

  clearCapturedMedia(profileId: string): void {
    this.mediaStore.clearProfile(profileId)
    this.emitMediaCounts()
  }

  async getCapturedMediaPreview(
    profileId: string,
    mediaId: string
  ): Promise<CapturedMediaPreviewResult> {
    const entry = this.views.get(profileId)
    const item = this.mediaStore.find(profileId, mediaId)
    if (!entry || !item || !isHttpOrHttpsUrl(item.url)) {
      return { available: false, reason: 'unavailable' }
    }

    if (!isAllowedPreviewMime(item.mimeType, item.kind)) {
      return { available: false, reason: 'unsupported' }
    }

    if (item.kind === 'image') {
      const cached = this.mediaStore.getPreview(profileId, mediaId)
      if (cached) return { available: true, dataUrl: cached }
    }

    const maxBytes = item.kind === 'image' ? MAX_IMAGE_PREVIEW_BYTES : MAX_MEDIA_PREVIEW_BYTES
    if (item.contentLength > maxBytes) {
      return { available: false, reason: 'too-large' }
    }

    try {
      const response = await entry.profileSession.fetch(item.url)
      if (!response.ok || !response.body) {
        return { available: false, reason: 'unavailable' }
      }

      const rawMime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''
      const effectiveMime = rawMime || item.mimeType
      if (!isAllowedPreviewMime(effectiveMime, item.kind)) {
        return { available: false, reason: 'unsupported' }
      }

      const bytes = await readResponseBytesWithLimit(response.body, maxBytes)
      if (!bytes) {
        return { available: false, reason: 'too-large' }
      }

      const dataUrl = `data:${effectiveMime};base64,${bytes.toString('base64')}`
      if (item.kind === 'image') {
        this.mediaStore.setPreview(profileId, mediaId, dataUrl, bytes.byteLength)
      }
      return { available: true, dataUrl }
    } catch {
      return { available: false, reason: 'unavailable' }
    }
  }

  async downloadCapturedMedia(profileId: string, mediaId: string): Promise<MediaDownloadResult> {
    const entry = this.views.get(profileId)
    const item = this.mediaStore.find(profileId, mediaId)
    if (!entry || !item || !isHttpOrHttpsUrl(item.url)) {
      return { saved: false }
    }

    const parentWin = this.getWindow()
    const saveDialogOptions = {
      defaultPath: buildDownloadSavePath(app.getPath('downloads'), item.filename)
    }
    const saveResult = parentWin
      ? await dialog.showSaveDialog(parentWin, saveDialogOptions)
      : await dialog.showSaveDialog(saveDialogOptions)
    if (saveResult.canceled || !saveResult.filePath) {
      return { saved: false }
    }

    await downloadMediaWithResume({
      url: item.url,
      destinationPath: saveResult.filePath,
      fetchFn: (url, init) => entry.profileSession.fetch(url, init),
      expectedSize: item.contentLength || undefined
    })

    return { saved: true, filePath: saveResult.filePath }
  }

  copyProfileSelection(profileId: string): void {
    const entry = this.views.get(profileId)
    if (!entry || entry.view.webContents.isDestroyed()) return
    entry.view.webContents.copy()
  }

  navigateProfile(profileId: string, action: ProfileNavigationAction): void {
    const entry = this.views.get(profileId)
    if (!entry || entry.view.webContents.isDestroyed()) return
    if (action === 'back' && entry.view.webContents.navigationHistory.canGoBack()) {
      entry.view.webContents.navigationHistory.goBack()
    } else if (action === 'forward' && entry.view.webContents.navigationHistory.canGoForward()) {
      entry.view.webContents.navigationHistory.goForward()
    } else if (action === 'reload') {
      entry.view.webContents.reload()
    }
  }

  setBounds(bounds: ViewBounds): void {
    this.lastBounds = { ...bounds }
    this.syncAttachedView()
  }
}
