import { describe, expect, it } from 'vitest'
import {
  buildDownloadSavePath,
  classifyNavigationTarget,
  evaluatePermissionRequest
} from '../../src/main/browser/security-policy'
import { VaultService, type VaultStorageAdapter } from '../../src/main/vault/vault-service'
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

describe('Browser security policies', () => {
  it('routes same-origin and allowlisted OAuth popups to same session, external links to OS browser, and blocks non-HTTP schemes', () => {
    expect(
      classifyNavigationTarget('https://www.instagram.com/accounts/login/', 'https://www.instagram.com/')
    ).toBe('same-session-popup')

    expect(
      classifyNavigationTarget('https://accounts.google.com/o/oauth2/v2/auth', 'https://www.reddit.com/')
    ).toBe('same-session-popup')

    expect(
      classifyNavigationTarget('https://appleid.apple.com/auth/authorize', 'https://x.com/')
    ).toBe('same-session-popup')

    expect(
      classifyNavigationTarget('https://example.org/article', 'https://web.telegram.org/k/')
    ).toBe('external-browser')

    expect(classifyNavigationTarget('file:///etc/passwd', 'https://web.telegram.org/k/')).toBe('block')
    expect(classifyNavigationTarget('javascript:alert(1)', 'https://x.com/')).toBe('block')
    expect(classifyNavigationTarget('data:text/html,<h1>x</h1>', 'https://x.com/')).toBe('block')
  })

  it('denies silent clipboard reads, persists per-profile hardware permissions, and enforces dual-media consent', () => {
    expect(
      evaluatePermissionRequest({
        permission: 'clipboard-read',
        hasUserGesture: false
      })
    ).toBe('deny')

    expect(
      evaluatePermissionRequest({
        permission: 'clipboard-read',
        hasUserGesture: true
      })
    ).toBe('prompt')

    expect(
      evaluatePermissionRequest({
        permission: 'geolocation',
        hasUserGesture: true,
        savedPermissions: undefined
      })
    ).toBe('prompt')

    expect(
      evaluatePermissionRequest({
        permission: 'geolocation',
        hasUserGesture: true,
        savedPermissions: { geolocation: 'allow' }
      })
    ).toBe('allow')

    expect(
      evaluatePermissionRequest({
        permission: 'media',
        mediaTypes: ['video', 'audio'],
        hasUserGesture: true,
        savedPermissions: { camera: 'allow' }
      })
    ).toBe('prompt')

    expect(
      evaluatePermissionRequest({
        permission: 'media',
        mediaTypes: ['video', 'audio'],
        hasUserGesture: true,
        savedPermissions: { camera: 'allow', microphone: 'deny' }
      })
    ).toBe('deny')
  })

  it('sanitizes download filenames against traversal', () => {
    expect(buildDownloadSavePath('/home/u/Downloads', '../../etc/passwd')).toBe(
      '/home/u/Downloads/passwd'
    )
    expect(buildDownloadSavePath('/home/u/Downloads', 'report.pdf')).toBe(
      '/home/u/Downloads/report.pdf'
    )
    expect(buildDownloadSavePath('/home/u/Downloads', '..')).toBe('/home/u/Downloads/download')
  })

  it('persists and revokes per-Account Profile permissions inside the encrypted Vault', async () => {
    const service = new VaultService({ storage: createMemoryStorage(), kdfParams: FAST_TEST_KDF })
    await service.setupVault('PermPass!123')
    await service.confirmRecoveryKey()

    const created = await service.createProfile({ platform: 'whatsapp', label: 'WA' })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    const id = created.data.profiles![0].id

    await service.setProfilePermission(id, 'microphone', 'allow')
    expect(service.getProfilePermissions(id)).toEqual({ microphone: 'allow' })

    await service.setProfilePermission(id, 'microphone', null)
    expect(service.getProfilePermissions(id)).toEqual({})
  })
})
