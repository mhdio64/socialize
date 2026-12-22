import { type FormEvent, useEffect, useState } from 'react'
import {
  RiCheckLine,
  RiEyeLine,
  RiEyeOffLine,
  RiFileCopyLine,
  RiGlobalLine,
  RiKey2Line,
  RiLockLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiTranslate2
} from '@remixicon/react'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { Checkbox } from '@/components/base/checkbox/checkbox'
import { Chip } from '@/components/base/badges/chip'
import { StatusDot } from '@/components/base/badges/status-dot'
import { Divider } from '@/components/base/divider/divider'
import { Spinner } from '@/components/base/spinner/spinner'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { cx } from '@/utils/cx'
import {
  type AppErrorCode,
  type AppStateSnapshot,
  type Locale,
  SUPPORTED_PLATFORMS
} from '@shared/types'
import { COPY, getPasswordStrength } from './lib/i18n'

function bcp47For(locale: Locale): string {
  return locale === 'fa' ? 'fa-IR' : 'en-US'
}

function applyDocumentDirection(locale: Locale): void {
  const dir = locale === 'fa' ? 'rtl' : 'ltr'
  document.documentElement.dir = dir
  document.documentElement.lang = locale
}

export default function App() {
  const [snapshot, setSnapshot] = useState<AppStateSnapshot | null>(null)
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false)
  const [copiedRecovery, setCopiedRecovery] = useState(false)

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [busy, setBusy] = useState(false)
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null)
  const [inlineError, setInlineError] = useState<string | null>(null)

  const locale: Locale = snapshot?.locale ?? 'fa'
  const t = COPY[locale]

  useEffect(() => {
    applyDocumentDirection(locale)
  }, [locale])

  useEffect(() => {
    let active = true
    window.socialize.getState().then((res) => {
      if (!active) return
      if (res.ok) {
        setSnapshot(res.data)
      } else {
        setErrorCode(res.error.code)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const resetInputs = () => {
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setErrorCode(null)
    setInlineError(null)
  }

  const handleToggleLocale = async () => {
    const next: Locale = locale === 'fa' ? 'en' : 'fa'
    const res = await window.socialize.setLocale(next)
    if (res.ok) {
      setSnapshot(res.data)
    }
  }

  const handleSetupSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setErrorCode(null)
    setInlineError(null)

    if (password.length < 8) {
      setInlineError(t.passwordTooShort)
      return
    }
    if (password !== confirmPassword) {
      setInlineError(t.passwordMismatch)
      return
    }

    setBusy(true)
    try {
      const res = await window.socialize.setupVault(password)
      if (res.ok) {
        setPassword('')
        setConfirmPassword('')
        setShowPassword(false)
        setRecoveryKey(res.data.recoveryKey)
        setRecoveryConfirmed(false)
        setSnapshot(res.data.state)
      } else {
        setErrorCode(res.error.code)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCopyRecovery = async () => {
    if (!recoveryKey) return
    try {
      await navigator.clipboard.writeText(recoveryKey)
      setCopiedRecovery(true)
      window.setTimeout(() => setCopiedRecovery(false), 1800)
    } catch {
      // Clipboard may be unavailable in headless test environments.
    }
  }

  const handleConfirmRecovery = async () => {
    if (!recoveryConfirmed) return
    setBusy(true)
    try {
      const res = await window.socialize.confirmRecoveryKey()
      if (res.ok) {
        setRecoveryKey(null)
        setRecoveryConfirmed(false)
        resetInputs()
        setSnapshot(res.data)
      } else {
        setErrorCode(res.error.code)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleUnlockSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setErrorCode(null)
    setInlineError(null)

    if (!password) return

    setBusy(true)
    try {
      const res = await window.socialize.unlockVault(password)
      if (res.ok) {
        resetInputs()
        setSnapshot(res.data)
      } else {
        setErrorCode(res.error.code)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleLock = async () => {
    const res = await window.socialize.lockVault()
    if (res.ok) {
      resetInputs()
      setSnapshot(res.data)
    }
  }

  const resolvedError = inlineError ?? (errorCode ? t.errors[errorCode] : null)
  const strength = getPasswordStrength(password)

  const toggleVisibilityButton = (
    <button
      type="button"
      onClick={() => setShowPassword((prev) => !prev)}
      aria-label={showPassword ? t.hidePassword : t.showPassword}
      className="flex items-center justify-center rounded-md p-1 text-foreground-icon-tertiary transition-colors hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
    >
      {showPassword ? (
        <RiEyeOffLine className="size-4" aria-hidden />
      ) : (
        <RiEyeLine className="size-4" aria-hidden />
      )}
    </button>
  )

  return (
    <DirectionProvider locale={bcp47For(locale)}>
      <div className="min-h-screen bg-background-full text-text-primary font-sans">
        {!snapshot ? (
          <div className="flex min-h-screen items-center justify-center">
            <Spinner className="text-accent-500" />
          </div>
        ) : snapshot.status === 'unlocked' ? (
          <div className="flex min-h-screen w-full p-4 gap-4">
            <aside className="flex w-72 shrink-0 flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-4 shadow-sidebar">
              <div className="flex items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-500/10 text-accent-600">
                    <RiShieldCheckLine className="size-5" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-headline-medium text-text-primary">{t.brandName}</p>
                    <div className="flex items-center gap-1.5">
                      <StatusDot color="green" />
                      <span className="truncate text-caption-1-medium text-text-tertiary">
                        {t.statusUnlocked}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <Divider className="my-2" />

              <div className="flex-1 py-2">
                <p className="px-2 pb-2 text-caption-1-semibold text-text-tertiary">
                  {t.sidebarAccountsHeading}
                </p>
                <div className="rounded-xl border border-dashed border-separator-border bg-background-secondary-default p-3">
                  <p className="text-body-2-regular text-text-secondary">{t.sidebarNoAccounts}</p>
                </div>
              </div>

              <Divider className="my-2" />

              <div className="flex flex-col gap-2 pt-1">
                <p className="px-2 text-caption-1-semibold text-text-tertiary">
                  {t.sidebarSettingsHeading}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  leadingIcon={RiTranslate2}
                  onClick={handleToggleLocale}
                  className="w-full justify-start"
                >
                  {t.switchToOtherLocale}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  leadingIcon={RiLockLine}
                  onClick={handleLock}
                  className="w-full justify-start"
                >
                  {t.lockNowButton}
                </Button>
              </div>
            </aside>

            <main className="flex flex-1 flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-8 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-2 max-w-2xl">
                  <Chip variant="caption" color="lime" className="w-fit gap-1.5">
                    <RiShieldKeyholeLine className="size-3.5" aria-hidden />
                    {t.statusLocalOnly}
                  </Chip>
                  <h1 className="text-title-1-medium text-text-primary">{t.welcomeTitle}</h1>
                  <p className="text-body-regular text-text-secondary">{t.welcomeSubtitle}</p>
                </div>
              </div>

              <Divider className="my-6" />

              <section className="flex flex-col gap-3">
                <h2 className="text-headline-medium text-text-primary">
                  {t.supportedPlatformsHeading}
                </h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {SUPPORTED_PLATFORMS.map((platform) => (
                    <div
                      key={platform.id}
                      className="flex items-center gap-3 rounded-xl border border-separator-border bg-background-secondary-default px-3.5 py-3"
                    >
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background-primary-default border border-border-button-default text-foreground-icon-secondary">
                        <RiGlobalLine className="size-4" aria-hidden />
                      </div>
                      <span className="truncate text-body-medium text-text-primary">
                        {locale === 'fa' ? platform.nameFa : platform.nameEn}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <p className="mt-auto pt-8 text-body-2-regular text-text-tertiary">
                {t.nextStepHint}
              </p>
            </main>
          </div>
        ) : (
          <div className="flex min-h-screen flex-col items-center justify-center p-6">
            <div className="w-full max-w-md rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-card">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-accent-500/10 text-accent-600">
                    {snapshot.status === 'awaiting_recovery_confirmation' ? (
                      <RiKey2Line className="size-5" aria-hidden />
                    ) : (
                      <RiLockLine className="size-5" aria-hidden />
                    )}
                  </div>
                  <div>
                    <p className="text-headline-medium text-text-primary">{t.brandName}</p>
                    <p className="text-caption-1-medium text-text-tertiary">{t.statusLocalOnly}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  leadingIcon={RiTranslate2}
                  onClick={handleToggleLocale}
                >
                  {t.switchToOtherLocale}
                </Button>
              </div>

              {snapshot.status === 'uninitialized' && (
                <form onSubmit={handleSetupSubmit} className="flex flex-col gap-4" noValidate>
                  <div className="flex flex-col gap-1">
                    <h1 className="text-title-2-medium text-text-primary">{t.onboardingTitle}</h1>
                    <p className="text-body-2-regular text-text-secondary">
                      {t.onboardingSubtitle}
                    </p>
                  </div>

                  <Input
                    label={t.masterPasswordLabel}
                    placeholder={t.masterPasswordPlaceholder}
                    type={showPassword ? 'text' : 'password'}
                    inputDir="ltr"
                    autoFocus
                    value={password}
                    onChange={(value) => {
                      setPassword(value)
                      if (inlineError || errorCode) {
                        setInlineError(null)
                        setErrorCode(null)
                      }
                    }}
                    leadingIcon={RiLockLine}
                    trailingAddon={toggleVisibilityButton}
                    hint={t.passwordHint}
                  />

                  {password.length > 0 && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-caption-1-medium text-text-tertiary">
                        {t.passwordStrengthLabel}
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="flex gap-1">
                          {[0, 1, 2].map((index) => (
                            <span
                              key={index}
                              className={cx(
                                'h-1.5 w-7 rounded-full transition-colors',
                                strength === 'weak' && index === 0 && 'bg-status-rose-text',
                                strength === 'fair' && index <= 1 && 'bg-status-yellow-text',
                                strength === 'strong' && 'bg-status-lime-text',
                                ((strength === 'weak' && index > 0) ||
                                  (strength === 'fair' && index > 1)) &&
                                  'bg-background-tertiary-default'
                              )}
                            />
                          ))}
                        </div>
                        <span className="text-caption-1-semibold text-text-secondary">
                          {strength === 'strong'
                            ? t.strengthStrong
                            : strength === 'fair'
                              ? t.strengthFair
                              : t.strengthWeak}
                        </span>
                      </div>
                    </div>
                  )}

                  <Input
                    label={t.confirmPasswordLabel}
                    placeholder={t.confirmPasswordPlaceholder}
                    type={showPassword ? 'text' : 'password'}
                    inputDir="ltr"
                    value={confirmPassword}
                    onChange={(value) => {
                      setConfirmPassword(value)
                      if (inlineError || errorCode) {
                        setInlineError(null)
                        setErrorCode(null)
                      }
                    }}
                    leadingIcon={RiShieldCheckLine}
                    isInvalid={Boolean(resolvedError)}
                    errorMessage={resolvedError ?? undefined}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={busy}
                    className="w-full mt-2"
                  >
                    {busy ? t.creatingVault : t.createVaultButton}
                  </Button>
                </form>
              )}

              {snapshot.status === 'awaiting_recovery_confirmation' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <h1 className="text-title-2-medium text-text-primary">{t.recoveryTitle}</h1>
                    <p className="text-body-2-regular text-text-secondary">{t.recoverySubtitle}</p>
                  </div>

                  <div
                    dir="ltr"
                    className="rounded-xl border border-border-button-default bg-background-secondary-default p-4 text-center font-mono text-body-medium text-text-primary select-all tracking-wider"
                  >
                    {recoveryKey}
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    leadingIcon={copiedRecovery ? RiCheckLine : RiFileCopyLine}
                    onClick={handleCopyRecovery}
                    className="w-full"
                  >
                    {copiedRecovery ? t.copied : t.copyRecoveryKey}
                  </Button>

                  <div className="rounded-xl border border-separator-border bg-status-yellow-background/40 p-3">
                    <p className="text-body-2-regular text-text-secondary">{t.recoveryWarning}</p>
                  </div>

                  <Checkbox
                    isSelected={recoveryConfirmed}
                    onChange={setRecoveryConfirmed}
                  >
                    {t.recoveryConfirmCheckbox}
                  </Checkbox>

                  {resolvedError && (
                    <p className="text-body-2-medium text-text-error-primary" role="alert">
                      {resolvedError}
                    </p>
                  )}

                  <Button
                    type="button"
                    variant="primary"
                    disabled={!recoveryConfirmed || busy}
                    onClick={handleConfirmRecovery}
                    className="w-full"
                  >
                    {t.finishSetupButton}
                  </Button>
                </div>
              )}

              {snapshot.status === 'locked' && (
                <form onSubmit={handleUnlockSubmit} className="flex flex-col gap-4" noValidate>
                  <div className="flex flex-col gap-1">
                    <h1 className="text-title-2-medium text-text-primary">{t.lockScreenTitle}</h1>
                    <p className="text-body-2-regular text-text-secondary">
                      {t.lockScreenSubtitle}
                    </p>
                  </div>

                  <Input
                    label={t.masterPasswordLabel}
                    placeholder={t.masterPasswordPlaceholder}
                    type={showPassword ? 'text' : 'password'}
                    inputDir="ltr"
                    autoFocus
                    value={password}
                    onChange={(value) => {
                      setPassword(value)
                      if (errorCode || inlineError) {
                        setErrorCode(null)
                        setInlineError(null)
                      }
                    }}
                    leadingIcon={RiLockLine}
                    trailingAddon={toggleVisibilityButton}
                    isInvalid={Boolean(resolvedError)}
                    errorMessage={resolvedError ?? undefined}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={busy || password.length === 0}
                    className="w-full mt-1"
                  >
                    {busy ? t.unlocking : t.unlockButton}
                  </Button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </DirectionProvider>
  )
}
