export type Locale = 'fa' | 'en'

export type PlatformId =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'x'
  | 'telegram'
  | 'bale'
  | 'eitaa'
  | 'reddit'

export type TelegramClientVariant = 'webk' | 'weba'

export type ProxyProtocol = 'http' | 'socks5'

export type PermissionKind = 'camera' | 'microphone' | 'screen' | 'geolocation'

export type PermissionDecision = 'allow' | 'deny'

export type CapturedMediaKind = 'image' | 'video' | 'audio'

export interface CapturedMediaItem {
  id: string
  url: string
  kind: CapturedMediaKind
  mimeType: string
  contentLength: number
  filename: string
  capturedAt: number
  pageUrl?: string
  referrer?: string
}

export interface CapturedMediaPreviewResult {
  available: boolean
  dataUrl?: string
  reason?: 'too-large' | 'unsupported' | 'unavailable'
}

export interface MediaDownloadResult {
  saved: boolean
  filePath?: string
}

export type ProfileNavigationAction = 'back' | 'forward' | 'reload'

export type NetworkRoute =
  | { mode: 'direct' }
  | { mode: 'system' }
  | {
      mode: 'proxy'
      protocol: ProxyProtocol
      host: string
      port: number
      username?: string
      password?: string
    }

export interface NetworkTestResult {
  reachable: boolean
  latencyMs?: number
  error?: string
}

export interface BackupExportResult {
  saved: boolean
  filePath?: string
}

export interface BackupImportResult {
  imported: boolean
  includesSessions: boolean
  sourcePlatform?: string
  state?: AppStateSnapshot
}

export interface UpdateCheckResult {
  currentVersion: string
  latestVersion?: string
  updateAvailable: boolean
  releaseUrl?: string
  error?: string
}

export interface UpdateProgressInfo {
  percent: number
  transferred?: number
  total?: number
  bytesPerSecond?: number
}

export type UpdateStatus =
  | { state: 'idle'; currentVersion: string }
  | { state: 'checking'; currentVersion: string }
  | {
      state: 'available'
      currentVersion: string
      latestVersion: string
      releaseUrl: string
      canInAppInstall: boolean
    }
  | { state: 'up-to-date'; currentVersion: string }
  | {
      state: 'downloading'
      currentVersion: string
      latestVersion: string
      percent: number
      transferred?: number
      total?: number
      bytesPerSecond?: number
    }
  | {
      state: 'downloaded'
      currentVersion: string
      latestVersion: string
    }
  | {
      state: 'error'
      currentVersion: string
      message: string
      releaseUrl?: string
      canRetry?: boolean
    }

export type VaultStatus =
  | 'uninitialized'
  | 'awaiting_recovery_confirmation'
  | 'locked'
  | 'unlocked'

export interface VaultSettings {
  locale: Locale
  idleLockMinutes: number
  defaultNetworkRoute: NetworkRoute
  notificationPrivacyMode?: boolean
  autoCheckUpdates?: boolean
}

export interface UiPrefs {
  locale: Locale
}

export interface AccountProfile {
  id: string
  platform: PlatformId
  label: string
  partitionId: string
  telegramVariant?: TelegramClientVariant
  networkRoute?: NetworkRoute
  localeOverride?: string
  timezoneOverride?: string
  permissions?: Partial<Record<PermissionKind, PermissionDecision>>
  order: number
  suspended: boolean
  createdAt: number
  updatedAt: number
}

export interface ViewBounds {
  x: number
  y: number
  width: number
  height: number
  visible: boolean
}

export interface AppStateSnapshot {
  status: VaultStatus
  locale: Locale
  quickUnlockAvailable?: boolean
  quickUnlockEnabled?: boolean
  settings?: VaultSettings
  profiles?: AccountProfile[]
  activeProfileId?: string | null
  unreadCounts?: Record<string, number>
}

export interface SetupVaultResult {
  recoveryKey: string
  state: AppStateSnapshot
}

export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_RECOVERY_KEY'
  | 'VAULT_ALREADY_INITIALIZED'
  | 'VAULT_NOT_INITIALIZED'
  | 'VAULT_LOCKED'
  | 'VAULT_CORRUPTED'
  | 'BACKUP_INVALID'
  | 'KEYCHAIN_UNAVAILABLE'
  | 'PROFILE_NOT_FOUND'
  | 'INTERNAL_ERROR'

export interface AppError {
  code: AppErrorCode
  message: string
}

export type SocializeResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError }

export { SUPPORTED_PLATFORMS, getPlatformDescriptor, resolvePlatformUrl } from './platforms'
export type { PlatformDescriptor } from './platforms'

export interface CreateProfileInput {
  platform: PlatformId
  label: string
  telegramVariant?: TelegramClientVariant
  networkRoute?: NetworkRoute
  localeOverride?: string
  timezoneOverride?: string
}

export interface UpdateProfileInput {
  id: string
  label?: string
  telegramVariant?: TelegramClientVariant
  networkRoute?: NetworkRoute | null
  localeOverride?: string | null
  timezoneOverride?: string | null
}

export interface SocializeBridge {
  getState: () => Promise<SocializeResult<AppStateSnapshot>>
  setupVault: (masterPassword: string) => Promise<SocializeResult<SetupVaultResult>>
  confirmRecoveryKey: () => Promise<SocializeResult<AppStateSnapshot>>
  unlockVault: (masterPassword: string) => Promise<SocializeResult<AppStateSnapshot>>
  unlockWithQuickUnlock: () => Promise<SocializeResult<AppStateSnapshot>>
  enableQuickUnlock: () => Promise<SocializeResult<AppStateSnapshot>>
  disableQuickUnlock: () => Promise<SocializeResult<AppStateSnapshot>>
  lockVault: () => Promise<SocializeResult<AppStateSnapshot>>
  resetPasswordWithRecovery: (
    recoveryKey: string,
    newMasterPassword: string
  ) => Promise<SocializeResult<SetupVaultResult>>
  changeMasterPassword: (
    currentPassword: string,
    newMasterPassword: string
  ) => Promise<SocializeResult<AppStateSnapshot>>
  wipeVault: (confirmation: 'WIPE') => Promise<SocializeResult<AppStateSnapshot>>
  setLocale: (locale: Locale) => Promise<SocializeResult<AppStateSnapshot>>
  updateSettings: (settings: Partial<VaultSettings>) => Promise<SocializeResult<AppStateSnapshot>>
  testNetworkRoute: (route: NetworkRoute) => Promise<SocializeResult<NetworkTestResult>>
  createProfile: (input: CreateProfileInput) => Promise<SocializeResult<AppStateSnapshot>>
  updateProfile: (input: UpdateProfileInput) => Promise<SocializeResult<AppStateSnapshot>>
  reorderProfiles: (orderedIds: string[]) => Promise<SocializeResult<AppStateSnapshot>>
  selectProfile: (id: string | null) => Promise<SocializeResult<AppStateSnapshot>>
  setProfileSuspended: (id: string, suspended: boolean) => Promise<SocializeResult<AppStateSnapshot>>
  setProfilePermission: (
    id: string,
    permission: PermissionKind,
    decision: PermissionDecision | null
  ) => Promise<SocializeResult<AppStateSnapshot>>
  deleteProfile: (id: string) => Promise<SocializeResult<AppStateSnapshot>>
  setViewBounds: (bounds: ViewBounds) => Promise<SocializeResult<null>>
  exportBackup: (
    passphrase: string,
    includeSessions: boolean
  ) => Promise<SocializeResult<BackupExportResult>>
  importBackup: (passphrase: string) => Promise<SocializeResult<BackupImportResult>>
  checkForUpdates: () => Promise<SocializeResult<UpdateCheckResult>>
  getUpdateStatus: () => Promise<SocializeResult<UpdateStatus>>
  downloadUpdate: () => Promise<SocializeResult<UpdateStatus>>
  installUpdate: () => Promise<SocializeResult<null>>
  openUpdateRelease: () => Promise<SocializeResult<null>>
  listCapturedMedia: (profileId: string) => Promise<SocializeResult<CapturedMediaItem[]>>
  clearCapturedMedia: (profileId: string) => Promise<SocializeResult<null>>
  getCapturedMediaPreview: (
    profileId: string,
    mediaId: string
  ) => Promise<SocializeResult<CapturedMediaPreviewResult>>
  downloadCapturedMedia: (
    profileId: string,
    mediaId: string
  ) => Promise<SocializeResult<MediaDownloadResult>>
  copyProfileSelection: (profileId: string) => Promise<SocializeResult<null>>
  navigateProfile: (
    profileId: string,
    action: ProfileNavigationAction
  ) => Promise<SocializeResult<null>>
  onStateChanged: (listener: (snapshot: AppStateSnapshot) => void) => () => void
  onBadgesChanged: (listener: (counts: Record<string, number>) => void) => () => void
  onUpdateStatus: (listener: (status: UpdateStatus) => void) => () => void
  onMediaCountChanged: (listener: (counts: Record<string, number>) => void) => () => void
  onOpenMediaCapture: (listener: (profileId: string) => void) => () => void
}
