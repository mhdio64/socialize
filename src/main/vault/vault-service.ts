import { randomUUID } from 'node:crypto'
import {
  type AccountProfile,
  type AppStateSnapshot,
  type BackupExportResult,
  type BackupImportResult,
  type CapturedMediaItem,
  type CapturedMediaPreviewResult,
  type CreateProfileInput,
  type Locale,
  type MediaDownloadResult,
  type NetworkRoute,
  type NetworkTestResult,
  type PermissionDecision,
  type PermissionKind,
  type ProfileNavigationAction,
  type SetupVaultResult,
  type SocializeResult,
  type UiPrefs,
  type UpdateCheckResult,
  type UpdateProfileInput,
  type UpdateStatus,
  type VaultSettings,
  type ViewBounds,
  resolvePlatformUrl
} from '@shared/types'
import { MIN_MASTER_PASSWORD_LENGTH } from '@shared/ipc'
import type { ProfileRuntimePolicy, ProfileViewHostAdapter } from '../browser/profile-view-host'
import {
  DEFAULT_NETWORK_ROUTE,
  probeNetworkRoute,
  resolveEffectiveNetworkRoute
} from '../network/network-route'
import {
  AAD_MASTER_SLOT,
  AAD_PAYLOAD,
  AAD_RECOVERY_SLOT,
  DEFAULT_KDF_PARAMS,
  type EncryptedBlob,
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
import type { OsKeychainAdapter } from '../security/os-keychain'
import type { AppUpdaterCoordinator } from '../updates/app-updater'
import { createEncryptedBackup, parseAndDecryptBackup } from './backup'
import type { SessionArchiveAdapter } from './temp-session-store'

export interface BackupIoAdapter {
  saveBackup: (serialized: string) => Promise<{ saved: boolean; filePath?: string }>
  openBackup: () => Promise<string | null>
}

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
  profiles: AccountProfile[]
  sessionArchives: Record<string, EncryptedBlob>
}

export interface VaultServiceOptions {
  storage: VaultStorageAdapter
  viewHost?: ProfileViewHostAdapter
  sessionStore?: SessionArchiveAdapter
  keychain?: OsKeychainAdapter
  backupIo?: BackupIoAdapter
  updateChecker?: () => Promise<UpdateCheckResult>
  updater?: AppUpdaterCoordinator
  networkProbe?: (route: NetworkRoute) => Promise<NetworkTestResult>
  clock?: () => number
  kdfParams?: KdfParams
  idGenerator?: () => string
  onStateChanged?: (snapshot: AppStateSnapshot) => void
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

function normalizeVaultPayload(raw: VaultPayload): VaultPayload {
  return {
    ...raw,
    settings: {
      ...raw.settings,
      defaultNetworkRoute: raw.settings.defaultNetworkRoute ?? DEFAULT_NETWORK_ROUTE
    }
  }
}

function sortProfiles(profiles: AccountProfile[]): AccountProfile[] {
  return [...profiles].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
}

function ok<T>(data: T): SocializeResult<T> {
  return { ok: true, data }
}

function err<T>(
  code: Extract<SocializeResult<T>, { ok: false }>['error']['code'],
  message: string
): SocializeResult<T> {
  return { ok: false, error: { code, message } }
}

/**
 * Primary main-process application seam for Vault lifecycle, credentials,
 * Strict Lock, Encrypted Session Archives, Account Profile CRUD, and view coordination.
 */
export class VaultService {
  private readonly storage: VaultStorageAdapter
  private readonly viewHost: ProfileViewHostAdapter | null
  private readonly sessionStore: SessionArchiveAdapter | null
  private readonly keychain: OsKeychainAdapter | null
  private readonly backupIo: BackupIoAdapter | null
  private readonly updateChecker: (() => Promise<UpdateCheckResult>) | null
  private readonly updater: AppUpdaterCoordinator | null
  private readonly networkProbe: (route: NetworkRoute) => Promise<NetworkTestResult>
  private readonly clock: () => number
  private readonly kdfParams: KdfParams
  private readonly idGenerator: () => string
  private readonly onStateChanged?: (snapshot: AppStateSnapshot) => void

  private cachedLocale: Locale = DEFAULT_LOCALE
  private localeLoaded = false
  private quickUnlockAvailable = false
  private quickUnlockEnabled = false

  private dek: Buffer | null = null
  private envelope: VaultEnvelope | null = null
  private payload: VaultPayload | null = null
  private activeProfileId: string | null = null
  private awaitingRecoveryConfirmation = false
  private persistQueue: Promise<void> = Promise.resolve()
  private checkpointInFlight: Promise<boolean> | null = null
  private lockInFlight: Promise<SocializeResult<AppStateSnapshot>> | null = null

  constructor(options: VaultServiceOptions) {
    this.storage = options.storage
    this.viewHost = options.viewHost ?? null
    this.sessionStore = options.sessionStore ?? null
    this.keychain = options.keychain ?? null
    this.backupIo = options.backupIo ?? null
    this.updateChecker = options.updateChecker ?? null
    this.updater = options.updater ?? null
    this.networkProbe = options.networkProbe ?? probeNetworkRoute
    this.clock = options.clock ?? (() => Date.now())
    this.kdfParams = options.kdfParams ?? DEFAULT_KDF_PARAMS
    this.idGenerator = options.idGenerator ?? (() => randomUUID())
    this.onStateChanged = options.onStateChanged
  }

  private async refreshQuickUnlockFlags(): Promise<void> {
    if (!this.keychain) {
      this.quickUnlockAvailable = false
      this.quickUnlockEnabled = false
      return
    }
    this.quickUnlockAvailable = await this.keychain.isAvailable()
    this.quickUnlockEnabled =
      this.quickUnlockAvailable && (await this.keychain.hasStoredToken())
  }

  /** Cleans orphaned temporary session directories left after a crash or power loss. */
  async initialize(): Promise<void> {
    await this.ensureLocaleLoaded()
    await this.refreshQuickUnlockFlags()
    await this.sessionStore?.sweepOrphanedDirs()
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
      return {
        status: 'uninitialized',
        locale: this.cachedLocale,
        ...(this.keychain
          ? {
              quickUnlockAvailable: this.quickUnlockAvailable,
              quickUnlockEnabled: this.quickUnlockEnabled
            }
          : {})
      }
    }
    if (this.awaitingRecoveryConfirmation && this.dek && this.payload) {
      return {
        status: 'awaiting_recovery_confirmation',
        locale: this.cachedLocale,
        ...(this.keychain
          ? {
              quickUnlockAvailable: this.quickUnlockAvailable,
              quickUnlockEnabled: this.quickUnlockEnabled
            }
          : {})
      }
    }
    if (this.dek && this.payload) {
      return {
        status: 'unlocked',
        locale: this.payload.settings.locale,
        ...(this.keychain
          ? {
              quickUnlockAvailable: this.quickUnlockAvailable,
              quickUnlockEnabled: this.quickUnlockEnabled
            }
          : {}),
        settings: { ...this.payload.settings },
        profiles: sortProfiles(this.payload.profiles).map((p) => ({ ...p })),
        activeProfileId: this.activeProfileId
      }
    }
    // Never leak Vault settings or Account Profile metadata while locked.
    return {
      status: 'locked',
      locale: this.cachedLocale,
      ...(this.keychain
        ? {
            quickUnlockAvailable: this.quickUnlockAvailable,
            quickUnlockEnabled: this.quickUnlockEnabled
          }
        : {})
    }
  }

  private emitState(snapshot: AppStateSnapshot): void {
    this.onStateChanged?.(snapshot)
  }

  private async loadValidatedEnvelope(): Promise<SocializeResult<VaultEnvelope>> {
    const raw = await this.storage.readVault()
    if (!raw) {
      return err('VAULT_NOT_INITIALIZED', 'Vault is not initialized')
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return err('VAULT_CORRUPTED', 'Vault file could not be read')
    }

    if (!isValidVaultEnvelope(parsed)) {
      return err('VAULT_CORRUPTED', 'Vault envelope format is invalid')
    }

    return ok(parsed)
  }

  private persistPayload(updatedPayload: VaultPayload, updatedEnvelope?: VaultEnvelope): Promise<void> {
    const run = async () => {
      if (!this.dek || !this.envelope) {
        throw new Error('Cannot persist payload while Vault is locked')
      }
      const base = updatedEnvelope ?? this.envelope
      const nextEnvelope: VaultEnvelope = {
        ...base,
        updatedAt: this.clock(),
        payload: encryptAesGcm(
          Buffer.from(JSON.stringify(updatedPayload), 'utf8'),
          this.dek,
          AAD_PAYLOAD
        )
      }
      await this.storage.writeVault(JSON.stringify(nextEnvelope))
      this.payload = updatedPayload
      this.envelope = nextEnvelope
    }

    const next = this.persistQueue.then(run, run)
    this.persistQueue = next.catch(() => undefined)
    return next
  }

  private requireUnlocked(): boolean {
    return (
      this.dek !== null &&
      this.envelope !== null &&
      this.payload !== null &&
      !this.awaitingRecoveryConfirmation
    )
  }

  getIdleTimeoutMinutes(): number {
    if (!this.requireUnlocked() || !this.payload) return 0
    return this.payload.settings.idleLockMinutes
  }

  getNotificationPrivacyMode(): boolean {
    if (!this.requireUnlocked() || !this.payload) return true
    return Boolean(this.payload.settings.notificationPrivacyMode)
  }

  getLocale(): Locale {
    if (this.requireUnlocked() && this.payload) return this.payload.settings.locale
    return this.cachedLocale
  }

  getAutoCheckUpdates(): boolean {
    if (!this.payload) return true
    return this.payload.settings.autoCheckUpdates !== false
  }

  getDefaultNetworkRoute(): NetworkRoute {
    return this.payload?.settings.defaultNetworkRoute ?? DEFAULT_NETWORK_ROUTE
  }

  async getState(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    await this.refreshQuickUnlockFlags()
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
        idleLockMinutes: DEFAULT_IDLE_LOCK_MINUTES,
        defaultNetworkRoute: DEFAULT_NETWORK_ROUTE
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

      const state = this.buildSnapshot(true)
      return ok({ recoveryKey, state })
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

    const envResult = await this.loadValidatedEnvelope()
    if (!envResult.ok) return envResult

    let candidateDek: Buffer | null = null
    try {
      candidateDek = unwrapDekFromSlot(envResult.data.slots.master, masterPassword, AAD_MASTER_SLOT)
      const decryptedBytes = decryptAesGcm(envResult.data.payload, candidateDek, AAD_PAYLOAD)
      const parsedPayload: unknown = JSON.parse(decryptedBytes.toString('utf8'))
      zeroBuffer(decryptedBytes)

      if (!isValidVaultPayload(parsedPayload)) {
        zeroBuffer(candidateDek)
        return err('VAULT_CORRUPTED', 'Vault payload format is invalid')
      }

      this.clearMemory()
      this.dek = candidateDek
      this.envelope = envResult.data
      this.payload = normalizeVaultPayload(parsedPayload)
      this.cachedLocale = this.payload.settings.locale
      this.awaitingRecoveryConfirmation = false

      await this.storage.writeUiPrefs({ locale: this.cachedLocale })
      return ok(this.buildSnapshot(true))
    } catch {
      zeroBuffer(candidateDek)
      return err('INVALID_CREDENTIALS', 'Invalid Master Password')
    }
  }

  async enableQuickUnlock(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.dek) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    if (!this.keychain || !(await this.keychain.isAvailable())) {
      await this.refreshQuickUnlockFlags()
      return err('KEYCHAIN_UNAVAILABLE', 'OS Keychain quick-unlock is unavailable')
    }
    const saved = await this.keychain.saveToken(this.dek, 'Enable Socialize quick-unlock')
    await this.refreshQuickUnlockFlags()
    if (!saved) {
      return err('KEYCHAIN_UNAVAILABLE', 'Could not store quick-unlock token')
    }
    return ok(this.buildSnapshot(true))
  }

  async disableQuickUnlock(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    await this.keychain?.clearToken()
    await this.refreshQuickUnlockFlags()
    const exists = await this.storage.vaultExists()
    return ok(this.buildSnapshot(exists))
  }

  async unlockWithQuickUnlock(): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.keychain || !(await this.keychain.isAvailable())) {
      await this.refreshQuickUnlockFlags()
      return err('KEYCHAIN_UNAVAILABLE', 'OS Keychain quick-unlock is unavailable')
    }

    const envResult = await this.loadValidatedEnvelope()
    if (!envResult.ok) return envResult

    let candidateDek: Buffer | null = null
    try {
      candidateDek = await this.keychain.loadToken('Unlock your Socialize Vault')
      if (!candidateDek) {
        await this.refreshQuickUnlockFlags()
        return err('INVALID_CREDENTIALS', 'Quick-unlock failed; enter your Master Password')
      }

      const decryptedBytes = decryptAesGcm(envResult.data.payload, candidateDek, AAD_PAYLOAD)
      const parsedPayload: unknown = JSON.parse(decryptedBytes.toString('utf8'))
      zeroBuffer(decryptedBytes)

      if (!isValidVaultPayload(parsedPayload)) {
        zeroBuffer(candidateDek)
        return err('VAULT_CORRUPTED', 'Vault payload format is invalid')
      }

      this.clearMemory()
      this.dek = candidateDek
      this.envelope = envResult.data
      this.payload = normalizeVaultPayload(parsedPayload)
      this.cachedLocale = this.payload.settings.locale
      this.awaitingRecoveryConfirmation = false

      await this.storage.writeUiPrefs({ locale: this.cachedLocale })
      return ok(this.buildSnapshot(true))
    } catch {
      zeroBuffer(candidateDek)
      await this.keychain.clearToken()
      await this.refreshQuickUnlockFlags()
      return err('INVALID_CREDENTIALS', 'Quick-unlock token invalidated; enter your Master Password')
    }
  }

  async resetPasswordWithRecovery(
    recoveryKey: string,
    newMasterPassword: string
  ): Promise<SocializeResult<SetupVaultResult>> {
    await this.ensureLocaleLoaded()

    if (newMasterPassword.length < MIN_MASTER_PASSWORD_LENGTH) {
      return err('VALIDATION_ERROR', `Master Password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters`)
    }

    const envResult = await this.loadValidatedEnvelope()
    if (!envResult.ok) return envResult

    const normalized = normalizeRecoveryKey(recoveryKey)
    let candidateDek: Buffer | null = null
    try {
      candidateDek = unwrapDekFromSlot(envResult.data.slots.recovery, normalized, AAD_RECOVERY_SLOT)
      const decryptedBytes = decryptAesGcm(envResult.data.payload, candidateDek, AAD_PAYLOAD)
      const parsedPayload: unknown = JSON.parse(decryptedBytes.toString('utf8'))
      zeroBuffer(decryptedBytes)

      if (!isValidVaultPayload(parsedPayload)) {
        zeroBuffer(candidateDek)
        return err('VAULT_CORRUPTED', 'Vault payload format is invalid')
      }

      const nextRecoveryKey = generateRecoveryKey()
      const nextNormalizedRecovery = normalizeRecoveryKey(nextRecoveryKey)
      const nextMasterSlot = wrapDekInSlot(candidateDek, newMasterPassword, AAD_MASTER_SLOT, this.kdfParams)
      const nextRecoverySlot = wrapDekInSlot(
        candidateDek,
        nextNormalizedRecovery,
        AAD_RECOVERY_SLOT,
        this.kdfParams
      )

      const updatedEnvelope: VaultEnvelope = {
        ...envResult.data,
        updatedAt: this.clock(),
        slots: {
          master: nextMasterSlot,
          recovery: nextRecoverySlot
        }
      }

      await this.storage.writeVault(JSON.stringify(updatedEnvelope))
      await this.keychain?.clearToken()
      await this.refreshQuickUnlockFlags()

      this.clearMemory()
      this.dek = candidateDek
      this.envelope = updatedEnvelope
      this.payload = normalizeVaultPayload(parsedPayload)
      this.cachedLocale = this.payload.settings.locale
      this.awaitingRecoveryConfirmation = true

      await this.storage.writeUiPrefs({ locale: this.cachedLocale })
      return ok({
        recoveryKey: nextRecoveryKey,
        state: this.buildSnapshot(true)
      })
    } catch {
      zeroBuffer(candidateDek)
      return err('INVALID_RECOVERY_KEY', 'Invalid Recovery Key')
    }
  }

  async changeMasterPassword(
    currentPassword: string,
    newMasterPassword: string
  ): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()

    if (!this.requireUnlocked() || !this.dek || !this.envelope || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked to change Master Password')
    }
    if (newMasterPassword.length < MIN_MASTER_PASSWORD_LENGTH) {
      return err('VALIDATION_ERROR', `Master Password must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters`)
    }

    let verifiedDek: Buffer | null = null
    try {
      verifiedDek = unwrapDekFromSlot(this.envelope.slots.master, currentPassword, AAD_MASTER_SLOT)
    } catch {
      return err('INVALID_CREDENTIALS', 'Current Master Password is incorrect')
    }

    try {
      const nextMasterSlot = wrapDekInSlot(verifiedDek, newMasterPassword, AAD_MASTER_SLOT, this.kdfParams)
      const updatedEnvelope: VaultEnvelope = {
        ...this.envelope,
        updatedAt: this.clock(),
        slots: {
          master: nextMasterSlot,
          recovery: this.envelope.slots.recovery
        }
      }

      await this.storage.writeVault(JSON.stringify(updatedEnvelope))
      this.envelope = updatedEnvelope
      await this.keychain?.clearToken()
      await this.refreshQuickUnlockFlags()
      return ok(this.buildSnapshot(true))
    } finally {
      zeroBuffer(verifiedDek)
    }
  }

  async wipeVault(confirmation: 'WIPE'): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (confirmation !== 'WIPE') {
      return err('VALIDATION_ERROR', 'Explicit wipe confirmation is required')
    }

    const profilesToWipe = this.payload ? [...this.payload.profiles] : []
    await this.viewHost?.destroyAll()
    for (const profile of profilesToWipe) {
      await this.viewHost?.destroyProfile(profile.id, profile.partitionId, true)
    }

    await this.sessionStore?.wipeRunDir()
    await this.keychain?.clearToken()
    await this.refreshQuickUnlockFlags()
    await this.storage.deleteVault()
    this.clearMemory()
    const snapshot = this.buildSnapshot(false)
    this.emitState(snapshot)
    return ok(snapshot)
  }

  /**
   * Non-destructively flushes and encrypts active unlocked Account Profile
   * sessions into the Vault so crashes, SIGTERM, or forced updates do not lose logins.
   */
  async checkpointSessions(): Promise<boolean> {
    if (this.lockInFlight) return false
    if (!this.requireUnlocked() || !this.dek || !this.payload || !this.sessionStore?.snapshotProfileDir) {
      return false
    }
    if (this.checkpointInFlight) {
      return this.checkpointInFlight
    }

    const run = async (): Promise<boolean> => {
      if (this.lockInFlight || !this.dek || !this.payload || !this.sessionStore?.snapshotProfileDir) {
        return false
      }
      const activeDek = this.dek
      const preparedIds = this.payload.profiles
        .map((profile) => profile.id)
        .filter((profileId) => Boolean(this.sessionStore?.getProfileDirIfPrepared(profileId)))
      if (preparedIds.length === 0) return false

      await this.viewHost?.flushAllSessions?.()
      if (this.lockInFlight || this.dek !== activeDek || !this.payload) {
        return false
      }

      const snapshots: Record<string, EncryptedBlob> = {}
      let changed = false
      for (const profileId of preparedIds) {
        if (this.lockInFlight || this.dek !== activeDek) return false
        try {
          const archived = await this.sessionStore.snapshotProfileDir(profileId, activeDek)
          if (archived) {
            snapshots[profileId] = archived
            changed = true
          }
        } catch {
          // Continue checkpointing remaining profiles on transient read errors.
        }
      }

      if (!changed || this.lockInFlight || this.dek !== activeDek || !this.payload) {
        return false
      }

      const latestPayload = this.payload
      await this.persistPayload({
        ...latestPayload,
        sessionArchives: {
          ...latestPayload.sessionArchives,
          ...snapshots
        }
      })
      return true
    }

    this.checkpointInFlight = run().finally(() => {
      this.checkpointInFlight = null
    })
    return this.checkpointInFlight
  }

  /**
   * Strict Lock (ADR-0003 & ADR-0004): unmounts all live views, archives and
   * encrypts persistent session state into the Vault, deletes temp session dirs,
   * and zeroes/drops the decryption key from RAM.
   */
  async lockVault(): Promise<SocializeResult<AppStateSnapshot>> {
    if (this.lockInFlight) {
      return this.lockInFlight
    }

    const run = async (): Promise<SocializeResult<AppStateSnapshot>> => {
      await this.ensureLocaleLoaded()
      if (this.checkpointInFlight) {
        await this.checkpointInFlight.catch(() => false)
      }
      await this.viewHost?.destroyAll()

      if (this.dek && this.envelope && this.payload && this.sessionStore) {
        const nextArchives: Record<string, EncryptedBlob> = { ...this.payload.sessionArchives }
        let changed = false

        for (const profile of this.payload.profiles) {
          if (!this.sessionStore.getProfileDirIfPrepared(profile.id)) continue
          try {
            const archived = await this.sessionStore.archiveAndWipeProfileDir(profile.id, this.dek)
            if (archived) {
              nextArchives[profile.id] = archived
              changed = true
            }
          } catch (error) {
            console.error(`Failed to archive session for profile ${profile.id}:`, error)
          }
        }

        if (changed) {
          await this.persistPayload({
            ...this.payload,
            sessionArchives: nextArchives
          })
        }

        await this.sessionStore.wipeRunDir()
      } else if (this.sessionStore) {
        await this.sessionStore.wipeRunDir()
      }

      this.clearMemory()
      const exists = await this.storage.vaultExists()
      const snapshot = this.buildSnapshot(exists)
      this.emitState(snapshot)
      return ok(snapshot)
    }

    this.lockInFlight = run().finally(() => {
      this.lockInFlight = null
    })
    return this.lockInFlight
  }

  async setLocale(locale: Locale): Promise<SocializeResult<AppStateSnapshot>> {
    return this.updateSettings({ locale })
  }

  private buildRuntimePolicy(profile: AccountProfile): ProfileRuntimePolicy {
    const globalRoute = this.payload?.settings.defaultNetworkRoute ?? DEFAULT_NETWORK_ROUTE
    return {
      route: resolveEffectiveNetworkRoute(globalRoute, profile.networkRoute),
      localeOverride: profile.localeOverride,
      timezoneOverride: profile.timezoneOverride
    }
  }

  async updateSettings(patch: Partial<VaultSettings>): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()

    if (patch.locale) {
      this.cachedLocale = patch.locale
      await this.storage.writeUiPrefs({ locale: patch.locale })
    }

    if (this.dek && this.envelope && this.payload) {
      const updatedPayload: VaultPayload = {
        ...this.payload,
        settings: {
          ...this.payload.settings,
          ...(patch.locale !== undefined ? { locale: patch.locale } : {}),
          ...(patch.idleLockMinutes !== undefined ? { idleLockMinutes: patch.idleLockMinutes } : {}),
          ...(patch.defaultNetworkRoute !== undefined
            ? { defaultNetworkRoute: patch.defaultNetworkRoute }
            : {}),
          ...(patch.notificationPrivacyMode !== undefined
            ? { notificationPrivacyMode: patch.notificationPrivacyMode }
            : {}),
          ...(patch.autoCheckUpdates !== undefined
            ? { autoCheckUpdates: patch.autoCheckUpdates }
            : {})
        }
      }
      await this.persistPayload(updatedPayload)

      if (patch.defaultNetworkRoute !== undefined) {
        for (const profile of updatedPayload.profiles) {
          if (!profile.networkRoute && !profile.suspended) {
            await this.viewHost?.updateProfileRuntime?.(
              profile.id,
              this.buildRuntimePolicy(profile)
            )
          }
        }
      }
    }

    const exists = await this.storage.vaultExists()
    return ok(this.buildSnapshot(exists))
  }

  async testNetworkRoute(route: NetworkRoute): Promise<SocializeResult<NetworkTestResult>> {
    const result = await this.networkProbe(route)
    return ok(result)
  }

  async exportBackup(
    passphrase: string,
    includeSessions: boolean
  ): Promise<SocializeResult<BackupExportResult>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.dek || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked to export a backup')
    }
    if (!this.backupIo) {
      return err('INTERNAL_ERROR', 'Backup export is not configured')
    }
    if (passphrase.length < MIN_MASTER_PASSWORD_LENGTH) {
      return err('VALIDATION_ERROR', `Backup passphrase must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters`)
    }

    try {
      const serialized = createEncryptedBackup({
        settings: this.payload.settings,
        profiles: this.payload.profiles,
        sessionArchives: this.payload.sessionArchives,
        dek: this.dek,
        passphrase,
        includeSessions,
        now: this.clock(),
        kdfParams: this.kdfParams
      })
      const result = await this.backupIo.saveBackup(serialized)
      return ok(result)
    } catch {
      return err('INTERNAL_ERROR', 'Failed to export encrypted backup')
    }
  }

  async importBackup(passphrase: string): Promise<SocializeResult<BackupImportResult>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.dek || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked to import a backup')
    }
    if (!this.backupIo) {
      return err('INTERNAL_ERROR', 'Backup import is not configured')
    }

    const serialized = await this.backupIo.openBackup()
    if (serialized === null) {
      return ok({ imported: false, includesSessions: false })
    }

    const decoded = parseAndDecryptBackup({
      serialized,
      passphrase,
      targetDek: this.dek
    })
    if (!decoded.ok) {
      return decoded.reason === 'invalid_passphrase'
        ? err('INVALID_CREDENTIALS', 'Incorrect backup passphrase or corrupted file')
        : err('BACKUP_INVALID', 'Selected file is not a valid Socialize backup')
    }

    await this.viewHost?.destroyAll()
    await this.sessionStore?.wipeRunDir()

    const nextPayload: VaultPayload = {
      version: 1,
      settings: {
        ...this.payload.settings,
        ...decoded.data.settings,
        defaultNetworkRoute:
          decoded.data.settings.defaultNetworkRoute ?? this.payload.settings.defaultNetworkRoute
      },
      profiles: decoded.data.profiles.map((p, idx) => ({ ...p, order: p.order ?? idx })),
      sessionArchives: decoded.data.sessionArchives
    }

    this.cachedLocale = nextPayload.settings.locale
    await this.storage.writeUiPrefs({ locale: this.cachedLocale })
    await this.persistPayload(nextPayload)
    this.activeProfileId = null

    const state = this.buildSnapshot(true)
    this.emitState(state)
    return ok({
      imported: true,
      includesSessions: decoded.data.includesSessions,
      sourcePlatform: decoded.data.sourcePlatform,
      state
    })
  }

  async checkForUpdates(): Promise<SocializeResult<UpdateCheckResult>> {
    if (this.updater) {
      return ok(await this.updater.checkForUpdates())
    }
    if (!this.updateChecker) {
      return ok({
        currentVersion: '0.1.0',
        updateAvailable: false,
        error: 'Update checker is not configured'
      })
    }
    return ok(await this.updateChecker())
  }

  getUpdateStatus(): SocializeResult<UpdateStatus> {
    if (!this.updater) {
      return ok({ state: 'idle', currentVersion: '0.1.0' })
    }
    return ok(this.updater.getStatus())
  }

  async downloadUpdate(): Promise<SocializeResult<UpdateStatus>> {
    if (!this.updater) {
      return err('INTERNAL_ERROR', 'Updater is not configured')
    }
    return ok(await this.updater.downloadUpdate())
  }

  async installUpdate(): Promise<SocializeResult<null>> {
    if (!this.updater) {
      return err('INTERNAL_ERROR', 'Updater is not configured')
    }
    await this.updater.installUpdate()
    return ok(null)
  }

  async openUpdateRelease(): Promise<SocializeResult<null>> {
    if (!this.updater) {
      return err('INTERNAL_ERROR', 'Updater is not configured')
    }
    await this.updater.openReleasePage()
    return ok(null)
  }

  listCapturedMedia(profileId: string): SocializeResult<CapturedMediaItem[]> {
    if (!this.requireUnlocked()) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    return ok(this.viewHost?.listCapturedMedia?.(profileId) ?? [])
  }

  clearCapturedMedia(profileId: string): SocializeResult<null> {
    if (!this.requireUnlocked()) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    this.viewHost?.clearCapturedMedia?.(profileId)
    return ok(null)
  }

  async getCapturedMediaPreview(
    profileId: string,
    mediaId: string
  ): Promise<SocializeResult<CapturedMediaPreviewResult>> {
    if (!this.requireUnlocked()) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    if (!this.viewHost?.getCapturedMediaPreview) {
      return ok({ available: false, reason: 'unavailable' })
    }
    try {
      const result = await this.viewHost.getCapturedMediaPreview(profileId, mediaId)
      return ok(result)
    } catch {
      return ok({ available: false, reason: 'unavailable' })
    }
  }

  async downloadCapturedMedia(
    profileId: string,
    mediaId: string
  ): Promise<SocializeResult<MediaDownloadResult>> {
    if (!this.requireUnlocked()) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    if (!this.viewHost?.downloadCapturedMedia) {
      return err('INTERNAL_ERROR', 'Media download is not configured')
    }
    try {
      const result = await this.viewHost.downloadCapturedMedia(profileId, mediaId)
      return ok(result)
    } catch {
      return err('INTERNAL_ERROR', 'Failed to download media')
    }
  }

  copyProfileSelection(profileId: string): SocializeResult<null> {
    if (!this.requireUnlocked()) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    this.viewHost?.copyProfileSelection?.(profileId)
    return ok(null)
  }

  navigateProfile(
    profileId: string,
    action: ProfileNavigationAction
  ): SocializeResult<null> {
    if (!this.requireUnlocked()) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }
    this.viewHost?.navigateProfile?.(profileId, action)
    return ok(null)
  }

  private async prepareProfileSessionPath(profileId: string): Promise<string | undefined> {
    if (!this.sessionStore || !this.dek || !this.payload) return undefined
    const archive = this.payload.sessionArchives[profileId]
    return this.sessionStore.prepareProfileDir(profileId, archive, this.dek)
  }

  async createProfile(input: CreateProfileInput): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    const now = this.clock()
    const id = this.idGenerator()
    const maxOrder = this.payload.profiles.reduce((max, p) => Math.max(max, p.order), -1)

    const profile: AccountProfile = {
      id,
      platform: input.platform,
      label: input.label.trim(),
      partitionId: `persist:profile_${id}`,
      ...(input.platform === 'telegram' ? { telegramVariant: input.telegramVariant ?? 'webk' } : {}),
      ...(input.networkRoute ? { networkRoute: input.networkRoute } : {}),
      ...(input.localeOverride ? { localeOverride: input.localeOverride } : {}),
      ...(input.timezoneOverride ? { timezoneOverride: input.timezoneOverride } : {}),
      order: maxOrder + 1,
      suspended: false,
      createdAt: now,
      updatedAt: now
    }

    const updatedPayload: VaultPayload = {
      ...this.payload,
      profiles: [...this.payload.profiles, profile]
    }
    await this.persistPayload(updatedPayload)

    this.activeProfileId = profile.id
    const sessionPath = await this.prepareProfileSessionPath(profile.id)
    await this.viewHost?.showProfile(
      profile,
      resolvePlatformUrl(profile.platform, profile.telegramVariant),
      sessionPath,
      this.buildRuntimePolicy(profile)
    )
    return ok(this.buildSnapshot(true))
  }

  async updateProfile(input: UpdateProfileInput): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    const index = this.payload.profiles.findIndex((p) => p.id === input.id)
    if (index === -1) {
      return err('PROFILE_NOT_FOUND', 'Account Profile not found')
    }

    const current = this.payload.profiles[index]
    const nextTelegramVariant =
      current.platform === 'telegram'
        ? (input.telegramVariant ?? current.telegramVariant ?? 'webk')
        : undefined

    const updated: AccountProfile = {
      ...current,
      label: input.label !== undefined ? input.label.trim() : current.label,
      ...(current.platform === 'telegram' ? { telegramVariant: nextTelegramVariant } : {}),
      updatedAt: this.clock()
    }

    if (input.networkRoute === null) {
      delete updated.networkRoute
    } else if (input.networkRoute !== undefined) {
      updated.networkRoute = input.networkRoute
    }

    if (input.localeOverride === null) {
      delete updated.localeOverride
    } else if (input.localeOverride !== undefined) {
      updated.localeOverride = input.localeOverride
    }

    if (input.timezoneOverride === null) {
      delete updated.timezoneOverride
    } else if (input.timezoneOverride !== undefined) {
      updated.timezoneOverride = input.timezoneOverride
    }

    const nextProfiles = [...this.payload.profiles]
    nextProfiles[index] = updated
    await this.persistPayload({
      ...this.payload,
      profiles: nextProfiles
    })

    if (!updated.suspended) {
      await this.viewHost?.updateProfileRuntime?.(updated.id, this.buildRuntimePolicy(updated))
    }

    if (
      updated.platform === 'telegram' &&
      updated.telegramVariant !== current.telegramVariant &&
      !updated.suspended
    ) {
      this.viewHost?.reloadProfileUrl(
        updated,
        resolvePlatformUrl(updated.platform, updated.telegramVariant)
      )
    }

    return ok(this.buildSnapshot(true))
  }

  async reorderProfiles(orderedIds: string[]): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    const byId = new Map(this.payload.profiles.map((p) => [p.id, p]))
    const nextProfiles: AccountProfile[] = []
    const seen = new Set<string>()

    for (const id of orderedIds) {
      const profile = byId.get(id)
      if (!profile || seen.has(id)) continue
      seen.add(id)
      nextProfiles.push({ ...profile, order: nextProfiles.length })
    }

    for (const profile of sortProfiles(this.payload.profiles)) {
      if (seen.has(profile.id)) continue
      nextProfiles.push({ ...profile, order: nextProfiles.length })
    }

    await this.persistPayload({
      ...this.payload,
      profiles: nextProfiles
    })

    return ok(this.buildSnapshot(true))
  }

  async selectProfile(id: string | null): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    if (id === null) {
      this.activeProfileId = null
      this.viewHost?.hideAll()
      return ok(this.buildSnapshot(true))
    }

    const profile = this.payload.profiles.find((p) => p.id === id)
    if (!profile) {
      return err('PROFILE_NOT_FOUND', 'Account Profile not found')
    }

    if (profile.suspended) {
      this.activeProfileId = null
      this.viewHost?.hideAll()
      return ok(this.buildSnapshot(true))
    }

    this.activeProfileId = profile.id
    const sessionPath = await this.prepareProfileSessionPath(profile.id)
    await this.viewHost?.showProfile(
      profile,
      resolvePlatformUrl(profile.platform, profile.telegramVariant),
      sessionPath,
      this.buildRuntimePolicy(profile)
    )
    return ok(this.buildSnapshot(true))
  }

  async setProfileSuspended(id: string, suspended: boolean): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload || !this.dek) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    const index = this.payload.profiles.findIndex((p) => p.id === id)
    if (index === -1) {
      return err('PROFILE_NOT_FOUND', 'Account Profile not found')
    }

    const updated: AccountProfile = {
      ...this.payload.profiles[index],
      suspended,
      updatedAt: this.clock()
    }
    const nextProfiles = [...this.payload.profiles]
    nextProfiles[index] = updated
    const nextArchives = { ...this.payload.sessionArchives }

    if (suspended) {
      await this.viewHost?.suspendProfile(id)
      if (this.sessionStore?.getProfileDirIfPrepared(id)) {
        const archived = await this.sessionStore.archiveAndWipeProfileDir(id, this.dek)
        if (archived) nextArchives[id] = archived
      }
      if (this.activeProfileId === id) {
        this.activeProfileId = null
      }
    }

    await this.persistPayload({
      ...this.payload,
      profiles: nextProfiles,
      sessionArchives: nextArchives
    })

    return ok(this.buildSnapshot(true))
  }

  getProfilePermissions(profileId: string): Partial<Record<PermissionKind, PermissionDecision>> {
    const profile = this.payload?.profiles.find((p) => p.id === profileId)
    return profile?.permissions ? { ...profile.permissions } : {}
  }

  async setProfilePermission(
    id: string,
    permission: PermissionKind,
    decision: PermissionDecision | null
  ): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    const index = this.payload.profiles.findIndex((p) => p.id === id)
    if (index === -1) {
      return err('PROFILE_NOT_FOUND', 'Account Profile not found')
    }

    const current = this.payload.profiles[index]
    const nextPermissions = { ...(current.permissions ?? {}) }
    if (decision === null) {
      delete nextPermissions[permission]
    } else {
      nextPermissions[permission] = decision
    }

    const updated: AccountProfile = {
      ...current,
      permissions: nextPermissions,
      updatedAt: this.clock()
    }
    const nextProfiles = [...this.payload.profiles]
    nextProfiles[index] = updated
    await this.persistPayload({
      ...this.payload,
      profiles: nextProfiles
    })

    const snapshot = this.buildSnapshot(true)
    this.emitState(snapshot)
    return ok(snapshot)
  }

  async deleteProfile(id: string): Promise<SocializeResult<AppStateSnapshot>> {
    await this.ensureLocaleLoaded()
    if (!this.requireUnlocked() || !this.payload) {
      return err('VAULT_LOCKED', 'Vault must be unlocked')
    }

    const target = this.payload.profiles.find((p) => p.id === id)
    if (!target) {
      return err('PROFILE_NOT_FOUND', 'Account Profile not found')
    }

    await this.viewHost?.destroyProfile(target.id, target.partitionId, true)
    await this.sessionStore?.removeProfileDir(target.id)

    const remaining = this.payload.profiles
      .filter((p) => p.id !== id)
      .sort((a, b) => a.order - b.order)
      .map((p, idx) => ({ ...p, order: idx }))

    const nextArchives = { ...this.payload.sessionArchives }
    delete nextArchives[id]

    await this.persistPayload({
      ...this.payload,
      profiles: remaining,
      sessionArchives: nextArchives
    })

    if (this.activeProfileId === id) {
      this.activeProfileId = null
    }

    return ok(this.buildSnapshot(true))
  }

  setViewBounds(bounds: ViewBounds): SocializeResult<null> {
    if (!this.requireUnlocked()) {
      this.viewHost?.hideAll()
      return ok(null)
    }
    this.viewHost?.setBounds(bounds)
    return ok(null)
  }

  isUnlocked(): boolean {
    return this.requireUnlocked()
  }

  private clearMemory(): void {
    zeroBuffer(this.dek)
    this.dek = null
    this.envelope = null
    this.payload = null
    this.activeProfileId = null
    this.awaitingRecoveryConfirmation = false
  }
}
