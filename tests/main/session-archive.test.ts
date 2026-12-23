import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  decryptSessionArchive,
  encryptSessionArchive,
  isExcludedSessionPath,
  packSessionDirectory,
  unpackSessionDirectory
} from '../../src/main/vault/session-archive'
import { TempSessionStore, selectTempBaseDir } from '../../src/main/vault/temp-session-store'
import { AutoLockController } from '../../src/main/security/auto-lock'
import { VaultService } from '../../src/main/vault/vault-service'
import { FileVaultStorage } from '../../src/main/storage/file-vault-storage'
import { generateDek } from '../../src/main/vault/crypto'
import type { ProfileViewHostAdapter } from '../../src/main/browser/profile-view-host'

const FAST_TEST_KDF = { m: 1024, t: 1, p: 1, dkLen: 32 }

function createMockViewHost(): ProfileViewHostAdapter {
  return {
    showProfile: vi.fn(),
    reloadProfileUrl: vi.fn(),
    hideAll: vi.fn(),
    suspendProfile: vi.fn(async () => undefined),
    destroyProfile: vi.fn(async () => undefined),
    destroyAll: vi.fn(async () => undefined),
    setBounds: vi.fn()
  }
}

describe('Encrypted Session Archive', () => {
  it('excludes disposable cache and lock files while packing persistent session state', async () => {
    const src = await mkdtemp(join(tmpdir(), 'socialize-pack-src-'))
    const dst = await mkdtemp(join(tmpdir(), 'socialize-pack-dst-'))
    try {
      await mkdir(join(src, 'Local Storage', 'leveldb'), { recursive: true })
      await mkdir(join(src, 'Cache', 'Cache_Data'), { recursive: true })
      await mkdir(join(src, 'Service Worker', 'CacheStorage'), { recursive: true })
      await mkdir(join(src, 'GPUCache'), { recursive: true })

      await writeFile(join(src, 'Cookies'), 'cookie-data-secret', 'utf8')
      await writeFile(join(src, 'Local Storage', 'leveldb', '000001.ldb'), 'ls-data', 'utf8')
      await writeFile(join(src, 'LOCK'), 'lockfile', 'utf8')
      await writeFile(join(src, 'Cache', 'Cache_Data', 'f_0001'), 'disposable-cache', 'utf8')
      await writeFile(join(src, 'Service Worker', 'CacheStorage', 'blob'), 'sw-cache', 'utf8')
      await writeFile(join(src, 'GPUCache', 'data_0'), 'gpu-cache', 'utf8')

      expect(isExcludedSessionPath('Cache/Cache_Data/f_0001')).toBe(true)
      expect(isExcludedSessionPath('Service Worker/CacheStorage/blob')).toBe(true)
      expect(isExcludedSessionPath('Local Storage/leveldb/000001.ldb')).toBe(false)

      const packed = await packSessionDirectory(src)
      await unpackSessionDirectory(packed, dst)

      expect(await readFile(join(dst, 'Cookies'), 'utf8')).toBe('cookie-data-secret')
      expect(await readFile(join(dst, 'Local Storage', 'leveldb', '000001.ldb'), 'utf8')).toBe('ls-data')
      await expect(stat(join(dst, 'Cache'))).rejects.toThrow()
      await expect(stat(join(dst, 'LOCK'))).rejects.toThrow()
      await expect(stat(join(dst, 'GPUCache'))).rejects.toThrow()
    } finally {
      await rm(src, { recursive: true, force: true })
      await rm(dst, { recursive: true, force: true })
    }
  })

  it('rejects path traversal entries and cross-profile archive swaps', async () => {
    const dst = await mkdtemp(join(tmpdir(), 'socialize-traversal-'))
    try {
      const malicious = Buffer.from(
        `SOZARCH1\n${JSON.stringify({
          version: 1,
          entries: [{ path: '../escape.txt', data: Buffer.from('bad').toString('base64') }]
        })}`,
        'utf8'
      )
      await expect(unpackSessionDirectory(malicious, dst)).rejects.toThrow('Unsafe entry')

      const dek = generateDek()
      const blob = encryptSessionArchive(Buffer.from('SOZARCH1\n{"version":1,"entries":[]}'), dek, 'profile-a')
      expect(() => decryptSessionArchive(blob, dek, 'profile-b')).toThrow()
    } finally {
      await rm(dst, { recursive: true, force: true })
    }
  })
})

describe('TempSessionStore & Strict Lock integration', () => {
  it('prefers XDG_RUNTIME_DIR on Linux when accessible and falls back otherwise', async () => {
    const preferred = await selectTempBaseDir({
      platform: 'linux',
      env: { XDG_RUNTIME_DIR: '/run/user/1000' },
      fallbackTmpDir: '/tmp',
      canAccess: async () => true
    })
    expect(preferred).toBe('/run/user/1000/socialize-sessions')

    const fallback = await selectTempBaseDir({
      platform: 'linux',
      env: { XDG_RUNTIME_DIR: '/run/user/1000' },
      fallbackTmpDir: '/tmp',
      canAccess: async () => false
    })
    expect(fallback).toBe('/tmp/socialize-sessions')
  })

  it('sweeps orphaned temp dirs on startup and round-trips Encrypted Session Archives across Strict Lock', async () => {
    const root = await mkdtemp(join(tmpdir(), 'socialize-strict-lock-'))
    const vaultDir = join(root, 'vault')
    const sessionsBase = join(root, 'sessions')
    try {
      // Simulate orphaned temp directory left behind by a prior crash.
      const staleDir = join(sessionsBase, 'run-crashed-123')
      await mkdir(staleDir, { recursive: true })
      await writeFile(join(staleDir, 'leftover.txt'), 'stale', 'utf8')

      const storage = new FileVaultStorage(vaultDir)
      const sessionStore = new TempSessionStore(sessionsBase)
      const viewHost = createMockViewHost()
      const stateChanges: string[] = []

      const service = new VaultService({
        storage,
        viewHost,
        sessionStore,
        kdfParams: FAST_TEST_KDF,
        onStateChanged: (snap) => stateChanges.push(snap.status)
      })

      await service.initialize()
      expect(await readdir(sessionsBase)).toEqual([])

      await service.setupVault('StrictPass!123')
      await service.confirmRecoveryKey()
      const created = await service.createProfile({ platform: 'telegram', label: 'Main TG' })
      expect(created.ok).toBe(true)
      if (!created.ok) return
      const profileId = created.data.profiles![0].id

      const preparedPath = sessionStore.getProfileDirIfPrepared(profileId)
      expect(preparedPath).toBeDefined()
      await writeFile(join(preparedPath!, 'Cookies'), 'super-secret-session-cookie', 'utf8')

      // Strict Lock unmounts views, archives & encrypts session, wipes temp dir, and drops key.
      await service.lockVault()
      expect(viewHost.destroyAll).toHaveBeenCalled()
      expect(stateChanges).toContain('locked')
      expect(await readdir(sessionsBase)).toEqual([])

      const rawVault = await storage.readVault()
      expect(rawVault).not.toContain('super-secret-session-cookie')

      // Re-unlocking restores the exact session contents into a fresh 0700 temp directory.
      const unlocked = await service.unlockVault('StrictPass!123')
      expect(unlocked.ok).toBe(true)
      await service.selectProfile(profileId)

      const restoredPath = sessionStore.getProfileDirIfPrepared(profileId)
      expect(restoredPath).toBeDefined()
      expect(restoredPath).not.toBe(preparedPath)
      expect(await readFile(join(restoredPath!, 'Cookies'), 'utf8')).toBe('super-secret-session-cookie')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('preserves logins across simulated abrupt exit via non-destructive session checkpointing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'socialize-checkpoint-'))
    const vaultDir = join(root, 'vault')
    const sessionsBase = join(root, 'sessions')
    try {
      const storage = new FileVaultStorage(vaultDir)
      const sessionStore = new TempSessionStore(sessionsBase)
      const viewHost = createMockViewHost()
      viewHost.flushAllSessions = vi.fn(async () => undefined)

      const service = new VaultService({
        storage,
        viewHost,
        sessionStore,
        kdfParams: FAST_TEST_KDF
      })
      await service.initialize()
      await service.setupVault('CheckPass!123')
      await service.confirmRecoveryKey()
      const created = await service.createProfile({ platform: 'instagram', label: 'IG Main' })
      expect(created.ok).toBe(true)
      if (!created.ok) return
      const profileId = created.data.profiles![0].id

      const liveDir = sessionStore.getProfileDirIfPrepared(profileId)!
      await writeFile(join(liveDir, 'Cookies'), 'checkpointed-ig-cookie', 'utf8')

      // Checkpoint snapshots into the Vault without deleting the active temp directory.
      expect(await service.checkpointSessions()).toBe(true)
      expect(viewHost.flushAllSessions).toHaveBeenCalledTimes(1)
      expect(await readFile(join(liveDir, 'Cookies'), 'utf8')).toBe('checkpointed-ig-cookie')

      // Simulate abrupt termination/update where lockVault never ran and next startup sweeps temp dirs.
      const nextSessionStore = new TempSessionStore(sessionsBase)
      const nextService = new VaultService({
        storage,
        viewHost: createMockViewHost(),
        sessionStore: nextSessionStore,
        kdfParams: FAST_TEST_KDF
      })
      await nextService.initialize()
      await expect(stat(liveDir)).rejects.toThrow()

      const unlocked = await nextService.unlockVault('CheckPass!123')
      expect(unlocked.ok).toBe(true)
      await nextService.selectProfile(profileId)
      const restoredDir = nextSessionStore.getProfileDirIfPrepared(profileId)!
      expect(await readFile(join(restoredDir, 'Cookies'), 'utf8')).toBe('checkpointed-ig-cookie')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('continues archiving remaining profiles during Strict Lock if one profile archive fails', async () => {
    const root = await mkdtemp(join(tmpdir(), 'socialize-partial-lock-'))
    const vaultDir = join(root, 'vault')
    const sessionsBase = join(root, 'sessions')
    try {
      const storage = new FileVaultStorage(vaultDir)
      const sessionStore = new TempSessionStore(sessionsBase)
      const viewHost = createMockViewHost()
      const service = new VaultService({
        storage,
        viewHost,
        sessionStore,
        kdfParams: FAST_TEST_KDF
      })

      await service.initialize()
      await service.setupVault('PartialPass!123')
      await service.confirmRecoveryKey()
      await service.createProfile({ platform: 'instagram', label: 'IG' })
      const second = await service.createProfile({ platform: 'x', label: 'X' })
      expect(second.ok).toBe(true)
      if (!second.ok) return
      const [firstProfile, secondProfile] = second.data.profiles!
      const secondDir = sessionStore.getProfileDirIfPrepared(secondProfile.id)!
      await writeFile(join(secondDir, 'Cookies'), 'saved-x-cookie', 'utf8')

      const originalArchive = sessionStore.archiveAndWipeProfileDir.bind(sessionStore)
      vi.spyOn(sessionStore, 'archiveAndWipeProfileDir').mockImplementation(async (id, dek) => {
        if (id === firstProfile.id) {
          throw new Error('ENOENT simulated transient error')
        }
        return originalArchive(id, dek)
      })

      const locked = await service.lockVault()
      expect(locked.ok).toBe(true)

      await service.unlockVault('PartialPass!123')
      await service.selectProfile(secondProfile.id)
      const restoredSecond = sessionStore.getProfileDirIfPrepared(secondProfile.id)!
      expect(await readFile(join(restoredSecond, 'Cookies'), 'utf8')).toBe('saved-x-cookie')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('rejects unsafe profile IDs before creating or wiping temp session directories', async () => {
    const root = await mkdtemp(join(tmpdir(), 'socialize-safe-id-'))
    try {
      const store = new TempSessionStore(root)
      await expect(store.prepareProfileDir('../escape', undefined, generateDek())).rejects.toThrow(
        'Unsafe profile ID'
      )
      await expect(store.prepareProfileDir('nested/id', undefined, generateDek())).rejects.toThrow(
        'Unsafe profile ID'
      )
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})

describe('AutoLockController', () => {
  it('triggers Strict Lock on idle timeout, sleep, and manual shortcut without overlapping', async () => {
    let idleSeconds = 0
    let timeoutMinutes = 15
    let unlocked = true
    const reasons: string[] = []

    const controller = new AutoLockController({
      getIdleSeconds: () => idleSeconds,
      getIdleTimeoutMinutes: () => timeoutMinutes,
      isUnlocked: () => unlocked,
      onLock: async (reason) => {
        reasons.push(reason)
        unlocked = false
      }
    })

    // Below threshold does not lock.
    idleSeconds = 14 * 60
    expect(await controller.checkIdle()).toBe(false)
    expect(reasons).toEqual([])

    // Disabled timeout (0) never auto-locks on idle.
    timeoutMinutes = 0
    idleSeconds = 9999
    expect(await controller.checkIdle()).toBe(false)

    // Reached threshold triggers idle lock.
    timeoutMinutes = 15
    expect(await controller.checkIdle()).toBe(true)
    expect(reasons).toEqual(['idle'])

    // While locked, further triggers are no-ops.
    await controller.trigger('sleep')
    expect(reasons).toEqual(['idle'])

    // Re-unlocking allows sleep trigger.
    unlocked = true
    await controller.trigger('sleep')
    expect(reasons).toEqual(['idle', 'sleep'])
  })
})
