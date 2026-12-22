import {
  type AppStateSnapshot,
  type Locale,
  type SetupVaultResult,
  type SocializeResult,
  type UiPrefs,
  type VaultSettings
} from '@shared/types'
import { MIN_MASTER_PASSWORD_LENGTH } from '@shared/ipc'
import {
  AAD_MASTER_SLOT,
  AAD_PAYLOAD,
  AAD_RECOVERY_SLOT,
  DEFAULT_KDF_PARAMS,
  type KdfParams,
  type VaultEnvelope,
  decryptAesGcm,
  encryptAesGcm,
  generateDek,
  generateRecoveryKey,
  normalizeRecoveryKey,
  unwrapDekFromSlot,
  wrapDekInSlot,
  zeroBuffer
} from './crypto'

export interface VaultStorageAdapter {
  vaultExists: () => Promise<boolean>
  readVault: () => Promise<string | null>
  writeVault: (serialized: string) => Promise<void>
  deleteVault: () => Promise<void>
  readUiPrefs: () => Promise<UiPrefs | null>
  writeUiPrefs: (prefs: UiPrefs) => Promise<void>
}

export interface VaultPayload {
  version: 1
  settings: VaultSettings
  profiles: unknown[]
  sessionArchives: Record<string, string>
}

export interface VaultServiceOptions {
  storage: VaultStorageAdapter
  clock?: () => number
  kdfParams?: KdfParams
}

const DEFAULT_LOCALE: Locale = 'fa'
const DEFAULT_IDLE_LOCK_MINUTES = 15

function isValidVaultEnvelope(value: unknown): value is VaultEnvelope {
  if (!value || typeof value !== 'object') return false
  const env = value as Partial<VaultEnvelope>
  return (
    env.version === 1 &&
    typeof env.createdAt === 'number' &&
    typeof env.updatedAt === 'number' &&
    Boolean(env.slots?.master) &&
    Boolean(env.slots?.recovery) &&
    Boolean(env.payload?.iv) &&
    Boolean(env.payload?.tag) &&
    Boolean(env.payload?.ciphertext)
  )
}

function isValidVaultPayload(value: unknown): value is VaultPayload {
  if (!value || typeof value !== 'object') return false
  const payload = value as Partial<VaultPayload>
  return (
    payload.version === 1 &&
    Boolean(payload.settings) &&
    (payload.settings?.locale === 'fa' || payload.settings?.locale === 'en') &&
    typeof payload.settings?.idleLockMinutes === 'number' &&
    Array.isArray(payload.profiles) &&
    Boolean(payload.sessionArchives) &&
    typeof payload.sessionArchives === 'object'
  )
}

function ok<T>(data: T): SocializeResult<T> {
  return { ok: true, data }
}

function err<T>(code: Extract<SocializeResult<T>, { ok: false }>['error']['code'], message: string): SocializeResult<T> {
  return { ok: false, error: { code, message } }
}

/**
 * Primary main-process application seam for Vault initialization, unlock,
 * locking, and non-sensitive UI locale preferences.
 */
export class VaultService {
  private readonly storage: VaultStorageAdapter
  private readonly clock: () => number
  private readonly kdfParams: KdfParams

  private cachedLocale: Locale = DEFAULT_LOCALE
  private localeLoaded = false

  private dek: Buffer | null = null
  private envelope: VaultEnvelope | null = null
  private payload: VaultPayload | null = null
  private awaitingRecoveryConfirmation = false

  constructor(options: VaultServiceOptions) {
    this.storage = options.storage
    this.clock = options.clock ?? (() => Date.now())
    this.kdfParams = options.kdfParams ?? DEFAULT_KDF_PARAMS
  }

  private async ensureLocaleLoaded(): Promise<Locale> {
    if (this.localeLoaded) return this.cachedLocale
    const prefs = await this.storage.readUiPrefs()
    if (prefs && (prefs.locale === 'fa' || prefs.locale === 'en')) {
      this.cachedLocale = prefs.locale
    }
    this.localeLoaded = true
    return this.cachedLocale
  }

  private buildSnapshot(exists: boolean): AppStateSnapshot {
    if (!exists) {
      return { status: 'uninitialized', locale: this.cachedLocale }
    }
    if (this.awaitingRecoveryConfirmation && this.dek && this.payload) {
      return { status: 'awaiting_recovery_confirmation', locale: this.cachedLocale }
    }
    if (this.dek && this.payload) {
      return {
        status: 'unlocked',
        locale: this.payload.settings.locale,
        settings: { ...this.payload.settings }
      }
    }
    // Never leak Vault settings or profile metadata while locked.
    return { status: 'locked', locale: this.cachedLocale }
  }

  async getState(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    const exists = await this.storage.vaultExists()
    return ok(this.buildSnapshot(exists))
  }

  async setupVault(masterPassword: string): Promise<SocializeResult<SetupVaultResult>> {
    await this.ensureLocaleLoaded()

    if (await this.storage.vaultExists()) {
      return err('VAULT_ALREADY_INITIALIZED', 'Vault is already initialized')
    }
    if (masterPassword.length < MIN_MASTER_PASSWORD_LENGTH) {
      return err('VALIDATION_ERROR', `Master Password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters`)
    }

    const now = this.clock()
    const dek = generateDek()
    const recoveryKey = generateRecoveryKey()
    const normalizedRecovery = normalizeRecoveryKey(recoveryKey)

    const initialPayload: VaultPayload = {
      version: 1,
      settings: {
        locale: this.cachedLocale,
        idleLockMinutes: DEFAULT_IDLE_LOCK_MINUTES
      },
      profiles: [],
      sessionArchives: {}
    }

    try {
      const masterSlot = wrapDekInSlot(dek, masterPassword, AAD_MASTER_SLOT, this.kdfParams)
      const recoverySlot = wrapDekInSlot(dek, normalizedRecovery, AAD_RECOVERY_SLOT, this.kdfParams)
      const encryptedPayload = encryptAesGcm(
        Buffer.from(JSON.stringify(initialPayload), 'utf8'),
        dek,
        AAD_PAYLOAD
      )

      const envelope: VaultEnvelope = {
        version: 1,
        createdAt: now,
        updatedAt: now,
        slots: { master: masterSlot, recovery: recoverySlot },
        payload: encryptedPayload
      }

      await this.storage.writeVault(JSON.stringify(envelope))
      await this.storage.writeUiPrefs({ locale: this.cachedLocale })

      this.clearMemory()
      this.dek = dek
      this.envelope = envelope
      this.payload = initialPayload
      this.awaitingRecoveryConfirmation = true

      return ok({
        recoveryKey,
        state: this.buildSnapshot(true)
      })
    } catch {
      zeroBuffer(dek)
      return err('INTERNAL_ERROR', 'Failed to initialize Vault')
    }
  }

  async confirmRecoveryKey(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!(await this.storage.vaultExists())) {
      return err('VAULT_NOT_INITIALIZED', 'Vault is not initialized')
    }
    if (!this.awaitingRecoveryConfirmation || !this.dek || !this.payload) {
      return err('VAULT_LOCKED', 'No pending Recovery Key confirmation')
    }

    this.awaitingRecoveryConfirmation = false
    return ok(this.buildSnapshot(true))
  }

  async unlockVault(masterPassword: string): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()

    const raw = await this.storage.readVault()
    if (!raw) {
      return err('VAULT_NOT_INITIALIZED', 'Vault is not initialized')
    }

    let parsedEnvelope: unknown
    try {
      parsedEnvelope = JSON.parse(raw)
    } catch {
      return err('VAULT_CORRUPTED', 'Vault file could not be read')
    }

    if (!isValidVaultEnvelope(parsedEnvelope)) {
      return err('VAULT_CORRUPTED', 'Vault envelope format is invalid')
    }

    let candidateDek: Buffer | null = null
    try {
      candidateDek = unwrapDekFromSlot(parsedEnvelope.slots.master, masterPassword, AAD_MASTER_SLOT)
      const decryptedBytes = decryptAesGcm(parsedEnvelope.payload, candidateDek, AAD_PAYLOAD)
      const parsedPayload: unknown = JSON.parse(decryptedBytes.toString('utf8'))
      zeroBuffer(decryptedBytes)

      if (!isValidVaultPayload(parsedPayload)) {
        zeroBuffer(candidateDek)
        return err('VAULT_CORRUPTED', 'Vault payload format is invalid')
      }

      this.clearMemory()
      this.dek = candidateDek
      this.envelope = parsedEnvelope
      this.payload = parsedPayload
      this.cachedLocale = parsedPayload.settings.locale
      this.awaitingRecoveryConfirmation = false

      await this.storage.writeUiPrefs({ locale: this.cachedLocale })
      return ok(this.buildSnapshot(true))
    } catch {
      zeroBuffer(candidateDek)
      return err('INVALID_CREDENTIALS', 'Invalid Master Password')
    }
  }

  async lockVault(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    this.clearMemory()
    const exists = await this.storage.vaultExists()
    return ok(this.buildSnapshot(exists))
  }

  async setLocale(locale: Locale): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    this.cachedLocale = locale
    await this.storage.writeUiPrefs({ locale })

    if (this.dek && this.envelope && this.payload) {
      const updatedPayload: VaultPayload = {
        ...this.payload,
        settings: {
          ...this.payload.settings,
          locale
        }
      }
      const updatedEnvelope: VaultEnvelope = {
        ...this.envelope,
        updatedAt: this.clock(),
        payload: encryptAesGcm(
          Buffer.from(JSON.stringify(updatedPayload), 'utf8'),
          this.dek,
          AAD_PAYLOAD
        )
      }
      await this.storage.writeVault(JSON.stringify(updatedEnvelope))
      this.payload = updatedPayload
      this.envelope = updatedEnvelope
    }

    const exists = await this.storage.vaultExists()
    return ok(this.buildSnapshot(exists))
  }

  isUnlocked(): boolean {
    return this.dek !== null && this.payload !== null && !this.awaitingRecoveryConfirmation
  }

  private clearMemory(): void {
    zeroBuffer(this.dek)
    this.dek = null
    this.envelope = null
    this.payload = null
    this.awaitingRecoveryConfirmation = false
  }
}
