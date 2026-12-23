import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import {
  RiAddLine,
  RiAlertLine,
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiArrowUpSLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiEditLine,
  RiEyeLine,
  RiEyeOffLine,
  RiFileCopyLine,
  RiHome5Line,
  RiKey2Line,
  RiLockLine,
  RiMoonLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
  RiRefreshLine,
  RiSettings3Line,
  RiShieldCheckLine,
  RiSunLine,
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
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { cx } from '@/utils/cx'
import {
  type AccountProfile,
  type AppErrorCode,
  type AppStateSnapshot,
  type Locale,
  type NetworkRoute,
  type NetworkTestResult,
  type PermissionKind,
  type PlatformId,
  SUPPORTED_PLATFORMS,
  type TelegramClientVariant,
  type UpdateStatus
} from '@shared/types'
import { COPY, formatUpdateProgressMeta, getPasswordStrength } from './lib/i18n'
import appIconUrl from './assets/app-icon.png'
import { PlatformBadge } from './components/socialize/profile-icon'
import {
  DeleteProfileDialog,
  ProfileFormModal,
  SecuritySettingsModal,
  WipeVaultDialog
} from './components/socialize/dialogs'
import { MediaCaptureModal } from './components/socialize/media-capture-modal'

type LockMode = 'unlock' | 'recovery'
type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'socialize:theme'

function bcp47For(locale: Locale): string {
  return locale === 'fa' ? 'fa-IR' : 'en-US'
}

function applyDocumentDirection(locale: Locale): void {
  const dir = locale === 'fa' ? 'rtl' : 'ltr'
  document.documentElement.dir = dir
  document.documentElement.lang = locale
}

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore storage access failures.
  }
  return 'light'
}

function applyTheme(mode: ThemeMode): void {
  document.documentElement.classList.toggle('dark', mode === 'dark')
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // Ignore storage access failures.
  }
}

export default function App() {
  const [snapshot, setSnapshot] = useState<AppStateSnapshot | null>(null)
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme())
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [recoveryIsRotated, setRecoveryIsRotated] = useState(false)
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false)
  const [copiedRecovery, setCopiedRecovery] = useState(false)

  const [lockMode, setLockMode] = useState<LockMode>('unlock')
  const [recoveryInput, setRecoveryInput] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [busy, setBusy] = useState(false)
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null)
  const [inlineError, setInlineError] = useState<string | null>(null)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [defaultAddPlatform, setDefaultAddPlatform] = useState<PlatformId>('telegram')
  const [editingProfile, setEditingProfile] = useState<AccountProfile | null>(null)
  const [deletingProfile, setDeletingProfile] = useState<AccountProfile | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [wipeOpen, setWipeOpen] = useState(false)
  const [mediaModalProfileId, setMediaModalProfileId] = useState<string | null>(null)
  const [mediaCounts, setMediaCounts] = useState<Record<string, number>>({})
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({
    state: 'idle',
    currentVersion: '0.1.0'
  })
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(null)

  const stageRef = useRef<HTMLDivElement>(null)
  const sidebarFade = useScrollFade()

  const locale: Locale = snapshot?.locale ?? 'fa'
  const t = COPY[locale]

  const profiles = snapshot?.profiles ?? []
  const activeProfileId = snapshot?.activeProfileId ?? null
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null

  const anyOverlayOpen =
    addModalOpen ||
    Boolean(editingProfile) ||
    Boolean(deletingProfile) ||
    Boolean(mediaModalProfileId) ||
    settingsOpen ||
    wipeOpen

  useEffect(() => {
    applyDocumentDirection(locale)
  }, [locale])

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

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
    const unsubscribe = window.socialize.onStateChanged((nextSnapshot) => {
      if (!active) return
      if (nextSnapshot.status === 'locked' || nextSnapshot.status === 'uninitialized') {
        setAddModalOpen(false)
        setEditingProfile(null)
        setDeletingProfile(null)
        setSettingsOpen(false)
        setWipeOpen(false)
        setMediaModalProfileId(null)
        setMediaCounts({})
        setUnreadCounts({})
        setLockMode('unlock')
      }
      setSnapshot(nextSnapshot)
    })
    const unsubscribeBadges = window.socialize.onBadgesChanged((counts) => {
      if (!active) return
      setUnreadCounts(counts)
    })
    const unsubscribeUpdates = window.socialize.onUpdateStatus((status) => {
      if (!active) return
      setUpdateStatus(status)
    })
    const unsubscribeMediaCounts = window.socialize.onMediaCountChanged((counts) => {
      if (!active) return
      setMediaCounts(counts)
    })
    const unsubscribeOpenMedia = window.socialize.onOpenMediaCapture((profileId) => {
      if (!active) return
      setMediaModalProfileId(profileId)
    })
    void window.socialize.getUpdateStatus().then((res) => {
      if (active && res.ok) setUpdateStatus(res.data)
    })
    return () => {
      active = false
      unsubscribe()
      unsubscribeBadges()
      unsubscribeUpdates()
      unsubscribeMediaCounts()
      unsubscribeOpenMedia()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (snapshot?.status !== 'unlocked') return
      const isModifier = event.ctrlKey || event.metaKey
      if (isModifier && event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault()
        void window.socialize.lockVault().then((res) => {
          if (res.ok) {
            setAddModalOpen(false)
            setEditingProfile(null)
            setDeletingProfile(null)
            setSettingsOpen(false)
            setWipeOpen(false)
            setMediaModalProfileId(null)
            setMediaCounts({})
            setLockMode('unlock')
            setPassword('')
            setConfirmPassword('')
            setRecoveryInput('')
            setShowPassword(false)
            setErrorCode(null)
            setInlineError(null)
            setSnapshot(res.data)
          }
        })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [snapshot?.status])

  const syncViewBounds = useCallback(() => {
    const isVisible =
      snapshot?.status === 'unlocked' &&
      Boolean(activeProfile && !activeProfile.suspended) &&
      !anyOverlayOpen

    const el = stageRef.current
    if (!isVisible || !el) {
      void window.socialize.setViewBounds({ x: 0, y: 0, width: 0, height: 0, visible: false })
      return
    }

    const rect = el.getBoundingClientRect()
    void window.socialize.setViewBounds({
      x: Math.max(0, Math.round(rect.x)),
      y: Math.max(0, Math.round(rect.y)),
      width: Math.max(0, Math.round(rect.width)),
      height: Math.max(0, Math.round(rect.height)),
      visible: rect.width > 0 && rect.height > 0
    })
  }, [snapshot?.status, activeProfile, anyOverlayOpen])

  useEffect(() => {
    syncViewBounds()
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => syncViewBounds())
    observer.observe(el)
    window.addEventListener('resize', syncViewBounds)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncViewBounds)
    }
  }, [syncViewBounds])

  const resetInputs = () => {
    setPassword('')
    setConfirmPassword('')
    setRecoveryInput('')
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

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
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
        resetInputs()
        setRecoveryIsRotated(false)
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

  const handleRecoveryResetSubmit = async (event: FormEvent) => {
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
      const res = await window.socialize.resetPasswordWithRecovery(recoveryInput, password)
      if (res.ok) {
        resetInputs()
        setLockMode('unlock')
        setRecoveryIsRotated(true)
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
        setRecoveryIsRotated(false)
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
      setAddModalOpen(false)
      setEditingProfile(null)
      setDeletingProfile(null)
      setSettingsOpen(false)
      setWipeOpen(false)
      setLockMode('unlock')
      resetInputs()
      setSnapshot(res.data)
    }
  }

  const handleChangePassword = async (
    currentPassword: string,
    newMasterPassword: string
  ): Promise<AppErrorCode | null> => {
    const res = await window.socialize.changeMasterPassword(currentPassword, newMasterPassword)
    if (res.ok) {
      setSnapshot(res.data)
      return null
    }
    return res.error.code
  }

  const handleToggleQuickUnlock = async (enable: boolean): Promise<AppErrorCode | null> => {
    const res = enable
      ? await window.socialize.enableQuickUnlock()
      : await window.socialize.disableQuickUnlock()
    if (res.ok) {
      setSnapshot(res.data)
      return null
    }
    return res.error.code
  }

  const handleQuickUnlock = async () => {
    setErrorCode(null)
    setInlineError(null)
    setBusy(true)
    try {
      const res = await window.socialize.unlockWithQuickUnlock()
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

  const handleUpdateIdleLock = async (idleLockMinutes: number) => {
    const res = await window.socialize.updateSettings({ idleLockMinutes })
    if (res.ok) setSnapshot(res.data)
  }

  const handleUpdateNotificationPrivacy = async (notificationPrivacyMode: boolean) => {
    const res = await window.socialize.updateSettings({ notificationPrivacyMode })
    if (res.ok) setSnapshot(res.data)
  }

  const handleUpdateAutoCheckUpdates = async (autoCheckUpdates: boolean) => {
    const res = await window.socialize.updateSettings({ autoCheckUpdates })
    if (res.ok) setSnapshot(res.data)
  }

  const handleDownloadUpdate = async () => {
    const res = await window.socialize.downloadUpdate()
    if (res.ok) setUpdateStatus(res.data)
  }

  const handleInstallUpdate = async () => {
    await window.socialize.installUpdate()
  }

  const handleOpenUpdateRelease = async () => {
    await window.socialize.openUpdateRelease()
  }

  const handleExportBackup = async (passphrase: string, includeSessions: boolean) => {
    const res = await window.socialize.exportBackup(passphrase, includeSessions)
    if (res.ok) return { ok: true as const, data: res.data }
    return { ok: false as const, code: res.error.code }
  }

  const handleImportBackup = async (passphrase: string) => {
    const res = await window.socialize.importBackup(passphrase)
    if (res.ok) {
      if (res.data.state) setSnapshot(res.data.state)
      return { ok: true as const, data: res.data }
    }
    return { ok: false as const, code: res.error.code }
  }

  const handleCheckForUpdates = async () => {
    const res = await window.socialize.checkForUpdates()
    return res.ok ? res.data : null
  }

  const handleUpdateDefaultRoute = async (
    defaultNetworkRoute: NetworkRoute
  ): Promise<AppErrorCode | null> => {
    const res = await window.socialize.updateSettings({ defaultNetworkRoute })
    if (res.ok) {
      setSnapshot(res.data)
      return null
    }
    return res.error.code
  }

  const handleTestRoute = async (route: NetworkRoute): Promise<NetworkTestResult | null> => {
    const res = await window.socialize.testNetworkRoute(route)
    return res.ok ? res.data : null
  }

  const handleWipeVault = async () => {
    const res = await window.socialize.wipeVault('WIPE')
    if (res.ok) {
      setSettingsOpen(false)
      setWipeOpen(false)
      setRecoveryKey(null)
      setRecoveryConfirmed(false)
      setLockMode('unlock')
      resetInputs()
      setSnapshot(res.data)
    }
  }

  const handleCreateProfile = async (payload: {
    platform: PlatformId
    label: string
    telegramVariant?: TelegramClientVariant
    networkRoute?: NetworkRoute | null
    localeOverride?: string | null
    timezoneOverride?: string | null
  }): Promise<AppErrorCode | null> => {
    const res = await window.socialize.createProfile({
      platform: payload.platform,
      label: payload.label,
      ...(payload.telegramVariant ? { telegramVariant: payload.telegramVariant } : {}),
      ...(payload.networkRoute ? { networkRoute: payload.networkRoute } : {}),
      ...(payload.localeOverride ? { localeOverride: payload.localeOverride } : {}),
      ...(payload.timezoneOverride ? { timezoneOverride: payload.timezoneOverride } : {})
    })
    if (res.ok) {
      setSnapshot(res.data)
      return null
    }
    return res.error.code
  }

  const handleUpdateProfile = async (payload: {
    platform: PlatformId
    label: string
    telegramVariant?: TelegramClientVariant
    networkRoute?: NetworkRoute | null
    localeOverride?: string | null
    timezoneOverride?: string | null
  }): Promise<AppErrorCode | null> => {
    if (!editingProfile) return null
    const res = await window.socialize.updateProfile({
      id: editingProfile.id,
      label: payload.label,
      ...(editingProfile.platform === 'telegram'
        ? { telegramVariant: payload.telegramVariant }
        : {}),
      networkRoute: payload.networkRoute ?? null,
      localeOverride: payload.localeOverride ?? null,
      timezoneOverride: payload.timezoneOverride ?? null
    })
    if (res.ok) {
      setSnapshot(res.data)
      return null
    }
    return res.error.code
  }

  const handleMoveProfile = async (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= profiles.length) return
    const nextOrder = profiles.map((p) => p.id)
    const [moved] = nextOrder.splice(index, 1)
    nextOrder.splice(target, 0, moved)
    const res = await window.socialize.reorderProfiles(nextOrder)
    if (res.ok) setSnapshot(res.data)
  }

  const handleSelectProfile = async (id: string | null) => {
    const res = await window.socialize.selectProfile(id)
    if (res.ok) setSnapshot(res.data)
  }

  const handleToggleSuspended = async (profile: AccountProfile) => {
    const res = await window.socialize.setProfileSuspended(profile.id, !profile.suspended)
    if (res.ok) setSnapshot(res.data)
  }

  const handleDeleteProfile = async (id: string) => {
    const res = await window.socialize.deleteProfile(id)
    if (res.ok) setSnapshot(res.data)
  }

  const handleRevokePermission = async (profileId: string, permission: PermissionKind) => {
    const res = await window.socialize.setProfilePermission(profileId, permission, null)
    if (res.ok) {
      setSnapshot(res.data)
      const updated = res.data.profiles?.find((p) => p.id === profileId) ?? null
      setEditingProfile(updated)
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

  const sidebarActionClass =
    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-body-2-medium text-text-secondary transition-colors hover:bg-background-secondary-hover hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer'

  return (
    <DirectionProvider locale={bcp47For(locale)}>
      <div className="h-screen overflow-hidden bg-background-secondary-default text-text-primary font-sans">
        {!snapshot ? (
          <div className="flex h-full items-center justify-center">
            <Spinner className="text-accent-500" />
          </div>
        ) : snapshot.status === 'unlocked' ? (
          <div className="flex h-full w-full p-3.5 gap-3.5">
            <aside className="flex w-72 shrink-0 flex-col rounded-3xl border border-separator-border bg-background-primary-default p-3.5 shadow-sidebar">
              <div className="flex items-center justify-between gap-2 px-1 pb-3">
                <button
                  type="button"
                  onClick={() => void handleSelectProfile(null)}
                  className="flex items-center gap-2.5 min-w-0 rounded-xl text-start transition-opacity hover:opacity-85 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                >
                  <img
                    src={appIconUrl}
                    alt=""
                    aria-hidden
                    draggable={false}
                    className="size-9 shrink-0 object-contain select-none"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-headline-medium text-text-primary">{t.brandName}</p>
                    <div className="flex items-center gap-1.5">
                      <StatusDot color="green" />
                      <span className="truncate text-caption-1-medium text-text-tertiary">
                        {t.statusUnlocked}
                      </span>
                    </div>
                  </div>
                </button>
                <Button
                  type="button"
                  variant="primary"
                  size="small"
                  iconOnly
                  leadingIcon={RiAddLine}
                  aria-label={t.addAccountButton}
                  onClick={() => {
                    setDefaultAddPlatform('telegram')
                    setAddModalOpen(true)
                  }}
                />
              </div>

              <Divider className="my-1.5" />

              <button
                type="button"
                aria-current={!activeProfile ? 'page' : undefined}
                onClick={() => void handleSelectProfile(null)}
                className={cx(
                  'mt-1.5 mb-1.5 flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-start text-body-2-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer',
                  !activeProfile
                    ? 'border-accent-500/40 bg-accent-500/10 text-text-primary'
                    : 'border-transparent text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary'
                )}
              >
                <RiHome5Line className="size-4 shrink-0" aria-hidden />
                <span>{t.homeButton}</span>
              </button>

              <div className="flex items-center justify-between px-2 pb-1.5 pt-2">
                <p className="text-caption-1-semibold text-text-tertiary">
                  {t.sidebarAccountsHeading}
                </p>
                {profiles.length > 0 && (
                  <Chip variant="caption" color="soft" className="px-1.5 py-0">
                    {profiles.length}
                  </Chip>
                )}
              </div>

              <div className="relative min-h-0 flex-1">
                <div
                  onScroll={sidebarFade.onScroll}
                  className="flex h-full flex-col gap-1.5 overflow-y-auto px-0.5 pb-2"
                >
                  {profiles.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-separator-border bg-background-secondary-default p-3.5 text-center">
                      <p className="text-body-2-regular text-text-secondary mb-3">
                        {t.sidebarNoAccounts}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="small"
                        leadingIcon={RiAddLine}
                        className="w-full"
                        onClick={() => {
                          setDefaultAddPlatform('telegram')
                          setAddModalOpen(true)
                        }}
                      >
                        {t.addAccountButton}
                      </Button>
                    </div>
                  ) : (
                    profiles.map((profile, index) => {
                      const isActive = activeProfileId === profile.id
                      const platformMeta = SUPPORTED_PLATFORMS.find((p) => p.id === profile.platform)
                      return (
                        <div
                          key={profile.id}
                          className={cx(
                            'group flex flex-col gap-1 rounded-2xl border p-2 transition-colors',
                            isActive
                              ? 'border-accent-500/40 bg-accent-500/10'
                              : 'border-transparent hover:bg-background-secondary-default'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectProfile(profile.id)}
                            className="flex min-w-0 w-full items-center gap-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring rounded-xl cursor-pointer"
                          >
                            <PlatformBadge platform={profile.platform} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center justify-between gap-1.5">
                                <span className="block truncate text-body-2-medium text-text-primary">
                                  {profile.label}
                                </span>
                                {(unreadCounts[profile.id] ?? 0) > 0 && (
                                  <Chip
                                    variant="caption"
                                    color="blue"
                                    className="py-0 px-1.5 shrink-0"
                                  >
                                    {unreadCounts[profile.id]}
                                  </Chip>
                                )}
                              </span>
                              <span className="flex flex-wrap items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                                <span className="truncate">
                                  {locale === 'fa' ? platformMeta?.nameFa : platformMeta?.nameEn}
                                </span>
                                {profile.platform === 'telegram' && (
                                  <bdi dir="ltr">
                                    · {(profile.telegramVariant ?? 'webk').toUpperCase()}
                                  </bdi>
                                )}
                                {profile.networkRoute && (
                                  <Chip
                                    variant="caption"
                                    color={profile.networkRoute.mode === 'proxy' ? 'blue' : 'soft'}
                                    className="py-0 px-1"
                                  >
                                    {profile.networkRoute.mode === 'proxy'
                                      ? t.routeChipProxy
                                      : profile.networkRoute.mode === 'direct'
                                        ? t.routeChipDirect
                                        : t.routeChipSystem}
                                  </Chip>
                                )}
                                {profile.suspended && (
                                  <Chip variant="caption" color="yellow" className="py-0 px-1">
                                    {t.suspendedBadge}
                                  </Chip>
                                )}
                              </span>
                            </span>
                          </button>

                          <div
                            className={cx(
                              'flex items-center justify-end gap-0.5 pt-0.5 transition-opacity',
                              isActive
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                            )}
                          >
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              iconOnly
                              leadingIcon={RiArrowUpSLine}
                              aria-label={t.moveUpAria}
                              disabled={index === 0}
                              onClick={() => handleMoveProfile(index, -1)}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              iconOnly
                              leadingIcon={RiArrowDownSLine}
                              aria-label={t.moveDownAria}
                              disabled={index === profiles.length - 1}
                              onClick={() => handleMoveProfile(index, 1)}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              iconOnly
                              leadingIcon={profile.suspended ? RiPlayCircleLine : RiPauseCircleLine}
                              aria-label={
                                profile.suspended ? t.resumeProfileAria : t.suspendProfileAria
                              }
                              onClick={() => handleToggleSuspended(profile)}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              iconOnly
                              leadingIcon={RiEditLine}
                              aria-label={t.editProfileAria}
                              onClick={() => setEditingProfile(profile)}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              iconOnly
                              leadingIcon={RiDeleteBinLine}
                              aria-label={t.deleteProfileAria}
                              onClick={() => setDeletingProfile(profile)}
                            />
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
                <ScrollFade progress={sidebarFade.progress} />
              </div>

              <Divider className="my-1.5" />

              <div className="flex flex-col gap-0.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className={sidebarActionClass}
                >
                  <RiSettings3Line className="size-4 text-foreground-icon-tertiary shrink-0" aria-hidden />
                  <span>{t.settingsButton}</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleToggleLocale}
                    className={cx(sidebarActionClass, 'flex-1')}
                  >
                    <RiTranslate2 className="size-4 text-foreground-icon-tertiary shrink-0" aria-hidden />
                    <span>{t.switchToOtherLocale}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleTheme}
                    aria-label={theme === 'light' ? t.themeToDark : t.themeToLight}
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl text-foreground-icon-tertiary transition-colors hover:bg-background-secondary-hover hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                  >
                    {theme === 'light' ? (
                      <RiMoonLine className="size-4" aria-hidden />
                    ) : (
                      <RiSunLine className="size-4" aria-hidden />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleLock}
                  className={cx(sidebarActionClass, 'justify-between')}
                >
                  <span className="flex items-center gap-2.5">
                    <RiLockLine className="size-4 text-foreground-icon-tertiary shrink-0" aria-hidden />
                    <span>{t.lockNowButton}</span>
                  </span>
                  <kbd
                    dir="ltr"
                    aria-hidden
                    className="rounded-md border border-separator-border bg-background-secondary-default px-1.5 py-0.5 font-mono text-[10px] text-text-tertiary"
                  >
                    ⌃⇧L
                  </kbd>
                </button>
              </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col gap-3">
              {(updateStatus.state === 'downloading' ||
                updateStatus.state === 'downloaded' ||
                (updateStatus.state === 'available' &&
                  dismissedUpdateVersion !== updateStatus.latestVersion)) && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-2.5 shadow-xs"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-body-2-medium text-text-primary">
                      {updateStatus.state === 'available'
                        ? t.updateAvailableLabel(updateStatus.latestVersion)
                        : updateStatus.state === 'downloading'
                          ? t.downloadingUpdateLabel(updateStatus.percent)
                          : `${t.updateReadyLabel(updateStatus.latestVersion)} ${t.updateVaultLockNotice}`}
                    </p>
                    {updateStatus.state === 'downloading' && (() => {
                      const meta = formatUpdateProgressMeta(updateStatus)
                      return (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="h-1.5 w-48 overflow-hidden rounded-full bg-background-primary-default">
                            <div
                              className="h-full rounded-full bg-accent-500 transition-[width] duration-200"
                              style={{ width: `${updateStatus.percent}%` }}
                            />
                          </div>
                          {meta && (
                            <bdi dir="ltr" className="text-caption-1-medium tabular-nums text-text-secondary">
                              {meta}
                            </bdi>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {updateStatus.state === 'available' && (
                      <>
                        <Button
                          type="button"
                          variant="primary"
                          size="xs"
                          onClick={() =>
                            void (updateStatus.canInAppInstall
                              ? handleDownloadUpdate()
                              : handleOpenUpdateRelease())
                          }
                        >
                          {updateStatus.canInAppInstall
                            ? t.downloadUpdateButton
                            : t.openReleaseButton}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => setDismissedUpdateVersion(updateStatus.latestVersion)}
                        >
                          {t.dismissButton}
                        </Button>
                      </>
                    )}
                    {updateStatus.state === 'downloaded' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        onClick={() => void handleInstallUpdate()}
                      >
                        {t.restartAndInstallButton}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-separator-border bg-background-primary-default shadow-card">
                {activeProfile && !activeProfile.suspended && (
                  <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-separator-border bg-background-primary-default px-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <PlatformBadge platform={activeProfile.platform} size="sm" />
                      <span className="truncate text-body-2-medium text-text-primary">
                        {activeProfile.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={t.navBackAria}
                        title={t.navBackAria}
                        onClick={() => void window.socialize.navigateProfile(activeProfile.id, 'back')}
                        className="flex size-8 items-center justify-center rounded-lg text-foreground-icon-secondary transition-colors hover:bg-background-secondary-hover hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                      >
                        <RiArrowRightSLine className="size-4.5 ltr:rotate-180" aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t.navForwardAria}
                        title={t.navForwardAria}
                        onClick={() => void window.socialize.navigateProfile(activeProfile.id, 'forward')}
                        className="flex size-8 items-center justify-center rounded-lg text-foreground-icon-secondary transition-colors hover:bg-background-secondary-hover hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                      >
                        <RiArrowLeftSLine className="size-4.5 ltr:rotate-180" aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t.navReloadAria}
                        title={t.navReloadAria}
                        onClick={() => void window.socialize.navigateProfile(activeProfile.id, 'reload')}
                        className="flex size-8 items-center justify-center rounded-lg text-foreground-icon-secondary transition-colors hover:bg-background-secondary-hover hover:text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                      >
                        <RiRefreshLine className="size-4" aria-hidden />
                      </button>
                      <div className="mx-1 h-4 w-px bg-separator-border" aria-hidden />
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        leadingIcon={RiFileCopyLine}
                        onClick={() => void window.socialize.copyProfileSelection(activeProfile.id)}
                      >
                        {t.copySelectionButton}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        leadingIcon={RiDownload2Line}
                        onClick={() => setMediaModalProfileId(activeProfile.id)}
                      >
                        <span>{t.pageMediaButton}</span>
                        {(mediaCounts[activeProfile.id] ?? 0) > 0 && (
                          <Chip variant="caption" color="blue" className="ms-1 px-1.5 py-0">
                            {mediaCounts[activeProfile.id]}
                          </Chip>
                        )}
                      </Button>
                    </div>
                  </div>
                )}
                {activeProfile && activeProfile.suspended ? (
                  <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-status-yellow-background text-status-yellow-text">
                      <RiPauseCircleLine className="size-6" aria-hidden />
                    </div>
                    <h1 className="text-title-2-medium text-text-primary">{t.suspendedViewTitle}</h1>
                    <p className="max-w-md text-body-regular text-text-secondary">
                      {t.suspendedViewSubtitle}
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      leadingIcon={RiPlayCircleLine}
                      onClick={() => handleToggleSuspended(activeProfile)}
                    >
                      {t.resumeNowButton}
                    </Button>
                  </div>
                ) : !activeProfile ? (
                  <div className="flex h-full flex-col p-8 overflow-y-auto">
                    <div className="flex flex-col gap-2 max-w-2xl">
                      <h1 className="text-title-1-medium text-text-primary">
                        {profiles.length > 0 ? t.homeTitle : t.welcomeTitle}
                      </h1>
                      <p className="text-body-regular text-text-secondary">
                        {profiles.length > 0 ? t.homeSubtitle : t.welcomeSubtitle}
                      </p>
                    </div>

                    {profiles.length > 0 && (
                      <>
                        <Divider className="my-6" />
                        <section className="flex flex-col gap-3">
                          <div className="flex items-center gap-2">
                            <h2 className="text-headline-medium text-text-primary">
                              {t.yourAccountsHeading}
                            </h2>
                            <Chip variant="caption" color="soft" className="px-2 py-0.5">
                              {profiles.length}
                            </Chip>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {profiles.map((profile) => {
                              const platformMeta = SUPPORTED_PLATFORMS.find(
                                (p) => p.id === profile.platform
                              )
                              const effectiveRoute =
                                profile.networkRoute ??
                                snapshot.settings?.defaultNetworkRoute ?? {
                                  mode: 'system' as const
                                }
                              const unread = unreadCounts[profile.id] ?? 0
                              return (
                                <button
                                  key={profile.id}
                                  type="button"
                                  onClick={() => void handleSelectProfile(profile.id)}
                                  className={cx(
                                    'group flex items-center gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 text-start transition-all hover:border-accent-300 hover:bg-background-primary-default hover:shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer',
                                    profile.suspended && 'opacity-75'
                                  )}
                                >
                                  <PlatformBadge platform={profile.platform} size="md" />
                                  <div className="min-w-0 flex-1">
                                    <span className="block truncate text-body-medium text-text-primary">
                                      {profile.label}
                                    </span>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                      <span className="truncate text-caption-1-medium text-text-tertiary">
                                        {locale === 'fa'
                                          ? platformMeta?.nameFa
                                          : platformMeta?.nameEn}
                                      </span>
                                      <Chip
                                        variant="caption"
                                        color={effectiveRoute.mode === 'proxy' ? 'blue' : 'soft'}
                                        className="px-1.5 py-0 text-[10px]"
                                      >
                                        {effectiveRoute.mode === 'proxy'
                                          ? t.routeChipProxy
                                          : effectiveRoute.mode === 'direct'
                                            ? t.routeChipDirect
                                            : t.routeChipSystem}
                                      </Chip>
                                      {profile.suspended && (
                                        <Chip
                                          variant="caption"
                                          color="yellow"
                                          className="px-1.5 py-0 text-[10px]"
                                        >
                                          {t.suspendedBadge}
                                        </Chip>
                                      )}
                                      {unread > 0 && (
                                        <Chip
                                          variant="caption"
                                          color="blue"
                                          className="px-1.5 py-0 text-[10px]"
                                        >
                                          {t.unreadCountLabel(unread)}
                                        </Chip>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              )
                            })}
                          </div>
                        </section>
                      </>
                    )}

                    <Divider className="my-6" />

                    <section className="flex flex-col gap-3">
                      <h2 className="text-headline-medium text-text-primary">
                        {t.supportedPlatformsHeading}
                      </h2>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {SUPPORTED_PLATFORMS.map((platform) => (
                          <button
                            key={platform.id}
                            type="button"
                            onClick={() => {
                              setDefaultAddPlatform(platform.id)
                              setAddModalOpen(true)
                            }}
                            className="group flex items-center gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 text-start transition-all hover:border-accent-300 hover:bg-background-primary-default hover:shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring cursor-pointer"
                          >
                            <PlatformBadge platform={platform.id} size="md" />
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-body-medium text-text-primary">
                                {locale === 'fa' ? platform.nameFa : platform.nameEn}
                              </span>
                              <span className="block truncate text-caption-1-medium text-text-tertiary">
                                {t.platformCategories[platform.id]}
                              </span>
                            </div>
                            <RiAddLine
                              className="size-4 shrink-0 text-foreground-icon-quaternary transition-colors group-hover:text-accent-600"
                              aria-hidden
                            />
                          </button>
                        ))}
                      </div>
                    </section>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-4 text-caption-1-medium text-text-tertiary">
                      <span>{t.statusLocalOnly}</span>
                      <span className="flex items-center gap-1.5">
                        <span>{t.nextStepHint}</span>
                        <kbd
                          dir="ltr"
                          className="rounded-md border border-separator-border bg-background-secondary-default px-1.5 py-0.5 font-mono text-[11px] text-text-secondary"
                        >
                          Ctrl+Shift+L
                        </kbd>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    ref={stageRef}
                    className="relative flex min-h-0 flex-1 items-center justify-center bg-background-secondary-default"
                  >
                    <Spinner className="text-accent-500" />
                  </div>
                )}
              </main>
            </div>

            <MediaCaptureModal
              isOpen={Boolean(mediaModalProfileId)}
              onOpenChange={(open) => {
                if (!open) setMediaModalProfileId(null)
              }}
              profileId={mediaModalProfileId}
              profileLabel={profiles.find((p) => p.id === mediaModalProfileId)?.label}
              t={t}
            />

            <ProfileFormModal
              isOpen={addModalOpen}
              onOpenChange={setAddModalOpen}
              mode="create"
              initialPlatform={defaultAddPlatform}
              locale={locale}
              t={t}
              onSubmit={handleCreateProfile}
              onTestRoute={handleTestRoute}
            />

            <ProfileFormModal
              isOpen={Boolean(editingProfile)}
              onOpenChange={(open) => {
                if (!open) setEditingProfile(null)
              }}
              mode="edit"
              initialProfile={editingProfile}
              locale={locale}
              t={t}
              onSubmit={handleUpdateProfile}
              onTestRoute={handleTestRoute}
              onRevokePermission={handleRevokePermission}
            />

            <DeleteProfileDialog
              profile={deletingProfile}
              t={t}
              onClose={() => setDeletingProfile(null)}
              onConfirm={handleDeleteProfile}
            />

            <SecuritySettingsModal
              isOpen={settingsOpen}
              onOpenChange={setSettingsOpen}
              idleLockMinutes={snapshot.settings?.idleLockMinutes ?? 15}
              defaultNetworkRoute={snapshot.settings?.defaultNetworkRoute ?? { mode: 'system' }}
              quickUnlockAvailable={Boolean(snapshot.quickUnlockAvailable)}
              quickUnlockEnabled={Boolean(snapshot.quickUnlockEnabled)}
              notificationPrivacyMode={Boolean(snapshot.settings?.notificationPrivacyMode)}
              autoCheckUpdates={snapshot.settings?.autoCheckUpdates !== false}
              updateStatus={updateStatus}
              t={t}
              onUpdateIdleLock={handleUpdateIdleLock}
              onUpdateNotificationPrivacy={handleUpdateNotificationPrivacy}
              onUpdateAutoCheckUpdates={handleUpdateAutoCheckUpdates}
              onUpdateDefaultRoute={handleUpdateDefaultRoute}
              onTestRoute={handleTestRoute}
              onToggleQuickUnlock={handleToggleQuickUnlock}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onCheckForUpdates={handleCheckForUpdates}
              onDownloadUpdate={handleDownloadUpdate}
              onInstallUpdate={handleInstallUpdate}
              onOpenUpdateRelease={handleOpenUpdateRelease}
              onChangePassword={handleChangePassword}
              onOpenWipe={() => setWipeOpen(true)}
            />

            <WipeVaultDialog
              isOpen={wipeOpen}
              onOpenChange={setWipeOpen}
              t={t}
              onConfirmWipe={handleWipeVault}
            />
          </div>
        ) : (
          <div className="relative flex h-full flex-col items-center justify-center p-6 overflow-y-auto">
            <div className="absolute end-5 top-5 flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="small"
                iconOnly
                leadingIcon={theme === 'light' ? RiMoonLine : RiSunLine}
                aria-label={theme === 'light' ? t.themeToDark : t.themeToLight}
                onClick={handleToggleTheme}
              />
              <Button
                type="button"
                variant="secondary"
                size="small"
                leadingIcon={RiTranslate2}
                onClick={handleToggleLocale}
              >
                {t.switchToOtherLocale}
              </Button>
            </div>

            <div className="w-full max-w-md rounded-3xl border border-separator-border bg-background-primary-default p-7 shadow-card">
              <div className="mb-6 flex flex-col items-center gap-3 text-center">
                <img
                  src={appIconUrl}
                  alt=""
                  aria-hidden
                  draggable={false}
                  className="size-14 shrink-0 object-contain drop-shadow-sm select-none"
                />
                <div>
                  <p className="text-headline-medium text-text-primary">{t.brandName}</p>
                  <p className="text-caption-1-medium text-text-tertiary">{t.statusLocalOnly}</p>
                </div>
              </div>

              {snapshot.status === 'uninitialized' && (
                <form onSubmit={handleSetupSubmit} className="flex flex-col gap-4" noValidate>
                  <div className="flex flex-col gap-1 text-center">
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
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-background-secondary-default px-3 py-2">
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
                                strength === 'fair' && index <= 1 && 'bg-yellow-500',
                                strength === 'strong' && 'bg-green-500',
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

                  <Button type="submit" variant="primary" disabled={busy} className="w-full mt-1">
                    {busy ? t.creatingVault : t.createVaultButton}
                  </Button>
                </form>
              )}

              {snapshot.status === 'awaiting_recovery_confirmation' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1 text-center">
                    <h1 className="text-title-2-medium text-text-primary">
                      {recoveryIsRotated ? t.recoveryRotatedTitle : t.recoveryTitle}
                    </h1>
                    <p className="text-body-2-regular text-text-secondary">{t.recoverySubtitle}</p>
                  </div>

                  <div
                    dir="ltr"
                    className="rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-4 text-center font-mono text-body-medium text-text-primary select-all tracking-wider"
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

                  <div className="flex items-start gap-2.5 rounded-2xl border border-separator-border bg-status-yellow-background/50 p-3.5">
                    <RiAlertLine
                      className="mt-0.5 size-4 shrink-0 text-status-yellow-text"
                      aria-hidden
                    />
                    <p className="text-body-2-regular text-text-primary">{t.recoveryWarning}</p>
                  </div>

                  <Checkbox isSelected={recoveryConfirmed} onChange={setRecoveryConfirmed}>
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

              {snapshot.status === 'locked' && lockMode === 'unlock' && (
                <form onSubmit={handleUnlockSubmit} className="flex flex-col gap-4" noValidate>
                  <div className="flex flex-col gap-1 text-center">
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

                  {snapshot.quickUnlockAvailable && snapshot.quickUnlockEnabled && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={handleQuickUnlock}
                      className="w-full"
                    >
                      {t.quickUnlockButton}
                    </Button>
                  )}

                  <Divider className="my-0.5" />

                  <div className="flex flex-col gap-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        resetInputs()
                        setLockMode('recovery')
                      }}
                      className="text-body-2-medium text-accent-600 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring rounded-md cursor-pointer"
                    >
                      {t.forgotPasswordLink}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWipeOpen(true)}
                      className="text-caption-1-medium text-text-tertiary hover:text-text-error-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring rounded-md cursor-pointer"
                    >
                      {t.lostBothSecretsLink}
                    </button>
                  </div>
                </form>
              )}

              {snapshot.status === 'locked' && lockMode === 'recovery' && (
                <form
                  onSubmit={handleRecoveryResetSubmit}
                  className="flex flex-col gap-4"
                  noValidate
                >
                  <div className="flex flex-col gap-1 text-center">
                    <h1 className="text-title-2-medium text-text-primary">
                      {t.recoveryUnlockTitle}
                    </h1>
                    <p className="text-body-2-regular text-text-secondary">
                      {t.recoveryUnlockSubtitle}
                    </p>
                  </div>

                  <Input
                    label={t.recoveryKeyInputLabel}
                    placeholder={t.recoveryKeyInputPlaceholder}
                    inputDir="ltr"
                    autoFocus
                    value={recoveryInput}
                    onChange={(value) => {
                      setRecoveryInput(value)
                      if (errorCode || inlineError) {
                        setErrorCode(null)
                        setInlineError(null)
                      }
                    }}
                    leadingIcon={RiKey2Line}
                  />

                  <Input
                    label={t.newMasterPasswordLabel}
                    placeholder={t.masterPasswordPlaceholder}
                    type={showPassword ? 'text' : 'password'}
                    inputDir="ltr"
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
                  />

                  <Input
                    label={t.confirmPasswordLabel}
                    placeholder={t.confirmPasswordPlaceholder}
                    type={showPassword ? 'text' : 'password'}
                    inputDir="ltr"
                    value={confirmPassword}
                    onChange={(value) => {
                      setConfirmPassword(value)
                      if (errorCode || inlineError) {
                        setErrorCode(null)
                        setInlineError(null)
                      }
                    }}
                    leadingIcon={RiShieldCheckLine}
                    isInvalid={Boolean(resolvedError)}
                    errorMessage={resolvedError ?? undefined}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={busy || !recoveryInput.trim() || !password}
                    className="w-full"
                  >
                    {t.resetPasswordButton}
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={() => {
                      resetInputs()
                      setLockMode('unlock')
                    }}
                    className="w-full"
                  >
                    {t.backToUnlock}
                  </Button>
                </form>
              )}
            </div>

            <WipeVaultDialog
              isOpen={wipeOpen}
              onOpenChange={setWipeOpen}
              t={t}
              onConfirmWipe={handleWipeVault}
            />
          </div>
        )}
      </div>
    </DirectionProvider>
  )
}
