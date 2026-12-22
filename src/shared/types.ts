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

export type VaultStatus =
  | 'uninitialized'
  | 'awaiting_recovery_confirmation'
  | 'locked'
  | 'unlocked'

export interface VaultSettings {
  locale: Locale
  idleLockMinutes: number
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
  settings?: VaultSettings
  profiles?: AccountProfile[]
  activeProfileId?: string | null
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
}

export interface UpdateProfileInput {
  id: string
  label?: string
  telegramVariant?: TelegramClientVariant
}

export interface SocializeBridge {
  getState: () => Promise<SocializeResult<AppStateSnapshot>>
  setupVault: (masterPassword: string) => Promise<SocializeResult<SetupVaultResult>>
  confirmRecoveryKey: () => Promise<SocializeResult<AppStateSnapshot>>
  unlockVault: (masterPassword: string) => Promise<SocializeResult<AppStateSnapshot>>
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
  createProfile: (input: CreateProfileInput) => Promise<SocializeResult<AppStateSnapshot>>
  updateProfile: (input: UpdateProfileInput) => Promise<SocializeResult<AppStateSnapshot>>
  reorderProfiles: (orderedIds: string[]) => Promise<SocializeResult<AppStateSnapshot>>
  selectProfile: (id: string | null) => Promise<SocializeResult<AppStateSnapshot>>
  setProfileSuspended: (id: string, suspended: boolean) => Promise<SocializeResult<AppStateSnapshot>>
  deleteProfile: (id: string) => Promise<SocializeResult<AppStateSnapshot>>
  setViewBounds: (bounds: ViewBounds) => Promise<SocializeResult<null>>
  onStateChanged: (listener: (snapshot: AppStateSnapshot) => void) => () => void
}
