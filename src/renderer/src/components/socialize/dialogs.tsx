import { type FormEvent, useEffect, useState } from 'react'
import {
  RiAddLine,
  RiDeleteBinLine,
  RiDownloadCloud2Line,
  RiEditLine,
  RiGlobalLine,
  RiLockPasswordLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine
} from '@remixicon/react'
import {
  AlertDialog,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader
} from '@/components/base/modal/modal'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { Select, SelectItem } from '@/components/base/select/select'
import { Chip } from '@/components/base/badges/chip'
import { Checkbox } from '@/components/base/checkbox/checkbox'
import { Divider } from '@/components/base/divider/divider'
import { Tab, TabList, TabPanel, Tabs } from '@/components/base/tabs/tabs'
import {
  type AccountProfile,
  type AppErrorCode,
  type BackupExportResult,
  type BackupImportResult,
  type Locale,
  type NetworkRoute,
  type NetworkTestResult,
  type PermissionKind,
  type PlatformId,
  SUPPORTED_PLATFORMS,
  type TelegramClientVariant,
  type UpdateStatus
} from '@shared/types'
import { type UiCopy, formatUpdateProgressMeta, localizeUpdateError } from '../../lib/i18n'
import { PlatformBadge, PlatformIcon } from './profile-icon'
import {
  NetworkRouteFields,
  type NetworkRouteDraft,
  draftToRoute,
  routeToDraft
} from './network-route-fields'

interface ProfileFormModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  initialProfile?: AccountProfile | null
  initialPlatform?: PlatformId
  locale: Locale
  t: UiCopy
  onSubmit: (payload: {
    platform: PlatformId
    label: string
    telegramVariant?: TelegramClientVariant
    networkRoute?: NetworkRoute | null
    localeOverride?: string | null
    timezoneOverride?: string | null
  }) => Promise<AppErrorCode | null>
  onTestRoute: (route: NetworkRoute) => Promise<NetworkTestResult | null>
  onRevokePermission?: (profileId: string, permission: PermissionKind) => Promise<void>
}

export function ProfileFormModal({
  isOpen,
  onOpenChange,
  mode,
  initialProfile,
  initialPlatform = 'telegram',
  locale,
  t,
  onSubmit,
  onTestRoute,
  onRevokePermission
}: ProfileFormModalProps) {
  const [platform, setPlatform] = useState<PlatformId>(initialPlatform)
  const [label, setLabel] = useState('')
  const [telegramVariant, setTelegramVariant] = useState<TelegramClientVariant>('webk')
  const [routeDraft, setRouteDraft] = useState<NetworkRouteDraft>(() => routeToDraft(undefined, true))
  const [localeOverride, setLocaleOverride] = useState('')
  const [timezoneOverride, setTimezoneOverride] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setError(null)
    if (mode === 'edit' && initialProfile) {
      setPlatform(initialProfile.platform)
      setLabel(initialProfile.label)
      setTelegramVariant(initialProfile.telegramVariant ?? 'webk')
      setRouteDraft(routeToDraft(initialProfile.networkRoute, true))
      setLocaleOverride(initialProfile.localeOverride ?? '')
      setTimezoneOverride(initialProfile.timezoneOverride ?? '')
    } else {
      setPlatform(initialPlatform)
      setLabel('')
      setTelegramVariant('webk')
      setRouteDraft(routeToDraft(undefined, true))
      setLocaleOverride('')
      setTimezoneOverride('')
    }
  }, [isOpen, mode, initialProfile, initialPlatform])

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!label.trim()) {
      setError(t.labelRequired)
      return
    }
    const builtRoute = draftToRoute(routeDraft, t)
    if (!builtRoute.ok) {
      setError(builtRoute.error)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const trimmedLocale = localeOverride.trim()
      const trimmedTimezone = timezoneOverride.trim()
      const code = await onSubmit({
        platform,
        label: label.trim(),
        ...(platform === 'telegram' ? { telegramVariant } : {}),
        networkRoute: builtRoute.route,
        localeOverride: trimmedLocale || (mode === 'edit' ? null : undefined),
        timezoneOverride: trimmedTimezone || (mode === 'edit' ? null : undefined)
      })
      if (code) {
        setError(t.errors[code])
      } else {
        onOpenChange(false)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="md">
      {/* min-h-0 flex-1 overflow-hidden keeps ModalBody scrollable and pins ModalFooter inside viewport */}
      <form
        onSubmit={handleFormSubmit}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
        noValidate
      >
        <ModalHeader
          title={mode === 'create' ? t.addAccountTitle : t.editAccountTitle}
          description={mode === 'create' ? t.addAccountDescription : undefined}
          icon={mode === 'create' ? RiAddLine : RiEditLine}
          closeLabel={t.closeLabel}
        />
        <ModalBody className="flex flex-col gap-4 py-2">
          {mode === 'create' ? (
            <Select
              label={t.platformLabel}
              selectedKey={platform}
              onSelectionChange={(key) => setPlatform(String(key) as PlatformId)}
            >
              {SUPPORTED_PLATFORMS.map((item) => (
                <SelectItem
                  key={item.id}
                  id={item.id}
                  textValue={locale === 'fa' ? item.nameFa : item.nameEn}
                >
                  <span className="flex items-center gap-2">
                    <PlatformIcon platform={item.id} className="text-foreground-icon-secondary" />
                    <span>{locale === 'fa' ? item.nameFa : item.nameEn}</span>
                  </span>
                </SelectItem>
              ))}
            </Select>
          ) : (
            initialProfile && (
              <div className="flex items-center gap-3 rounded-xl border border-separator-border bg-background-secondary-default px-3 py-2.5">
                <PlatformBadge platform={initialProfile.platform} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-body-medium text-text-primary">
                    {locale === 'fa'
                      ? SUPPORTED_PLATFORMS.find((p) => p.id === initialProfile.platform)?.nameFa
                      : SUPPORTED_PLATFORMS.find((p) => p.id === initialProfile.platform)?.nameEn}
                  </p>
                  <p className="text-caption-1-medium text-text-tertiary">
                    {t.platformCategories[initialProfile.platform]}
                  </p>
                </div>
              </div>
            )
          )}

          <Input
            label={t.accountLabelInput}
            placeholder={t.accountLabelPlaceholder}
            value={label}
            autoFocus
            onChange={(val) => {
              setLabel(val)
              if (error) setError(null)
            }}
            isInvalid={Boolean(error)}
            errorMessage={error ?? undefined}
          />

          {platform === 'telegram' && (
            <Select
              label={t.telegramClientLabel}
              selectedKey={telegramVariant}
              onSelectionChange={(key) => setTelegramVariant(String(key) as TelegramClientVariant)}
            >
              <SelectItem id="webk" textValue={t.telegramWebK}>
                {t.telegramWebK}
              </SelectItem>
              <SelectItem id="weba" textValue={t.telegramWebA}>
                {t.telegramWebA}
              </SelectItem>
            </Select>
          )}

          <Divider />

          <NetworkRouteFields
            label={t.profileNetworkLabel}
            draft={routeDraft}
            onChange={(next) => {
              setRouteDraft(next)
              if (error) setError(null)
            }}
            allowInherit
            t={t}
            onTestRoute={onTestRoute}
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              label={t.localeOverrideLabel}
              size="small"
              placeholder="en-US"
              inputDir="ltr"
              value={localeOverride}
              onChange={(val) => {
                setLocaleOverride(val)
                if (error) setError(null)
              }}
            />
            <Input
              label={t.timezoneOverrideLabel}
              size="small"
              placeholder="Europe/Berlin"
              inputDir="ltr"
              value={timezoneOverride}
              onChange={(val) => {
                setTimezoneOverride(val)
                if (error) setError(null)
              }}
            />
          </div>
          <p className="text-caption-1-medium text-text-tertiary">{t.manualRegionHint}</p>

          {mode === 'edit' &&
            initialProfile?.permissions &&
            Object.keys(initialProfile.permissions).length > 0 && (
              <>
                <Divider />
                <div className="flex flex-col gap-2">
                  <p className="text-body-2-medium text-text-primary">{t.permissionsHeading}</p>
                  <div className="flex flex-col gap-1.5">
                    {(
                      Object.entries(initialProfile.permissions) as Array<
                        [PermissionKind, 'allow' | 'deny']
                      >
                    ).map(([permission, decision]) => (
                      <div
                        key={permission}
                        className="flex items-center justify-between gap-2 rounded-xl border border-separator-border bg-background-secondary-default px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-body-2-medium text-text-primary">
                            {t.permissionLabels[permission]}
                          </span>
                          <Chip variant="caption" color={decision === 'allow' ? 'lime' : 'rose'}>
                            {decision === 'allow' ? t.permissionAllowed : t.permissionDenied}
                          </Chip>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => void onRevokePermission?.(initialProfile.id, permission)}
                        >
                          {t.revokeButton}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
        </ModalBody>
        <ModalFooter className="border-t border-separator-border pt-3">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t.cancelButton}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {mode === 'create' ? t.createAccountButton : t.saveButton}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

interface DeleteProfileDialogProps {
  profile: AccountProfile | null
  t: UiCopy
  onClose: () => void
  onConfirm: (id: string) => Promise<void>
}

export function DeleteProfileDialog({
  profile,
  t,
  onClose,
  onConfirm
}: DeleteProfileDialogProps) {
  return (
    <AlertDialog
      isOpen={Boolean(profile)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={t.deleteProfileTitle}
      description={profile ? `${profile.label} — ${t.deleteProfileDescription}` : undefined}
      icon={RiDeleteBinLine}
      confirmLabel={t.deleteConfirmButton}
      cancelLabel={t.cancelButton}
      onConfirm={async () => {
        if (profile) {
          await onConfirm(profile.id)
        }
      }}
    />
  )
}

interface WipeVaultDialogProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  t: UiCopy
  onConfirmWipe: () => Promise<void>
}

export function WipeVaultDialog({
  isOpen,
  onOpenChange,
  t,
  onConfirmWipe
}: WipeVaultDialogProps) {
  const [confirmationText, setConfirmationText] = useState('')

  useEffect(() => {
    if (!isOpen) setConfirmationText('')
  }, [isOpen])

  return (
    <AlertDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t.wipeTitle}
      description={t.wipeDescription}
      confirmLabel={t.wipeConfirmButton}
      cancelLabel={t.wipeCancelButton}
      isConfirmDisabled={confirmationText.trim() !== 'WIPE'}
      onConfirm={onConfirmWipe}
    >
      <Input
        label={t.wipeInputLabel}
        placeholder={t.wipeInputPlaceholder}
        inputDir="ltr"
        value={confirmationText}
        onChange={setConfirmationText}
      />
    </AlertDialog>
  )
}

interface SecuritySettingsModalProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  idleLockMinutes: number
  defaultNetworkRoute: NetworkRoute
  quickUnlockAvailable: boolean
  quickUnlockEnabled: boolean
  notificationPrivacyMode: boolean
  autoCheckUpdates: boolean
  updateStatus: UpdateStatus
  t: UiCopy
  onUpdateIdleLock: (minutes: number) => Promise<void>
  onUpdateNotificationPrivacy: (enabled: boolean) => Promise<void>
  onUpdateAutoCheckUpdates: (enabled: boolean) => Promise<void>
  onUpdateDefaultRoute: (route: NetworkRoute) => Promise<AppErrorCode | null>
  onTestRoute: (route: NetworkRoute) => Promise<NetworkTestResult | null>
  onToggleQuickUnlock: (enabled: boolean) => Promise<AppErrorCode | null>
  onExportBackup: (
    passphrase: string,
    includeSessions: boolean
  ) => Promise<{ ok: true; data: BackupExportResult } | { ok: false; code: AppErrorCode }>
  onImportBackup: (
    passphrase: string
  ) => Promise<{ ok: true; data: BackupImportResult } | { ok: false; code: AppErrorCode }>
  onCheckForUpdates: () => Promise<unknown>
  onDownloadUpdate: () => Promise<void>
  onInstallUpdate: () => Promise<void>
  onOpenUpdateRelease: () => Promise<void>
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<AppErrorCode | null>
  onOpenWipe: () => void
}

const IDLE_LOCK_OPTIONS = [1, 5, 15, 30, 60, 0] as const

export function SecuritySettingsModal({
  isOpen,
  onOpenChange,
  idleLockMinutes,
  defaultNetworkRoute,
  quickUnlockAvailable,
  quickUnlockEnabled,
  notificationPrivacyMode,
  autoCheckUpdates,
  updateStatus,
  t,
  onUpdateIdleLock,
  onUpdateNotificationPrivacy,
  onUpdateAutoCheckUpdates,
  onUpdateDefaultRoute,
  onTestRoute,
  onToggleQuickUnlock,
  onExportBackup,
  onImportBackup,
  onCheckForUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onOpenUpdateRelease,
  onChangePassword,
  onOpenWipe
}: SecuritySettingsModalProps) {
  const [routeDraft, setRouteDraft] = useState<NetworkRouteDraft>(() =>
    routeToDraft(defaultNetworkRoute, false)
  )
  const [routeError, setRouteError] = useState<string | null>(null)
  const [routeSaved, setRouteSaved] = useState(false)
  const [routeBusy, setRouteBusy] = useState(false)

  const [backupPassphrase, setBackupPassphrase] = useState('')
  const [includeSessions, setIncludeSessions] = useState(false)
  const [backupStatus, setBackupStatus] = useState<{
    kind: 'success' | 'error'
    text: string
    notice?: string
  } | null>(null)
  const [checkingUpdates, setCheckingUpdates] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setRouteDraft(routeToDraft(defaultNetworkRoute, false))
    setRouteError(null)
    setRouteSaved(false)
    setBackupStatus(null)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
    setError(null)
    setSuccess(false)
  }, [isOpen, defaultNetworkRoute])

  const handleSaveDefaultRoute = async () => {
    setRouteError(null)
    setRouteSaved(false)
    const built = draftToRoute(routeDraft, t)
    if (!built.ok || !built.route) {
      setRouteError(built.ok ? t.invalidProxyHost : built.error)
      return
    }
    setRouteBusy(true)
    try {
      const code = await onUpdateDefaultRoute(built.route)
      if (code) {
        setRouteError(t.errors[code])
      } else {
        setRouteSaved(true)
      }
    } finally {
      setRouteBusy(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSuccess(false)

    if (newPassword.length < 8) {
      setError(t.passwordTooShort)
      return
    }
    if (newPassword !== confirmNewPassword) {
      setError(t.passwordMismatch)
      return
    }

    setBusy(true)
    try {
      const code = await onChangePassword(currentPassword, newPassword)
      if (code) {
        setError(t.errors[code])
      } else {
        setCurrentPassword('')
        setNewPassword('')
        setConfirmNewPassword('')
        setSuccess(true)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="lg">
      <ModalHeader
        title={t.settingsTitle}
        description={t.settingsDescription}
        icon={RiLockPasswordLine}
        closeLabel={t.closeLabel}
      />
      <ModalBody className="flex flex-col gap-4 py-2">
        <Tabs defaultSelectedKey="security">
          <TabList aria-label={t.settingsTitle}>
            <Tab id="security" icon={RiShieldKeyholeLine}>
              {t.tabSecurity}
            </Tab>
            <Tab id="network" icon={RiGlobalLine}>
              {t.tabNetwork}
            </Tab>
            <Tab id="backup" icon={RiDownloadCloud2Line}>
              {t.tabBackupUpdates}
            </Tab>
          </TabList>

          <TabPanel id="security" className="flex flex-col gap-3.5 pt-1 outline-none">
            <div className="flex flex-col gap-2 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
              <p className="text-body-medium text-text-primary">{t.autoLockHeading}</p>
              <Select
                label={t.autoLockLabel}
                selectedKey={String(idleLockMinutes)}
                onSelectionChange={(key) => {
                  const parsed = Number(key)
                  if (Number.isFinite(parsed)) {
                    void onUpdateIdleLock(parsed)
                  }
                }}
              >
                {IDLE_LOCK_OPTIONS.map((minutes) => {
                  const label =
                    minutes === 0 ? t.autoLockDisabled : t.autoLockMinutesOption(minutes)
                  return (
                    <SelectItem key={minutes} id={String(minutes)} textValue={label}>
                      {label}
                    </SelectItem>
                  )
                })}
              </Select>
            </div>

            <div className="flex flex-col gap-2.5 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body-medium text-text-primary">{t.quickUnlockHeading}</p>
                  <p className="text-body-2-regular text-text-secondary">
                    {quickUnlockAvailable ? t.quickUnlockDescription : t.quickUnlockUnavailable}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={!quickUnlockAvailable && !quickUnlockEnabled}
                  onClick={() => void onToggleQuickUnlock(!quickUnlockEnabled)}
                >
                  {quickUnlockEnabled ? t.quickUnlockDisableButton : t.quickUnlockEnableButton}
                </Button>
              </div>

              <Divider />

              <div className="flex flex-col gap-2">
                <p className="text-body-medium text-text-primary">{t.notificationPrivacyHeading}</p>
                <Checkbox
                  isSelected={notificationPrivacyMode}
                  onChange={(checked) => void onUpdateNotificationPrivacy(checked)}
                >
                  {t.notificationPrivacyToggle}
                </Checkbox>
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2.5 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5"
              noValidate
            >
              <p className="text-body-medium text-text-primary">{t.changePasswordHeading}</p>

              <Input
                label={t.currentPasswordLabel}
                type="password"
                size="small"
                inputDir="ltr"
                value={currentPassword}
                onChange={(val) => {
                  setCurrentPassword(val)
                  if (error) setError(null)
                  if (success) setSuccess(false)
                }}
              />

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Input
                  label={t.newMasterPasswordLabel}
                  type="password"
                  size="small"
                  inputDir="ltr"
                  placeholder={t.masterPasswordPlaceholder}
                  value={newPassword}
                  onChange={(val) => {
                    setNewPassword(val)
                    if (error) setError(null)
                    if (success) setSuccess(false)
                  }}
                />
                <Input
                  label={t.confirmPasswordLabel}
                  type="password"
                  size="small"
                  inputDir="ltr"
                  placeholder={t.confirmPasswordPlaceholder}
                  value={confirmNewPassword}
                  onChange={(val) => {
                    setConfirmNewPassword(val)
                    if (error) setError(null)
                    if (success) setSuccess(false)
                  }}
                  isInvalid={Boolean(error)}
                  errorMessage={error ?? undefined}
                />
              </div>

              {success && (
                <div className="flex items-center gap-2 rounded-xl border border-separator-border bg-status-lime-background/60 px-3 py-2 text-body-2-medium text-status-lime-text">
                  <RiShieldCheckLine className="size-4 shrink-0" aria-hidden />
                  <span>{t.passwordChangedSuccess}</span>
                </div>
              )}

              <div>
                <Button
                  type="submit"
                  variant="primary"
                  size="small"
                  disabled={busy || !currentPassword || !newPassword || !confirmNewPassword}
                >
                  {t.changePasswordButton}
                </Button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-error-default/40 bg-notification-error-background/40 p-3.5">
              <div>
                <p className="text-body-medium text-text-error-primary">{t.dangerZoneHeading}</p>
                <p className="text-body-2-regular text-text-secondary">{t.dangerZoneDescription}</p>
              </div>
              <Button
                type="button"
                variant="danger"
                size="small"
                leadingIcon={RiDeleteBinLine}
                onClick={() => {
                  onOpenChange(false)
                  onOpenWipe()
                }}
              >
                {t.wipeVaultButton}
              </Button>
            </div>
          </TabPanel>

          <TabPanel id="network" className="flex flex-col gap-4 pt-1 outline-none">
            <NetworkRouteFields
              label={t.defaultNetworkHeading}
              draft={routeDraft}
              onChange={(next) => {
                setRouteDraft(next)
                if (routeError) setRouteError(null)
                if (routeSaved) setRouteSaved(false)
              }}
              allowInherit={false}
              t={t}
              onTestRoute={onTestRoute}
            />
            {routeError && (
              <p className="text-body-2-medium text-text-error-primary" role="alert">
                {routeError}
              </p>
            )}
            {routeSaved && (
              <div className="flex items-center gap-2 rounded-xl border border-separator-border bg-status-lime-background/60 px-3 py-2 text-body-2-medium text-status-lime-text">
                <RiShieldCheckLine className="size-4 shrink-0" aria-hidden />
                <span>{t.routeSavedSuccess}</span>
              </div>
            )}
            <div>
              <Button
                type="button"
                variant="primary"
                size="small"
                disabled={routeBusy}
                onClick={handleSaveDefaultRoute}
              >
                {t.saveRouteButton}
              </Button>
            </div>
          </TabPanel>

          <TabPanel id="backup" className="flex flex-col gap-5 pt-1 outline-none">
            <div className="flex flex-col gap-2.5 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
              <div>
                <p className="text-body-medium text-text-primary">{t.backupHeading}</p>
                <p className="text-body-2-regular text-text-secondary">{t.backupDescription}</p>
              </div>
              <Input
                label={t.backupPassphraseLabel}
                type="password"
                size="small"
                inputDir="ltr"
                placeholder={t.backupPassphrasePlaceholder}
                value={backupPassphrase}
                onChange={(val) => {
                  setBackupPassphrase(val)
                  if (backupStatus) setBackupStatus(null)
                }}
              />
              <Checkbox isSelected={includeSessions} onChange={setIncludeSessions}>
                {t.backupIncludeSessions}
              </Checkbox>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={backupPassphrase.length < 8}
                  onClick={async () => {
                    setBackupStatus(null)
                    const res = await onExportBackup(backupPassphrase, includeSessions)
                    if (!res.ok) {
                      setBackupStatus({ kind: 'error', text: t.errors[res.code] })
                    } else if (res.data.saved) {
                      setBackupStatus({ kind: 'success', text: t.backupExportedSuccess })
                    }
                  }}
                >
                  {t.exportBackupButton}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={!backupPassphrase}
                  onClick={async () => {
                    setBackupStatus(null)
                    const res = await onImportBackup(backupPassphrase)
                    if (!res.ok) {
                      setBackupStatus({ kind: 'error', text: t.errors[res.code] })
                    } else if (res.data.imported) {
                      setBackupStatus({
                        kind: 'success',
                        text: t.backupImportedSuccess,
                        notice: res.data.includesSessions ? t.backupSessionsNotice : undefined
                      })
                    }
                  }}
                >
                  {t.importBackupButton}
                </Button>
              </div>
              {backupStatus && (
                <div className="flex flex-col gap-1.5">
                  <p
                    className={
                      backupStatus.kind === 'error'
                        ? 'text-body-2-medium text-text-error-primary'
                        : 'text-body-2-medium text-status-lime-text'
                    }
                    role={backupStatus.kind === 'error' ? 'alert' : undefined}
                  >
                    {backupStatus.text}
                  </p>
                  {backupStatus.notice && (
                    <p className="rounded-xl border border-separator-border bg-status-yellow-background/50 p-2.5 text-caption-1-medium text-text-secondary">
                      {backupStatus.notice}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
              <p className="text-body-medium text-text-primary">{t.updatesHeading}</p>
              <Checkbox
                isSelected={autoCheckUpdates}
                onChange={(checked) => void onUpdateAutoCheckUpdates(checked)}
              >
                {t.autoCheckUpdatesToggle}
              </Checkbox>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={checkingUpdates || updateStatus.state === 'downloading'}
                  onClick={async () => {
                    setCheckingUpdates(true)
                    try {
                      await onCheckForUpdates()
                    } finally {
                      setCheckingUpdates(false)
                    }
                  }}
                >
                  {checkingUpdates || updateStatus.state === 'checking'
                    ? t.checkingUpdates
                    : t.checkUpdatesButton}
                </Button>
                {updateStatus.state === 'available' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    onClick={() =>
                      void (updateStatus.canInAppInstall
                        ? onDownloadUpdate()
                        : onOpenUpdateRelease())
                    }
                  >
                    {updateStatus.canInAppInstall ? t.downloadUpdateButton : t.openReleaseButton}
                  </Button>
                )}
                {updateStatus.state === 'error' && updateStatus.canRetry && (
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    onClick={() => void onDownloadUpdate()}
                  >
                    {t.retryUpdateButton}
                  </Button>
                )}
                {updateStatus.state === 'error' && updateStatus.releaseUrl && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={() => void onOpenUpdateRelease()}
                  >
                    {t.openReleaseButton}
                  </Button>
                )}
                {updateStatus.state === 'downloaded' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="small"
                    onClick={() => void onInstallUpdate()}
                  >
                    {t.restartAndInstallButton}
                  </Button>
                )}
              </div>
              {updateStatus.state === 'downloading' && (() => {
                const meta = formatUpdateProgressMeta(updateStatus)
                return (
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-caption-1-medium text-text-secondary">
                      <span>{t.downloadingUpdateLabel(updateStatus.percent)}</span>
                      {meta && (
                        <bdi dir="ltr" className="tabular-nums text-text-tertiary">
                          {meta}
                        </bdi>
                      )}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-tertiary-default">
                      <div
                        className="h-full rounded-full bg-accent-500 transition-[width] duration-200"
                        style={{ width: `${updateStatus.percent}%` }}
                      />
                    </div>
                  </div>
                )
              })()}
              {updateStatus.state === 'downloaded' && (
                <p className="text-caption-1-medium text-status-lime-text">
                  {t.updateReadyLabel(updateStatus.latestVersion)} {t.updateVaultLockNotice}
                </p>
              )}
              {(updateStatus.state === 'available' ||
                updateStatus.state === 'up-to-date' ||
                updateStatus.state === 'error') && (
                <span className="text-body-2-regular text-text-secondary">
                  {updateStatus.state === 'error' ? (
                    <bdi dir="auto">{localizeUpdateError(updateStatus.message, t)}</bdi>
                  ) : updateStatus.state === 'available' ? (
                    t.updateAvailableLabel(updateStatus.latestVersion)
                  ) : (
                    t.upToDateLabel(updateStatus.currentVersion)
                  )}
                </span>
              )}
            </div>
          </TabPanel>
        </Tabs>
      </ModalBody>
    </Modal>
  )
}
