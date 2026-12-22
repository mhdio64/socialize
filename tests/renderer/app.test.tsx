import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppStateSnapshot, Locale, SocializeBridge } from '@shared/types'
import App from '../../src/renderer/src/App'

function createMockBridge(initial: AppStateSnapshot): SocializeBridge {
  let state: AppStateSnapshot = { ...initial }
  return {
    getState: vi.fn(async () => ({ ok: true as const, data: state })),
    setupVault: vi.fn(async () => {
      state = { status: 'awaiting_recovery_confirmation', locale: state.locale }
      return {
        ok: true as const,
        data: {
          recoveryKey: 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX-YZ23-4567',
          state
        }
      }
    }),
    confirmRecoveryKey: vi.fn(async () => {
      state = {
        status: 'unlocked',
        locale: state.locale,
        settings: { locale: state.locale, idleLockMinutes: 15 }
      }
      return { ok: true as const, data: state }
    }),
    unlockVault: vi.fn(async (password: string) => {
      if (password !== 'CorrectPassword123') {
        return {
          ok: false as const,
          error: { code: 'INVALID_CREDENTIALS' as const, message: 'Invalid Master Password' }
        }
      }
      state = {
        status: 'unlocked',
        locale: state.locale,
        settings: { locale: state.locale, idleLockMinutes: 15 }
      }
      return { ok: true as const, data: state }
    }),
    lockVault: vi.fn(async () => {
      state = { status: 'locked', locale: state.locale }
      return { ok: true as const, data: state }
    }),
    setLocale: vi.fn(async (locale: Locale) => {
      state =
        state.status === 'unlocked'
          ? {
              ...state,
              locale,
              settings: { locale, idleLockMinutes: 15 }
            }
          : { ...state, locale }
      return { ok: true as const, data: state }
    })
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

    expect(await screen.findByText('ساخت Vault امن')).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('fa')

    await user.type(screen.getByLabelText('Master Password'), 'CorrectPassword123')
    await user.type(screen.getByLabelText('تکرار Master Password'), 'CorrectPassword123')
    await user.click(screen.getByRole('button', { name: 'ایجاد Vault و تولید Recovery Key' }))

    expect(await screen.findByText('ABCD-EFGH-IJKL-MNOP-QRST-UVWX-YZ23-4567')).toBeInTheDocument()

    const finishButton = screen.getByRole('button', { name: 'تایید و ورود به اپ' })
    expect(finishButton).toBeDisabled()

    await user.click(screen.getByRole('checkbox'))
    expect(finishButton).toBeEnabled()
    await user.click(finishButton)

    expect(await screen.findByText('Vault شما آماده و رمزنگاری شده است')).toBeInTheDocument()
  })

  it('shows generic error on wrong password, unlocks on correct password, and toggles RTL/LTR', async () => {
    const user = userEvent.setup()
    window.socialize = createMockBridge({ status: 'locked', locale: 'en' })

    render(<App />)

    expect(await screen.findByText('Vault is locked')).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')

    await user.type(screen.getByLabelText('Master Password'), 'WrongPass')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))

    expect(await screen.findByText('Incorrect Master Password.')).toBeInTheDocument()

    const input = screen.getByLabelText('Master Password')
    await user.clear(input)
    await user.type(input, 'CorrectPassword123')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))

    expect(await screen.findByText('Your Vault is initialized and encrypted')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'فارسی' }))
    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl')
      expect(document.documentElement.lang).toBe('fa')
    })

    await user.click(screen.getByRole('button', { name: 'قفل کردن' }))
    expect(await screen.findByText('اپ قفل است')).toBeInTheDocument()
  })
})
