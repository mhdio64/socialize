import { describe, expect, it, vi } from 'vitest'
import { VaultService, type VaultStorageAdapter } from '../../src/main/vault/vault-service'
import type { OsKeychainAdapter } from '../../src/main/security/os-keychain'
import type { UiPrefs } from '../../src/shared/types'

const FAST_TEST_KDF = { m: 1024, t: 1, p: 1, dkLen: 32 }

function createMemoryStorage(): VaultStorageAdapter {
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
    }
  }
}

function createFakeKeychain(available = true): OsKeychainAdapter & {
  setAvailable: (v: boolean) => void
  getToken: () => Buffer | null
} {
  let token: Buffer | null = null
  let isAvail = available
  return {
    isAvailable: async () => isAvail,
    hasStoredToken: async () => token !== null,
    saveToken: async (dek) => {
      if (!isAvail) return false
      token = Buffer.from(dek)
      return true
    },
    loadToken: async () => (isAvail && token ? Buffer.from(token) : null),
    clearToken: async () => {
      token = null
    },
    setAvailable: (v) => {
      isAvail = v
    },
    getToken: () => token
  }
}

describe('OS Biometric / Keychain quick-unlock', () => {
  it('is disabled by default, supports opt-in unlock, and degrades gracefully when unavailable', async () => {
    const keychain = createFakeKeychain(true)
    const service = new VaultService({
      storage: createMemoryStorage(),
      keychain,
      kdfParams: FAST_TEST_KDF
    })

    await service.setupVault('MasterPass!123')
    await service.confirmRecoveryKey()
    await service.initialize()

    const initial = await service.getState()
    expect(initial.ok && initial.data.quickUnlockAvailable).toBe(true)
    expect(initial.ok && initial.data.quickUnlockEnabled).toBe(false)

    const enabled = await service.enableQuickUnlock()
    expect(enabled.ok && enabled.data.quickUnlockEnabled).toBe(true)
    expect(keychain.getToken()).not.toBeNull()

    await service.lockVault()
    const quick = await service.unlockWithQuickUnlock()
    expect(quick.ok && quick.data.status === 'unlocked').toBe(true)

    // Degrades cleanly back to Master Password when OS keychain disappears.
    await service.lockVault()
    keychain.setAvailable(false)
    const failed = await service.unlockWithQuickUnlock()
    expect(failed.ok).toBe(false)
    if (!failed.ok) expect(failed.error.code).toBe('KEYCHAIN_UNAVAILABLE')
    expect((await service.unlockVault('MasterPass!123')).ok).toBe(true)
  })

  it('invalidates stored keychain token on password change, Recovery Key reset, disable, and wipe', async () => {
    const keychain = createFakeKeychain(true)
    const clearSpy = vi.spyOn(keychain, 'clearToken')
    const service = new VaultService({
      storage: createMemoryStorage(),
      keychain,
      kdfParams: FAST_TEST_KDF
    })

    const setup = await service.setupVault('PassOne!111')
    expect(setup.ok).toBe(true)
    if (!setup.ok) return
    const recoveryKey = setup.data.recoveryKey
    await service.confirmRecoveryKey()

    await service.enableQuickUnlock()
    expect(keychain.getToken()).not.toBeNull()

    await service.changeMasterPassword('PassOne!111', 'PassTwo!222')
    expect(keychain.getToken()).toBeNull()

    await service.enableQuickUnlock()
    expect(keychain.getToken()).not.toBeNull()
    await service.lockVault()
    await service.resetPasswordWithRecovery(recoveryKey, 'PassThree!333')
    expect(keychain.getToken()).toBeNull()
    await service.confirmRecoveryKey()

    await service.enableQuickUnlock()
    await service.disableQuickUnlock()
    expect(keychain.getToken()).toBeNull()

    await service.enableQuickUnlock()
    await service.wipeVault('WIPE')
    expect(keychain.getToken()).toBeNull()
    expect(clearSpy.mock.calls.length).toBeGreaterThanOrEqual(4)
  })
})
