import { type FormEvent, useEffect, useState } from 'react'
import {
  RiAddLine,
  RiDeleteBinLine,
  RiEditLine,
  RiLockPasswordLine,
  RiShieldCheckLine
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
import { Divider } from '@/components/base/divider/divider'
import {
  type AccountProfile,
  type AppErrorCode,
  type Locale,
  type PlatformId,
  SUPPORTED_PLATFORMS,
  type TelegramClientVariant
} from '@shared/types'
import type { UiCopy } from '../../lib/i18n'
import { PlatformIcon } from './profile-icon'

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
  }) => Promise<AppErrorCode | null>
}

export function ProfileFormModal({
  isOpen,
  onOpenChange,
  mode,
  initialProfile,
  initialPlatform = 'telegram',
  locale,
  t,
  onSubmit
}: ProfileFormModalProps) {
  const [platform, setPlatform] = useState<PlatformId>(initialPlatform)
  const [label, setLabel] = useState('')
  const [telegramVariant, setTelegramVariant] = useState<TelegramClientVariant>('webk')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setError(null)
    if (mode === 'edit' && initialProfile) {
      setPlatform(initialProfile.platform)
      setLabel(initialProfile.label)
      setTelegramVariant(initialProfile.telegramVariant ?? 'webk')
    } else {
      setPlatform(initialPlatform)
      setLabel('')
      setTelegramVariant('webk')
    }
  }, [isOpen, mode, initialProfile, initialPlatform])

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!label.trim()) {
      setError(t.labelRequired)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const code = await onSubmit({
        platform,
        label: label.trim(),
        ...(platform === 'telegram' ? { telegramVariant } : {})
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
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="sm">
      <form onSubmit={handleFormSubmit} className="flex flex-col gap-2" noValidate>
        <ModalHeader
          title={mode === 'create' ? t.addAccountTitle : t.editAccountTitle}
          description={mode === 'create' ? t.addAccountDescription : undefined}
          icon={mode === 'create' ? RiAddLine : RiEditLine}
          closeLabel={t.closeLabel}
        />
        <ModalBody className="flex flex-col gap-4">
          {mode === 'create' && (
            <Select
              label={t.platformLabel}
              selectedKey={platform}
              onSelectionChange={(key) => setPlatform(String(key) as PlatformId)}
            >
              {SUPPORTED_PLATFORMS.map((item) => (
                <SelectItem key={item.id} id={item.id} textValue={locale === 'fa' ? item.nameFa : item.nameEn}>
                  <span className="flex items-center gap-2">
                    <PlatformIcon platform={item.id} className="text-foreground-icon-secondary" />
                    <span>{locale === 'fa' ? item.nameFa : item.nameEn}</span>
                  </span>
                </SelectItem>
              ))}
            </Select>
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
        </ModalBody>
        <ModalFooter>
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
  t: UiCopy
  onUpdateIdleLock: (minutes: number) => Promise<void>
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<AppErrorCode | null>
  onOpenWipe: () => void
}

const IDLE_LOCK_OPTIONS = [1, 5, 15, 30, 60, 0] as const

export function SecuritySettingsModal({
  isOpen,
  onOpenChange,
  idleLockMinutes,
  t,
  onUpdateIdleLock,
  onChangePassword,
  onOpenWipe
}: SecuritySettingsModalProps) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setCurrentPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
    setError(null)
    setSuccess(false)
  }, [isOpen])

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
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="md">
      <ModalHeader
        title={t.settingsTitle}
        description={t.settingsDescription}
        icon={RiLockPasswordLine}
        closeLabel={t.closeLabel}
      />
      <ModalBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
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

        <Divider />

        <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
          <p className="text-body-medium text-text-primary">{t.changePasswordHeading}</p>

          <Input
            label={t.currentPasswordLabel}
            type="password"
            inputDir="ltr"
            value={currentPassword}
            onChange={(val) => {
              setCurrentPassword(val)
              if (error) setError(null)
              if (success) setSuccess(false)
            }}
          />

          <Input
            label={t.newMasterPasswordLabel}
            type="password"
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

          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-separator-border bg-status-lime-background/50 px-3 py-2 text-body-2-medium text-status-lime-text">
              <RiShieldCheckLine className="size-4 shrink-0" aria-hidden />
              <span>{t.passwordChangedSuccess}</span>
            </div>
          )}

          <div className="pt-1">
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

        <Divider />

        <div className="flex flex-col gap-2">
          <p className="text-body-medium text-text-error-primary">{t.dangerZoneHeading}</p>
          <p className="text-body-2-regular text-text-secondary">{t.dangerZoneDescription}</p>
          <div>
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
        </div>
      </ModalBody>
    </Modal>
  )
}
