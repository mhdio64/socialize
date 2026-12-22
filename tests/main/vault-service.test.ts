import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { VaultService, type VaultStorageAdapter } from '../../src/main/vault/vault-service'
import { FileVaultStorage } from '../../src/main/storage/file-vault-storage'
import { dispatchIpcRequest } from '../../src/main/ipc/dispatch'
import { sanitizeUserAgent } from '../../src/main/browser/user-agent'
import type { ProfileViewHostAdapter } from '../../src/main/browser/profile-view-host'
import { IPC_CHANNELS } from '../../src/shared/ipc'
import { SUPPORTED_PLATFORMS, type UiPrefs } from '../../src/shared/types'

const FAST_TEST_KDF = { m: 1024, t: 1, p: 1, dkLen: 32 }

function createMemoryStorage(): VaultStorageAdapter & {
  getRawVault: () => string | null
  setRawVault: (v: string | null) => void
} {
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

function createMockViewHost(): ProfileViewHostAdapter {
  return {
    showProfile: vi.fn(),
    reloadProfileUrl: vi.fn(),
    hideAll: vi.fn(),
    suspendProfile: vi.fn(),
    destroyProfile: vi.fn(async () => undefined),
    destroyAll: vi.fn(),
    setBounds: vi.fn()
  }
}

describe('VaultService', () => {
  it('starts uninitialized with Persian default locale and no metadata exposed', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    expect(await service.getState()).toEqual({
      ok: true,
      data: { status: 'uninitialized', locale: 'fa' }
    })
  })

  it('initializes encrypted Vault, requires Recovery Key confirmation, locks, and unlocks cleanly', async () => {
    const storage = createMemoryStorage()
    const viewHost = createMockViewHost()
    let now = 1_700_000_000_000
    const service = new VaultService({
      storage,
      viewHost,
      clock: () => now,
      kdfParams: FAST_TEST_KDF
    })

    const setup = await service.setupVault('CorrectHorse!42')
    expect(setup.ok).toBe(true)
    if (!setup.ok) return

    expect(setup.data.recoveryKey).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/)
    expect(setup.data.state.status).toBe('awaiting_recovery_confirmation')
    expect(setup.data.state.settings).toBeUndefined()
    expect(setup.data.state.profiles).toBeUndefined()

    const rawVault = storage.getRawVault()
    expect(rawVault).not.toBeNull()
    expect(rawVault).not.toContain('CorrectHorse!42')
    expect(rawVault).not.toContain(setup.data.recoveryKey)
    expect(rawVault).not.toContain('idleLockMinutes')

    const confirmed = await service.confirmRecoveryKey()
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    expect(confirmed.data.status).toBe('unlocked')
    expect(confirmed.data.settings).toEqual({
      locale: 'fa',
      idleLockMinutes: 15,
      defaultNetworkRoute: { mode: 'system' }
    })
    expect(confirmed.data.profiles).toEqual([])

    // Locking destroys live views and clears decrypted metadata from state responses.
    const locked = await service.lockVault()
    expect(viewHost.destroyAll).toHaveBeenCalledTimes(1)
    expect(locked).toEqual({
      ok: true,
      data: { status: 'locked', locale: 'fa' }
    })

    const wrong = await service.unlockVault('WrongPassword!99')
    expect(wrong).toEqual({
      ok: false,
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid Master Password' }
    })
    expect(await service.getState()).toEqual({
      ok: true,
      data: { status: 'locked', locale: 'fa' }
    })

    now += 5_000
    const unlocked = await service.unlockVault('CorrectHorse!42')
    expect(unlocked.ok).toBe(true)
    if (!unlocked.ok) return
    expect(unlocked.data.status).toBe('unlocked')
    expect(unlocked.data.settings).toEqual({
      locale: 'fa',
      idleLockMinutes: 15,
      defaultNetworkRoute: { mode: 'system' }
    })
  })

  it('rejects weak passwords and double initialization', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    const short = await service.setupVault('short')
    expect(short.ok).toBe(false)
    if (!short.ok) expect(short.error.code).toBe('VALIDATION_ERROR')

    expect((await service.setupVault('StrongPass!123')).ok).toBe(true)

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

  it('recovers Vault with Recovery Key, rotates both slots, and preserves profiles', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    const setup = await service.setupVault('OldPassword!123')
    expect(setup.ok).toBe(true)
    if (!setup.ok) return
    const oldRecoveryKey = setup.data.recoveryKey
    await service.confirmRecoveryKey()
    await service.createProfile({ platform: 'telegram', label: 'Personal TG' })
    await service.lockVault()

    // Invalid Recovery Key fails without leaking metadata.
    const bad = await service.resetPasswordWithRecovery('AAAA-BBBB-CCCC-DDDD', 'NewPassword!456')
    expect(bad).toEqual({
      ok: false,
      error: { code: 'INVALID_RECOVERY_KEY', message: 'Invalid Recovery Key' }
    })

    // Valid Recovery Key (case/whitespace insensitive) resets password and rotates Recovery Key.
    const rotated = await service.resetPasswordWithRecovery(
      `  ${oldRecoveryKey.toLowerCase()}  `,
      'NewPassword!456'
    )
    expect(rotated.ok).toBe(true)
    if (!rotated.ok) return
    expect(rotated.data.state.status).toBe('awaiting_recovery_confirmation')
    expect(rotated.data.recoveryKey).not.toBe(oldRecoveryKey)

    const confirmed = await service.confirmRecoveryKey()
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    expect(confirmed.data.profiles).toHaveLength(1)
    expect(confirmed.data.profiles?.[0].label).toBe('Personal TG')

    await service.lockVault()

    // Old password and old Recovery Key are both permanently invalid.
    expect((await service.unlockVault('OldPassword!123')).ok).toBe(false)
    expect((await service.resetPasswordWithRecovery(oldRecoveryKey, 'ThirdPass!789')).ok).toBe(false)

    // New password works and keeps profiles intact.
    const unlocked = await service.unlockVault('NewPassword!456')
    expect(unlocked.ok).toBe(true)
    if (!unlocked.ok) return
    expect(unlocked.data.profiles?.[0].label).toBe('Personal TG')
  })

  it('changes Master Password while unlocked after verifying current password', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    const setup = await service.setupVault('FirstPass!111')
    expect(setup.ok).toBe(true)
    if (!setup.ok) return
    const originalRecovery = setup.data.recoveryKey
    await service.confirmRecoveryKey()
    await service.createProfile({ platform: 'instagram', label: 'Work IG' })

    const badCurrent = await service.changeMasterPassword('WrongCurrent', 'SecondPass!222')
    expect(badCurrent.ok).toBe(false)
    if (!badCurrent.ok) expect(badCurrent.error.code).toBe('INVALID_CREDENTIALS')

    const changed = await service.changeMasterPassword('FirstPass!111', 'SecondPass!222')
    expect(changed.ok).toBe(true)
    await service.lockVault()

    expect((await service.unlockVault('FirstPass!111')).ok).toBe(false)
    const unlocked = await service.unlockVault('SecondPass!222')
    expect(unlocked.ok).toBe(true)
    if (!unlocked.ok) return
    expect(unlocked.data.profiles?.[0].label).toBe('Work IG')

    // Original Recovery Key remains valid after in-session password change.
    await service.lockVault()
    expect((await service.resetPasswordWithRecovery(originalRecovery, 'ThirdPass!333')).ok).toBe(true)
  })

  it('wipes Vault destructively only with explicit WIPE confirmation', async () => {
    const storage = createMemoryStorage()
    const viewHost = createMockViewHost()
    const service = new VaultService({ storage, viewHost, kdfParams: FAST_TEST_KDF })

    await service.setupVault('StrongPass!123')
    await service.confirmRecoveryKey()
    await service.createProfile({ platform: 'whatsapp', label: 'Main WA' })

    const wiped = await service.wipeVault('WIPE')
    expect(wiped).toEqual({
      ok: true,
      data: { status: 'uninitialized', locale: 'fa' }
    })
    expect(viewHost.destroyAll).toHaveBeenCalled()
    expect(viewHost.destroyProfile).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/^persist:profile_/), true)
    expect(storage.getRawVault()).toBeNull()
  })

  it('persists locale changes both before and after unlocking across restarts', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    await service.setLocale('en')
    expect(await service.getState()).toEqual({
      ok: true,
      data: { status: 'uninitialized', locale: 'en' }
    })

    await service.setupVault('StrongPass!123')
    await service.confirmRecoveryKey()
    await service.setLocale('fa')
    await service.lockVault()

    const restarted = new VaultService({ storage, kdfParams: FAST_TEST_KDF })
    expect(await restarted.getState()).toEqual({
      ok: true,
      data: { status: 'locked', locale: 'fa' }
    })
    const unlocked = await restarted.unlockVault('StrongPass!123')
    expect(unlocked.ok).toBe(true)
    if (!unlocked.ok) return
    expect(unlocked.data.settings?.locale).toBe('fa')
  })
})

describe('Account Profile CRUD & isolation', () => {
  it('supports all 8 Platforms, multiple isolated profiles, Telegram WebK/WebA switching, reorder, suspend, and delete', async () => {
    const storage = createMemoryStorage()
    const viewHost = createMockViewHost()
    let seq = 0
    const service = new VaultService({
      storage,
      viewHost,
      kdfParams: FAST_TEST_KDF,
      idGenerator: () => `id-${++seq}`
    })

    await service.setupVault('StrongPass!123')
    await service.confirmRecoveryKey()

    const partitionIds = new Set<string>()
    for (const platform of SUPPORTED_PLATFORMS) {
      const created = await service.createProfile({
        platform: platform.id,
        label: `${platform.nameEn} Main`
      })
      expect(created.ok).toBe(true)
      if (!created.ok) return
      const latest = created.data.profiles?.find((p) => p.platform === platform.id)
      expect(latest).toBeDefined()
      expect(partitionIds.has(latest!.partitionId)).toBe(false)
      partitionIds.add(latest!.partitionId)
    }

    // Second Instagram profile gets a distinct isolated partition ID.
    const secondIg = await service.createProfile({
      platform: 'instagram',
      label: 'Instagram Work'
    })
    expect(secondIg.ok).toBe(true)
    if (!secondIg.ok) return
    const igProfiles = secondIg.data.profiles!.filter((p) => p.platform === 'instagram')
    expect(igProfiles).toHaveLength(2)
    expect(igProfiles[0].partitionId).not.toBe(igProfiles[1].partitionId)

    // Telegram defaults to WebK and reloads cleanly when switched to WebA.
    const telegramProfile = secondIg.data.profiles!.find((p) => p.platform === 'telegram')!
    expect(telegramProfile.telegramVariant).toBe('webk')
    const switchedTg = await service.updateProfile({
      id: telegramProfile.id,
      label: 'Telegram A',
      telegramVariant: 'weba'
    })
    expect(switchedTg.ok).toBe(true)
    expect(viewHost.reloadProfileUrl).toHaveBeenCalledWith(
      expect.objectContaining({ id: telegramProfile.id, telegramVariant: 'weba', label: 'Telegram A' }),
      'https://web.telegram.org/a/'
    )

    // Reorder puts Instagram Work first.
    const reordered = await service.reorderProfiles([igProfiles[1].id, igProfiles[0].id])
    expect(reordered.ok).toBe(true)
    if (!reordered.ok) return
    expect(reordered.data.profiles?.[0].id).toBe(igProfiles[1].id)
    expect(reordered.data.profiles?.[1].id).toBe(igProfiles[0].id)
    expect(reordered.data.profiles).toHaveLength(9)

    // Suspend unloads the view and clears active selection.
    const suspended = await service.setProfileSuspended(igProfiles[1].id, true)
    expect(suspended.ok).toBe(true)
    expect(viewHost.suspendProfile).toHaveBeenCalledWith(igProfiles[1].id)

    // Delete wipes the isolated storage partition and removes metadata.
    const deleted = await service.deleteProfile(igProfiles[1].id)
    expect(deleted.ok).toBe(true)
    if (!deleted.ok) return
    expect(viewHost.destroyProfile).toHaveBeenCalledWith(
      igProfiles[1].id,
      igProfiles[1].partitionId,
      true
    )
    expect(deleted.data.profiles?.some((p) => p.id === igProfiles[1].id)).toBe(false)
  })
})

describe('User-Agent sanitization', () => {
  it('strips only Electron and app-name tokens while keeping genuine OS and Chrome versions', () => {
    const raw =
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Socialize/0.1.0 Chrome/136.0.7103.49 Electron/35.2.0 Safari/537.36'
    expect(sanitizeUserAgent(raw, 'Socialize')).toBe(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.7103.49 Safari/537.36'
    )
  })
})

describe('IPC runtime validation', () => {
  it('rejects malformed payloads with VALIDATION_ERROR', async () => {
    const storage = createMemoryStorage()
    const service = new VaultService({ storage, kdfParams: FAST_TEST_KDF })

    expect((await dispatchIpcRequest(service, IPC_CHANNELS.GET_STATE, { extra: true })).ok).toBe(false)
    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.SETUP_VAULT, {
          masterPassword: 'ValidPassword123',
          admin: true
        })
      ).ok
    ).toBe(false)
    expect((await dispatchIpcRequest(service, IPC_CHANNELS.SET_LOCALE, { locale: 'de' })).ok).toBe(false)
    expect(
      (await dispatchIpcRequest(service, IPC_CHANNELS.WIPE_VAULT, { confirmation: 'delete' })).ok
    ).toBe(false)
    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.CREATE_PROFILE, {
          platform: 'myspace',
          label: 'Nope'
        })
      ).ok
    ).toBe(false)
    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.SET_VIEW_BOUNDS, {
          x: -1,
          y: 0,
          width: 400,
          height: 300,
          visible: true
        })
      ).ok
    ).toBe(false)

    expect(
      (
        await dispatchIpcRequest(service, IPC_CHANNELS.SETUP_VAULT, {
          masterPassword: 'ValidPassword123'
        })
      ).ok
    ).toBe(true)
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
