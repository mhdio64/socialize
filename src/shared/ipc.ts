import { z } from 'zod'

export const IPC_CHANNELS = {
  GET_STATE: 'socialize:get-state',
  SETUP_VAULT: 'socialize:setup-vault',
  CONFIRM_RECOVERY_KEY: 'socialize:confirm-recovery-key',
  UNLOCK_VAULT: 'socialize:unlock-vault',
  LOCK_VAULT: 'socialize:lock-vault',
  RESET_PASSWORD_WITH_RECOVERY: 'socialize:reset-password-with-recovery',
  CHANGE_MASTER_PASSWORD: 'socialize:change-master-password',
  WIPE_VAULT: 'socialize:wipe-vault',
  SET_LOCALE: 'socialize:set-locale',
  UPDATE_SETTINGS: 'socialize:update-settings',
  CREATE_PROFILE: 'socialize:create-profile',
  UPDATE_PROFILE: 'socialize:update-profile',
  REORDER_PROFILES: 'socialize:reorder-profiles',
  SELECT_PROFILE: 'socialize:select-profile',
  SET_PROFILE_SUSPENDED: 'socialize:set-profile-suspended',
  DELETE_PROFILE: 'socialize:delete-profile',
  SET_VIEW_BOUNDS: 'socialize:set-view-bounds'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const MIN_MASTER_PASSWORD_LENGTH = 8
export const MAX_MASTER_PASSWORD_LENGTH = 512

export const localeSchema = z.enum(['fa', 'en'])

export const platformIdSchema = z.enum([
  'instagram',
  'facebook',
  'whatsapp',
  'x',
  'telegram',
  'bale',
  'eitaa',
  'reddit'
])

export const telegramVariantSchema = z.enum(['webk', 'weba'])

export const profileIdSchema = z.string().min(1).max(128)

export const profileLabelSchema = z.string().trim().min(1, 'Label is required').max(64, 'Label is too long')

export const masterPasswordSchema = z
  .string()
  .min(MIN_MASTER_PASSWORD_LENGTH, 'Master Password must be at least 8 characters')
  .max(MAX_MASTER_PASSWORD_LENGTH, 'Master Password is too long')

export const unlockPasswordSchema = z
  .string()
  .min(1, 'Master Password is required')
  .max(MAX_MASTER_PASSWORD_LENGTH, 'Master Password is too long')

export const recoveryKeySchema = z
  .string()
  .trim()
  .min(8, 'Recovery Key is required')
  .max(128, 'Recovery Key is too long')

export const emptyPayloadSchema = z.undefined()

export const setupVaultPayloadSchema = z
  .object({
    masterPassword: masterPasswordSchema
  })
  .strict()

export const unlockVaultPayloadSchema = z
  .object({
    masterPassword: unlockPasswordSchema
  })
  .strict()

export const resetWithRecoveryPayloadSchema = z
  .object({
    recoveryKey: recoveryKeySchema,
    newMasterPassword: masterPasswordSchema
  })
  .strict()

export const changePasswordPayloadSchema = z
  .object({
    currentPassword: unlockPasswordSchema,
    newMasterPassword: masterPasswordSchema
  })
  .strict()

export const wipeVaultPayloadSchema = z
  .object({
    confirmation: z.literal('WIPE')
  })
  .strict()

export const IPC_EVENTS = {
  STATE_CHANGED: 'socialize:state-changed'
} as const

export const setLocalePayloadSchema = z
  .object({
    locale: localeSchema
  })
  .strict()

export const updateSettingsPayloadSchema = z
  .object({
    locale: localeSchema.optional(),
    idleLockMinutes: z.number().int().min(0).max(240).optional()
  })
  .strict()

export const createProfilePayloadSchema = z
  .object({
    platform: platformIdSchema,
    label: profileLabelSchema,
    telegramVariant: telegramVariantSchema.optional()
  })
  .strict()

export const updateProfilePayloadSchema = z
  .object({
    id: profileIdSchema,
    label: profileLabelSchema.optional(),
    telegramVariant: telegramVariantSchema.optional()
  })
  .strict()

export const reorderProfilesPayloadSchema = z
  .object({
    orderedIds: z.array(profileIdSchema).max(200)
  })
  .strict()

export const selectProfilePayloadSchema = z
  .object({
    id: profileIdSchema.nullable()
  })
  .strict()

export const setProfileSuspendedPayloadSchema = z
  .object({
    id: profileIdSchema,
    suspended: z.boolean()
  })
  .strict()

export const deleteProfilePayloadSchema = z
  .object({
    id: profileIdSchema
  })
  .strict()

export const viewBoundsPayloadSchema = z
  .object({
    x: z.number().finite().min(0).max(20000),
    y: z.number().finite().min(0).max(20000),
    width: z.number().finite().min(0).max(20000),
    height: z.number().finite().min(0).max(20000),
    visible: z.boolean()
  })
  .strict()
