import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccountProfile,
  AppStateSnapshot,
  CreateProfileInput,
  Locale,
  PermissionDecision,
  PermissionKind,
  SocializeBridge,
  UpdateProfileInput
} from '@shared/types'
import App from '../../src/renderer/src/App'

function createMockBridge(initial: AppStateSnapshot): SocializeBridge {
  let state: AppStateSnapshot = {
    ...initial,
    profiles: initial.profiles ? [...initial.profiles] : [],
    activeProfileId: initial.activeProfileId ?? null
  }
  let profileSeq = 0
  let recoveryKey = 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX-YZ23-4567'
  let masterPassword = 'CorrectPassword123'

  const unlockedState = (): AppStateSnapshot => ({
    status: 'unlocked',
    locale: state.locale,
    settings: {
      locale: state.locale,
      idleLockMinutes: state.settings?.idleLockMinutes ?? 15,
      defaultNetworkRoute: state.settings?.defaultNetworkRoute ?? { mode: 'system' }
    },
    profiles: state.profiles ?? [],
    activeProfileId: state.activeProfileId ?? null
  })

  return {
    getState: vi.fn(async () => ({ ok: true as const, data: state })),
    setupVault: vi.fn(async (pw: string) => {
      masterPassword = pw
      state = { status: 'awaiting_recovery_confirmation', locale: state.locale }
      return {
        ok: true as const,
        data: {
          recoveryKey,
          state
        }
      }
    }),
    confirmRecoveryKey: vi.fn(async () => {
      state = unlockedState()
      return { ok: true as const, data: state }
    }),
    unlockVault: vi.fn(async (password: string) => {
      if (password !== masterPassword) {
        return {
          ok: false as const,
          error: { code: 'INVALID_CREDENTIALS' as const, message: 'Invalid Master Password' }
        }
      }
      state = unlockedState()
      return { ok: true as const, data: state }
    }),
    unlockWithQuickUnlock: vi.fn(async () => {
      state = unlockedState()
      return { ok: true as const, data: state }
    }),
    enableQuickUnlock: vi.fn(async () => ({ ok: true as const, data: unlockedState() })),
    disableQuickUnlock: vi.fn(async () => ({ ok: true as const, data: unlockedState() })),
    lockVault: vi.fn(async () => {
      state = { status: 'locked', locale: state.locale, profiles: state.profiles }
      return { ok: true as const, data: { status: 'locked' as const, locale: state.locale } }
    }),
    resetPasswordWithRecovery: vi.fn(async (key: string, newPw: string) => {
      if (key.replace(/[\s-]+/g, '').toUpperCase() !== recoveryKey.replace(/[\s-]+/g, '')) {
        return {
          ok: false as const,
          error: { code: 'INVALID_RECOVERY_KEY' as const, message: 'Invalid Recovery Key' }
        }
      }
      masterPassword = newPw
      recoveryKey = 'ZZZZ-YYYY-XXXX-WWWW-VVVV-UUUU-TTTT-2222'
      const next: AppStateSnapshot = { status: 'awaiting_recovery_confirmation', locale: state.locale }
      state = { ...next, profiles: state.profiles }
      return {
        ok: true as const,
        data: { recoveryKey, state: next }
      }
    }),
    changeMasterPassword: vi.fn(async (current: string, nextPw: string) => {
      if (current !== masterPassword) {
        return {
          ok: false as const,
          error: { code: 'INVALID_CREDENTIALS' as const, message: 'Current Master Password is incorrect' }
        }
      }
      masterPassword = nextPw
      return { ok: true as const, data: unlockedState() }
    }),
    wipeVault: vi.fn(async () => {
      state = { status: 'uninitialized', locale: state.locale, profiles: [], activeProfileId: null }
      return { ok: true as const, data: { status: 'uninitialized' as const, locale: state.locale } }
    }),
    setLocale: vi.fn(async (locale: Locale) => {
      state = {
        ...state,
        locale,
        ...(state.status === 'unlocked'
          ? {
              settings: {
                locale,
                idleLockMinutes: state.settings?.idleLockMinutes ?? 15,
                defaultNetworkRoute: state.settings?.defaultNetworkRoute ?? { mode: 'system' }
              }
            }
          : {})
      }
      return { ok: true as const, data: state }
    }),
    updateSettings: vi.fn(async (patch) => {
      state = {
        ...state,
        ...(patch.locale ? { locale: patch.locale } : {}),
        ...(state.status === 'unlocked'
          ? {
              settings: {
                locale: patch.locale ?? state.settings?.locale ?? state.locale,
                idleLockMinutes: patch.idleLockMinutes ?? state.settings?.idleLockMinutes ?? 15,
                defaultNetworkRoute:
                  patch.defaultNetworkRoute ??
                  state.settings?.defaultNetworkRoute ??
                  { mode: 'system' }
              }
            }
          : {})
      }
      return { ok: true as const, data: state }
    }),
    testNetworkRoute: vi.fn(async () => ({
      ok: true as const,
      data: { reachable: true, latencyMs: 10 }
    })),
    createProfile: vi.fn(async (input: CreateProfileInput) => {
      const profile: AccountProfile = {
        id: `p-${++profileSeq}`,
        platform: input.platform,
        label: input.label,
        partitionId: `persist:profile_${profileSeq}`,
        ...(input.platform === 'telegram' ? { telegramVariant: input.telegramVariant ?? 'webk' } : {}),
        order: (state.profiles ?? []).length,
        suspended: false,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      state = {
        ...unlockedState(),
        profiles: [...(state.profiles ?? []), profile],
        activeProfileId: profile.id
      }
      return { ok: true as const, data: state }
    }),
    updateProfile: vi.fn(async (input: UpdateProfileInput) => {
      const profiles = (state.profiles ?? []).map((p) =>
        p.id === input.id
          ? { ...p, ...(input.label ? { label: input.label } : {}), ...(input.telegramVariant ? { telegramVariant: input.telegramVariant } : {}) }
          : p
      )
      state = { ...unlockedState(), profiles }
      return { ok: true as const, data: state }
    }),
    reorderProfiles: vi.fn(async (orderedIds: string[]) => {
      const byId = new Map((state.profiles ?? []).map((p) => [p.id, p]))
      const profiles = orderedIds
        .map((id) => byId.get(id))
        .filter((p): p is AccountProfile => Boolean(p))
        .map((p, order) => ({ ...p, order }))
      state = { ...unlockedState(), profiles }
      return { ok: true as const, data: state }
    }),
    selectProfile: vi.fn(async (id: string | null) => {
      state = { ...unlockedState(), activeProfileId: id }
      return { ok: true as const, data: state }
    }),
    setProfileSuspended: vi.fn(async (id: string, suspended: boolean) => {
      const profiles = (state.profiles ?? []).map((p) => (p.id === id ? { ...p, suspended } : p))
      state = {
        ...unlockedState(),
        profiles,
        activeProfileId: suspended && state.activeProfileId === id ? null : state.activeProfileId
      }
      return { ok: true as const, data: state }
    }),
    setProfilePermission: vi.fn(
      async (id: string, permission: PermissionKind, decision: PermissionDecision | null) => {
        const profiles = (state.profiles ?? []).map((p) => {
          if (p.id !== id) return p
          const nextPermissions = { ...(p.permissions ?? {}) }
          if (decision === null) delete nextPermissions[permission]
          else nextPermissions[permission] = decision
          return { ...p, permissions: nextPermissions }
        })
        state = { ...unlockedState(), profiles }
        return { ok: true as const, data: state }
      }
    ),
    deleteProfile: vi.fn(async (id: string) => {
      const profiles = (state.profiles ?? []).filter((p) => p.id !== id)
      state = {
        ...unlockedState(),
        profiles,
        activeProfileId: state.activeProfileId === id ? null : state.activeProfileId
      }
      return { ok: true as const, data: state }
    }),
    setViewBounds: vi.fn(async () => ({ ok: true as const, data: null })),
    exportBackup: vi.fn(async () => ({ ok: true as const, data: { saved: true } })),
    importBackup: vi.fn(async () => ({
      ok: true as const,
      data: { imported: false, includesSessions: false }
    })),
    checkForUpdates: vi.fn(async () => ({
      ok: true as const,
      data: { currentVersion: '0.1.0', updateAvailable: false, latestVersion: '0.1.0' }
    })),
    getUpdateStatus: vi.fn(async () => ({
      ok: true as const,
      data: { state: 'idle' as const, currentVersion: '0.1.0' }
    })),
    downloadUpdate: vi.fn(async () => ({
      ok: true as const,
      data: { state: 'downloaded' as const, currentVersion: '0.1.0', latestVersion: '0.2.0' }
    })),
    installUpdate: vi.fn(async () => ({ ok: true as const, data: null })),
    openUpdateRelease: vi.fn(async () => ({ ok: true as const, data: null })),
    listCapturedMedia: vi.fn(async () => ({ ok: true as const, data: [] })),
    clearCapturedMedia: vi.fn(async () => ({ ok: true as const, data: null })),
    getCapturedMediaPreview: vi.fn(async () => ({
      ok: true as const,
      data: { available: false, reason: 'unavailable' as const }
    })),
    downloadCapturedMedia: vi.fn(async () => ({ ok: true as const, data: { saved: false } })),
    copyProfileSelection: vi.fn(async () => ({ ok: true as const, data: null })),
    navigateProfile: vi.fn(async () => ({ ok: true as const, data: null })),
    onStateChanged: vi.fn(() => () => undefined),
    onBadgesChanged: vi.fn(() => () => undefined),
    onUpdateStatus: vi.fn(() => () => undefined),
    onMediaCountChanged: vi.fn(() => () => undefined),
    onOpenMediaCapture: vi.fn(() => () => undefined)
  }
}

describe('App shell flows', () => {
  beforeEach(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.lang = 'fa'
  })

  it('completes onboarding with Recovery Key confirmation and lands in Persian RTL shell', async () => {
    const user = userEvent.setup()
    window.socialize = createMockBridge({ status: 'uninitialized', locale: 'fa' })

    render(<App />)

    expect(await screen.findByText('ساخت گاوصندوق امن')).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('fa')

    await user.type(screen.getByLabelText('رمز عبور اصلی'), 'CorrectPassword123')
    await user.type(screen.getByLabelText('تکرار رمز عبور اصلی'), 'CorrectPassword123')
    await user.click(screen.getByRole('button', { name: 'ایجاد گاوصندوق و دریافت کلید بازیابی' }))

    expect(await screen.findByText('ABCD-EFGH-IJKL-MNOP-QRST-UVWX-YZ23-4567')).toBeInTheDocument()

    const finishButton = screen.getByRole('button', { name: 'تایید و ورود به برنامه' })
    expect(finishButton).toBeDisabled()

    await user.click(screen.getByRole('checkbox'))
    expect(finishButton).toBeEnabled()
    await user.click(finishButton)

    expect(await screen.findByText('یک اکانت اضافه یا انتخاب کنید')).toBeInTheDocument()
  })

  it('shows generic error on wrong password, unlocks, toggles RTL/LTR, and supports Recovery Key reset', async () => {
    const user = userEvent.setup()
    window.socialize = createMockBridge({ status: 'locked', locale: 'en' })

    render(<App />)

    expect(await screen.findByText('Vault is locked')).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')

    await user.type(screen.getByLabelText('Master Password'), 'WrongPass')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByText('Incorrect Master Password.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Forgot Master Password? Use Recovery Key' }))
    await user.type(screen.getByLabelText('Recovery Key'), 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX-YZ23-4567')
    await user.type(screen.getByLabelText('New Master Password'), 'RotatedPass!999')
    await user.type(screen.getByLabelText('Confirm Master Password'), 'RotatedPass!999')
    await user.click(screen.getByRole('button', { name: 'Reset Password & Rotate Key' }))

    expect(await screen.findByText('Save your new Recovery Key')).toBeInTheDocument()
    expect(await screen.findByText('ZZZZ-YYYY-XXXX-WWWW-VVVV-UUUU-TTTT-2222')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Confirm & Unlock App' }))

    expect(await screen.findByText('Add or select an Account Profile')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'فارسی' }))
    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl')
      expect(document.documentElement.lang).toBe('fa')
    })

    await user.click(screen.getByRole('button', { name: 'قفل کردن' }))
    expect(await screen.findByText('برنامه قفل است')).toBeInTheDocument()
  })

  it('creates an Account Profile, hides native view bounds when a dialog opens, and wipes Vault after typing WIPE', async () => {
    const user = userEvent.setup()
    const bridge = createMockBridge({
      status: 'unlocked',
      locale: 'en',
      settings: { locale: 'en', idleLockMinutes: 15, defaultNetworkRoute: { mode: 'system' } },
      profiles: [],
      activeProfileId: null
    })
    window.socialize = bridge

    render(<App />)

    expect(await screen.findByText('Add or select an Account Profile')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Add Account' })[0])

    // Opening modal hides native WebContentsView bounds.
    expect(bridge.setViewBounds).toHaveBeenCalledWith({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      visible: false
    })

    await user.type(screen.getByLabelText('Display label'), 'Main Telegram')
    await user.click(screen.getByRole('button', { name: 'Create & Open' }))
    expect((await screen.findAllByText('Main Telegram')).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Media' })).toBeInTheDocument()

    // Verify Media Capture modal loads image thumbnails, shows source URL, and toggles preview.
    vi.mocked(bridge.listCapturedMedia).mockResolvedValueOnce({
      ok: true,
      data: [
        {
          id: 'img-1',
          url: 'https://cdn.example.com/photo_42.jpg',
          kind: 'image',
          mimeType: 'image/jpeg',
          contentLength: 145000,
          filename: 'photo_42.jpg',
          capturedAt: Date.now() - 12_000,
          pageUrl: 'https://x.com/alice/status/12345'
        }
      ]
    })
    vi.mocked(bridge.getCapturedMediaPreview).mockResolvedValueOnce({
      ok: true,
      data: {
        available: true,
        dataUrl:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII='
      }
    })
    await user.click(screen.getByRole('button', { name: 'Media' }))
    expect(await screen.findByText('photo_42.jpg')).toBeInTheDocument()
    expect(await screen.findByText('x.com/alice/status/12345')).toBeInTheDocument()
    expect(bridge.getCapturedMediaPreview).toHaveBeenCalledTimes(1)
    const closeButtons = screen.getAllByRole('button', { name: 'Close' })
    await user.click(closeButtons[closeButtons.length - 1])

    // Open Security Settings -> Wipe Vault -> require typing WIPE.
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(screen.getByRole('button', { name: 'Wipe Vault' }))

    const confirmWipeBtn = await screen.findByRole('button', { name: 'Wipe & Start Over' })
    expect(confirmWipeBtn).toBeDisabled()
    await user.type(screen.getByLabelText('Type WIPE to confirm'), 'WIPE')
    expect(confirmWipeBtn).toBeEnabled()
    await user.click(confirmWipeBtn)

    expect(await screen.findByText('Create your encrypted Vault')).toBeInTheDocument()
  })

  it('locks immediately on Ctrl+Shift+L keyboard shortcut', async () => {
    const user = userEvent.setup()
    window.socialize = createMockBridge({
      status: 'unlocked',
      locale: 'en',
      settings: { locale: 'en', idleLockMinutes: 15, defaultNetworkRoute: { mode: 'system' } },
      profiles: [],
      activeProfileId: null
    })

    render(<App />)

    expect(await screen.findByText('Add or select an Account Profile')).toBeInTheDocument()
    await user.keyboard('{Control>}{Shift>}l{/Shift}{/Control}')
    expect(await screen.findByText('Vault is locked')).toBeInTheDocument()
  })

  it('shows in-app update alert banner, downloads update, and triggers install action', async () => {
    const user = userEvent.setup()
    const bridge = createMockBridge({
      status: 'unlocked',
      locale: 'en',
      settings: {
        locale: 'en',
        idleLockMinutes: 15,
        defaultNetworkRoute: { mode: 'system' },
        autoCheckUpdates: true
      },
      profiles: [],
      activeProfileId: null
    })
    bridge.getUpdateStatus = vi.fn(async () => ({
      ok: true as const,
      data: {
        state: 'available' as const,
        currentVersion: '0.1.0',
        latestVersion: '0.2.0',
        releaseUrl: 'https://github.com/mhdio64/socialize/releases/tag/v0.2.0',
        canInAppInstall: true
      }
    }))
    window.socialize = bridge

    render(<App />)

    expect(await screen.findByText('Update available: v0.2.0 on GitHub Releases.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download & Update' }))

    expect(await screen.findByRole('button', { name: 'Restart & Install' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Restart & Install' }))
    expect(bridge.installUpdate).toHaveBeenCalledTimes(1)
  })

  it('navigates back to Home overview with quick-resume account cards', async () => {
    const user = userEvent.setup()
    const bridge = createMockBridge({
      status: 'unlocked',
      locale: 'en',
      settings: { locale: 'en', idleLockMinutes: 15, defaultNetworkRoute: { mode: 'system' } },
      profiles: [
        {
          id: 'ig-1',
          platform: 'instagram',
          label: 'My Instagram',
          partitionId: 'persist:profile_ig1',
          order: 0,
          suspended: false,
          createdAt: 1,
          updatedAt: 1
        }
      ],
      activeProfileId: 'ig-1'
    })
    window.socialize = bridge

    render(<App />)

    const homeButton = await screen.findByRole('button', { name: 'Home' })
    await user.click(homeButton)

    expect(bridge.selectProfile).toHaveBeenCalledWith(null)
    expect(await screen.findByText('Your Accounts')).toBeInTheDocument()
    expect(screen.getAllByText('My Instagram').length).toBeGreaterThanOrEqual(2)
  })
})
