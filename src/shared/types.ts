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

export interface AppStateSnapshot {
  status: VaultStatus
  locale: Locale
  settings?: VaultSettings
}

export interface SetupVaultResult {
  recoveryKey: string
  state: AppStateSnapshot
}

export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'VAULT_ALREADY_INITIALIZED'
  | 'VAULT_NOT_INITIALIZED'
  | 'VAULT_LOCKED'
  | 'VAULT_CORRUPTED'
  | 'INTERNAL_ERROR'

export interface AppError {
  code: AppErrorCode
  message: string
}

export type SocializeResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError }

export interface PlatformDescriptor {
  id: PlatformId
  nameEn: string
  nameFa: string
  accent: string
}

export const SUPPORTED_PLATFORMS: readonly PlatformDescriptor[] = [
  { id: 'instagram', nameEn: 'Instagram', nameFa: 'اینستاگرام', accent: '#E1306C' },
  { id: 'facebook', nameEn: 'Facebook', nameFa: 'فیسبوک', accent: '#1877F2' },
  { id: 'whatsapp', nameEn: 'WhatsApp', nameFa: 'واتساپ', accent: '#25D366' },
  { id: 'x', nameEn: 'X', nameFa: 'ایکس (X)', accent: '#111827' },
  { id: 'telegram', nameEn: 'Telegram', nameFa: 'تلگرام', accent: '#26A5E4' },
  { id: 'bale', nameEn: 'Bale', nameFa: 'بله', accent: '#00B894' },
  { id: 'eitaa', nameEn: 'Eitaa', nameFa: 'ایتا', accent: '#EE6C27' },
  { id: 'reddit', nameEn: 'Reddit', nameFa: 'ردیت', accent: '#FF4500' }
] as const

export interface SocializeBridge {
  getState: () => Promise<SocializeResult<AppStateSnapshot>>
  setupVault: (masterPassword: string) => Promise<SocializeResult<SetupVaultResult>>
  confirmRecoveryKey: () => Promise<SocializeResult<AppStateSnapshot>>
  unlockVault: (masterPassword: string) => Promise<SocializeResult<AppStateSnapshot>>
  lockVault: () => Promise<SocializeResult<AppStateSnapshot>>
  setLocale: (locale: Locale) => Promise<SocializeResult<AppStateSnapshot>>
}
