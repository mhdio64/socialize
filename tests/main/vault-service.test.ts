import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { VaultService, type VaultStorageAdapter } from '../../src/main/vault/vault-service'
import { FileVaultStorage } from '../../src/main/storage/file-vault-storage'
import { dispatchIpcRequest } from '../../src/main/ipc/dispatch'
import { IPC_CHANNELS } from '../../src/shared/ipc'
import type { UiPrefs } from '../../src/shared/types'

const FAST_TEST_KDF = { m: 1024, t: 1, p: 1, dkLen: 32 }

function createMemoryStorage(): VaultStorageAdapter & { getRawVault: () => string | null; setRawVault: (v: string | null) => void } {
  let rawVault: string | null = null
  let uiPrefs: UiPrefs | null = null
  return {
    vaultExists: async () => rawVault !== null,
    readVault: async () => rawVault,
    writeVault: async (serialized) => {
      rawVault = serialized
    },
    deleteVault: async () => {
      rawVault = null
    },
    readUiPrefs: async () => uiPrefs,
    writeUiPrefs: async (prefs) => {
      uiPrefs = { ...prefs }
    },
    getRawVault: () => rawVault,
    setRawVault: (v) => {
      rawVault = v
    }
  }
}

describe('VaultService', () => {
  it('starts uninitialized with Persian default locale and no settings exposed', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    const state = await service.getState()
    expect(state).toEqual({
      ok: true,
      data: { status: 'uninitialized', locale: 'fa' }
    })
  })

  it('initializes encrypted Vault, requires Recovery Key confirmation, locks, and unlocks cleanly', async () => {
    const storage = createMemoryStorage()
    let now = 1_700_000_000_000
    const service = new VaultService({
      storage,
      clock: () => now,
      kdfParams: FAST_TEST_KDF
    })

    const setup = await service.setupVault('CorrectHorse!42')
    expect(setup.ok).toBe(true)
    if (!setup.ok) return

    expect(setup.data.recoveryKey).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/)
    expect(setup.data.state.status).toBe('awaiting_recovery_confirmation')
    expect(setup.data.state.settings).toBeUndefined()

    const rawVault = storage.getRawVault()
    expect(rawVault).not.toBeNull()
    expect(rawVault).not.toContain('CorrectHorse!42')
    expect(rawVault).not.toContain(setup.data.recoveryKey)
    expect(rawVault).not.toContain('idleLockMinutes')

    const confirmed = await service.confirmRecoveryKey()
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    expect(confirmed.data.status).toBe('unlocked')
    expect(confirmed.data.settings).toEqual({ locale: 'fa', idleLockMinutes: 15 })

    // Locking clears decrypted metadata from state responses.
    const locked = await service.lockVault()
    expect(locked).toEqual({
      ok: true,
      data: { status: 'locked', locale: 'fa' }
    })

    // Wrong password returns generic error without leaking settings/metadata.
    const wrong = await service.unlockVault('WrongPassword!99')
    expect(wrong).toEqual({
      ok: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid Master Password'
      }
    })
    expect((await service.getState())).toEqual({
      ok: true,
      data: { status: 'locked', locale: 'fa' }
    })

    // Correct password unlocks the Vault.
    now += 5_000
    const unlocked = await service.unlockVault('CorrectHorse!42')
    expect(unlocked.ok).toBe(true)
    if (!unlocked.ok) return
    expect(unlocked.data.status).toBe('unlocked')
    expect(unlocked.data.settings).toEqual({ locale: 'fa', idleLockMinutes: 15 })
  })

  it('rejects weak passwords and double initialization', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    const short = await service.setupVault('short')
    expect(short.ok).toBe(false)
    if (!short.ok) expect(short.error.code).toBe('VALIDATION_ERROR')

    const first = await service.setupVault('StrongPass!123')
    expect(first.ok).toBe(true)

    const second = await service.setupVault('AnotherPass!456')
    expect(second.ok).toBe(false)
    if (!second.ok) expect(second.error.code).toBe('VAULT_ALREADY_INITIALIZED')
  })

  it('fails closed if the encrypted Vault payload is tampered with', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    await service.setupVault('StrongPass!123')
    await service.confirmRecoveryKey()
    await service.lockVault()

    const parsed = JSON.parse(storage.getRawVault()!)
    const bytes = Buffer.from(parsed.payload.ciphertext, 'base64')
    bytes[0] = bytes[0] ^ 0xff
    parsed.payload.ciphertext = bytes.toString('base64')
    storage.setRawVault(JSON.stringify(parsed))

    const unlocked = await service.unlockVault('StrongPass!123')
    expect(unlocked.ok).toBe(false)
    if (!unlocked.ok) expect(unlocked.error.code).toBe('INVALID_CREDENTIALS')
  })

  it('persists locale changes both before and after unlocking across restarts', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    await service.setLocale('en')
    expect((await service.getState())).toEqual({
      ok: true,
      data: { status: 'uninitialized', locale: 'en' }
    })

    await service.setupVault('StrongPass!123')
    await service.confirmRecoveryKey()
    await service.setLocale('fa')
    await service.lockVault()

    const restarted = new VaultService({ storage, kdfParams: FAST_TEST_KDF })
    expect((await restarted.getState())).toEqual({
      ok: true,
      data: { status: 'locked', locale: 'fa' }
    })
    const unlocked = await restarted.unlockVault('StrongPass!123')
    expect(unlocked.ok).toBe(true)
    if (!unlocked.ok) return
    expect(unlocked.data.settings?.locale).toBe('fa')
  })
})

describe('IPC runtime validation', () => {
  it('rejects malformed payloads with VALIDATION_ERROR', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    const unexpectedPayload = await dispatchIpcRequest(service, IPC_CHANNELS.GET_STATE, { extra: true })
    expect(unexpectedPayload.ok).toBe(false)
    if (!unexpectedPayload.ok) expect(unexpectedPayload.error.code).toBe('VALIDATION_ERROR')

    const extraKeySetup = await dispatchIpcRequest(service, IPC_CHANNELS.SETUP_VAULT, {
      masterPassword: 'ValidPassword123',
      admin: true
    })
    expect(extraKeySetup.ok).toBe(false)
    if (!extraKeySetup.ok) expect(extraKeySetup.error.code).toBe('VALIDATION_ERROR')

    const badLocale = await dispatchIpcRequest(service, IPC_CHANNELS.SET_LOCALE, {
      locale: 'de'
    })
    expect(badLocale.ok).toBe(false)
    if (!badLocale.ok) expect(badLocale.error.code).toBe('VALIDATION_ERROR')

    const goodSetup = await dispatchIpcRequest(service, IPC_CHANNELS.SETUP_VAULT, {
      masterPassword: 'ValidPassword123'
    })
    expect(goodSetup.ok).toBe(true)
  })
})

describe('FileVaultStorage', () => {
  it('persists Vault and UI prefs atomically with restrictive permissions', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'socialize-vault-test-'))
    try {
      const storage = new FileVaultStorage(dir)
      expect(await storage.vaultExists()).toBe(false)
      expect(await storage.readVault()).toBeNull()

      await storage.writeVault('{"test":true}')
      await storage.writeUiPrefs({ locale: 'en' })

      expect(await storage.vaultExists()).toBe(true)
      expect(await storage.readVault()).toBe('{"test":true}')
      expect(await storage.readUiPrefs()).toEqual({ locale: 'en' })

      if (process.platform !== 'win32') {
        const mode = (await stat(join(dir, 'socialize.vault'))).mode & 0o777
        expect(mode).toBe(0o600)
      }

      await storage.deleteVault()
      expect(await storage.vaultExists()).toBe(false)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
