import { describe, expect, it, vi } from 'vitest'
import { createEncryptedBackup, parseAndDecryptBackup } from '../../src/main/vault/backup'
import { checkGitHubReleases, compareSemver } from '../../src/main/updates/update-checker'
import { AppUpdaterCoordinator, supportsInAppInstall } from '../../src/main/updates/app-updater'
import { VaultService, type VaultStorageAdapter } from '../../src/main/vault/vault-service'
import { encryptSessionArchive, decryptSessionArchive } from '../../src/main/vault/session-archive'
import { generateDek } from '../../src/main/vault/crypto'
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

describe('Encrypted Vault Backup Export / Import', () => {
  it('round-trips profiles, settings, and portable session archives, rejecting wrong passphrases and tampering', () => {
    const sourceDek = generateDek()
    const targetDek = generateDek()
    const rawSession = Buffer.from('SOZARCH1\n{"version":1,"entries":[]}', 'utf8')
    const encryptedArchive = encryptSessionArchive(rawSession, sourceDek, 'p1')

    const serialized = createEncryptedBackup({
      settings: {
        locale: 'en',
        idleLockMinutes: 30,
        defaultNetworkRoute: { mode: 'direct' }
      },
      profiles: [
        {
          id: 'p1',
          platform: 'telegram',
          label: 'TG Main',
          partitionId: 'persist:profile_p1',
          telegramVariant: 'weba',
          order: 0,
          suspended: false,
          createdAt: 1,
          updatedAt: 2
        }
      ],
      sessionArchives: { p1: encryptedArchive },
      dek: sourceDek,
      passphrase: 'BackupPassword!99',
      includeSessions: true,
      sourcePlatform: 'linux',
      kdfParams: FAST_TEST_KDF
    })

    expect(serialized).not.toContain('TG Main')

    // Wrong passphrase fails closed.
    const wrong = parseAndDecryptBackup({
      serialized,
      passphrase: 'WrongBackupPassword',
      targetDek
    })
    expect(wrong).toEqual({ ok: false, reason: 'invalid_passphrase' })

    // Tampered ciphertext fails closed.
    const tamperedObj = JSON.parse(serialized)
    const ct = Buffer.from(tamperedObj.encrypted.ciphertext, 'base64')
    ct[0] = ct[0] ^ 0xff
    tamperedObj.encrypted.ciphertext = ct.toString('base64')
    const tampered = parseAndDecryptBackup({
      serialized: JSON.stringify(tamperedObj),
      passphrase: 'BackupPassword!99',
      targetDek
    })
    expect(tampered.ok).toBe(false)

    // Invalid format header fails closed.
    expect(
      parseAndDecryptBackup({
        serialized: '{"format":"other"}',
        passphrase: 'BackupPassword!99',
        targetDek
      })
    ).toEqual({ ok: false, reason: 'invalid_format' })

    // Valid import re-encrypts session archive under targetDek.
    const imported = parseAndDecryptBackup({
      serialized,
      passphrase: 'BackupPassword!99',
      targetDek
    })
    expect(imported.ok).toBe(true)
    if (!imported.ok) return
    expect(imported.data.includesSessions).toBe(true)
    expect(imported.data.profiles[0].label).toBe('TG Main')
    expect(decryptSessionArchive(imported.data.sessionArchives.p1, targetDek, 'p1').toString('utf8')).toBe(
      rawSession.toString('utf8')
    )
  })

  it('does not corrupt the live Vault when importing with the wrong passphrase', async () => {
    let savedBackup = ''
    const service = new VaultService({
      storage: createMemoryStorage(),
      kdfParams: FAST_TEST_KDF,
      backupIo: {
        saveBackup: async (serialized) => {
          savedBackup = serialized
          return { saved: true, filePath: '/tmp/test.svb' }
        },
        openBackup: async () => savedBackup
      }
    })

    await service.setupVault('LivePass!123')
    await service.confirmRecoveryKey()
    await service.createProfile({ platform: 'bale', label: 'Original Bale' })

    const exported = await service.exportBackup('ExportSecret!1', false)
    expect(exported.ok && exported.data.saved).toBe(true)

    const failedImport = await service.importBackup('WrongSecret!9')
    expect(failedImport.ok).toBe(false)
    if (!failedImport.ok) expect(failedImport.error.code).toBe('INVALID_CREDENTIALS')

    const state = await service.getState()
    expect(state.ok && state.data.profiles?.[0].label).toBe('Original Bale')
  })
})

describe('Manual GitHub Releases update checker', () => {
  it('compares semver correctly and handles newer, current, and 404 responses', async () => {
    expect(compareSemver('0.1.0', '0.2.0')).toBe(-1)
    expect(compareSemver('1.2.3', 'v1.2.3')).toBe(0)
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1)

    const newerFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v0.2.0',
        html_url: 'https://github.com/mhdio64/socialize/releases/tag/v0.2.0'
      })
    }))
    const newer = await checkGitHubReleases({ currentVersion: '0.1.0', fetchFn: newerFetch })
    expect(newer.updateAvailable).toBe(true)
    expect(newer.latestVersion).toBe('0.2.0')
    expect(newerFetch).toHaveBeenCalledTimes(1)

    const notFound = await checkGitHubReleases({
      currentVersion: '0.1.0',
      fetchFn: async () => ({ ok: false, status: 404, json: async () => ({}) })
    })
    expect(notFound.updateAvailable).toBe(false)
    expect(notFound.error).toContain('No published release')
  })
})

describe('AppUpdaterCoordinator', () => {
  it('detects platform in-app install support honestly', () => {
    expect(supportsInAppInstall({ platform: 'win32', env: {}, isPackaged: true })).toBe(true)
    expect(
      supportsInAppInstall({ platform: 'linux', env: { APPIMAGE: '/tmp/Socialize.AppImage' }, isPackaged: true })
    ).toBe(true)
    expect(
      supportsInAppInstall({ platform: 'linux', env: {}, isPackaged: true, packageType: 'deb' })
    ).toBe(true)
    expect(
      supportsInAppInstall({ platform: 'linux', env: {}, isPackaged: true, packageType: 'rpm' })
    ).toBe(true)
    expect(
      supportsInAppInstall({ platform: 'linux', env: {}, isPackaged: true, packageType: 'pacman' })
    ).toBe(true)
    expect(supportsInAppInstall({ platform: 'linux', env: {}, isPackaged: true, packageType: null })).toBe(false)
    expect(supportsInAppInstall({ platform: 'linux', env: {}, isPackaged: true })).toBe(false)
    expect(supportsInAppInstall({ platform: 'darwin', env: {}, isPackaged: true })).toBe(false)
    expect(supportsInAppInstall({ platform: 'win32', env: {}, isPackaged: false })).toBe(false)
  })

  it('alerts, downloads with progress, and triggers Strict Lock before quitAndInstall', async () => {
    const events: string[] = []
    const lockBeforeInstall = vi.fn(async () => {
      events.push('strict-lock')
    })
    const quitAndInstall = vi.fn(() => {
      events.push('quit-and-install')
    })
    const openExternalUrl = vi.fn()
    const statuses: string[] = []

    const coordinator = new AppUpdaterCoordinator({
      currentVersion: '0.1.0',
      driver: {
        canInAppInstall: () => true,
        check: async () => ({
          currentVersion: '0.1.0',
          latestVersion: '0.2.0',
          updateAvailable: true,
          releaseUrl: 'https://github.com/mhdio64/socialize/releases/tag/v0.2.0'
        }),
        download: async (onProgress) => {
          onProgress(25)
          onProgress(100)
        },
        quitAndInstall
      },
      beforeQuitAndInstall: lockBeforeInstall,
      openExternalUrl,
      onStatusChanged: (s) => statuses.push(s.state)
    })

    const checked = await coordinator.checkForUpdates()
    expect(checked.updateAvailable).toBe(true)
    expect(coordinator.getStatus()).toMatchObject({
      state: 'available',
      latestVersion: '0.2.0',
      canInAppInstall: true
    })

    const downloaded = await coordinator.downloadUpdate()
    expect(downloaded).toEqual({
      state: 'downloaded',
      currentVersion: '0.1.0',
      latestVersion: '0.2.0'
    })

    await coordinator.installUpdate()
    expect(events).toEqual(['strict-lock', 'quit-and-install'])
    expect(statuses).toContain('downloading')
    expect(statuses).toContain('downloaded')
    expect(openExternalUrl).not.toHaveBeenCalled()
  })

  it('opens release page instead of attempting self-install on unsupported packages (.deb / unsigned macOS)', async () => {
    const openExternalUrl = vi.fn()
    const download = vi.fn()

    const coordinator = new AppUpdaterCoordinator({
      currentVersion: '0.1.0',
      driver: {
        canInAppInstall: () => false,
        check: async () => ({
          currentVersion: '0.1.0',
          latestVersion: '0.2.0',
          updateAvailable: true,
          releaseUrl: 'https://github.com/mhdio64/socialize/releases/tag/v0.2.0'
        }),
        download,
        quitAndInstall: vi.fn()
      },
      beforeQuitAndInstall: vi.fn(async () => undefined),
      openExternalUrl,
      onStatusChanged: vi.fn()
    })

    await coordinator.checkForUpdates()
    await coordinator.downloadUpdate()
    expect(download).not.toHaveBeenCalled()
    expect(openExternalUrl).toHaveBeenCalledWith(
      'https://github.com/mhdio64/socialize/releases/tag/v0.2.0'
    )
  })
})
