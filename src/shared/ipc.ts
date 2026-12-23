import { z } from 'zod'

export const IPC_CHANNELS = {
  GET_STATE: 'socialize:get-state',
  SETUP_VAULT: 'socialize:setup-vault',
  CONFIRM_RECOVERY_KEY: 'socialize:confirm-recovery-key',
  UNLOCK_VAULT: 'socialize:unlock-vault',
  UNLOCK_WITH_QUICK_UNLOCK: 'socialize:unlock-with-quick-unlock',
  ENABLE_QUICK_UNLOCK: 'socialize:enable-quick-unlock',
  DISABLE_QUICK_UNLOCK: 'socialize:disable-quick-unlock',
  LOCK_VAULT: 'socialize:lock-vault',
  RESET_PASSWORD_WITH_RECOVERY: 'socialize:reset-password-with-recovery',
  CHANGE_MASTER_PASSWORD: 'socialize:change-master-password',
  WIPE_VAULT: 'socialize:wipe-vault',
  SET_LOCALE: 'socialize:set-locale',
  UPDATE_SETTINGS: 'socialize:update-settings',
  TEST_NETWORK_ROUTE: 'socialize:test-network-route',
  CREATE_PROFILE: 'socialize:create-profile',
  UPDATE_PROFILE: 'socialize:update-profile',
  REORDER_PROFILES: 'socialize:reorder-profiles',
  SELECT_PROFILE: 'socialize:select-profile',
  SET_PROFILE_SUSPENDED: 'socialize:set-profile-suspended',
  SET_PROFILE_PERMISSION: 'socialize:set-profile-permission',
  DELETE_PROFILE: 'socialize:delete-profile',
  SET_VIEW_BOUNDS: 'socialize:set-view-bounds',
  EXPORT_BACKUP: 'socialize:export-backup',
  IMPORT_BACKUP: 'socialize:import-backup',
  CHECK_FOR_UPDATES: 'socialize:check-for-updates',
  GET_UPDATE_STATUS: 'socialize:get-update-status',
  DOWNLOAD_UPDATE: 'socialize:download-update',
  INSTALL_UPDATE: 'socialize:install-update',
  OPEN_UPDATE_RELEASE: 'socialize:open-update-release',
  LIST_CAPTURED_MEDIA: 'socialize:list-captured-media',
  CLEAR_CAPTURED_MEDIA: 'socialize:clear-captured-media',
  GET_CAPTURED_MEDIA_PREVIEW: 'socialize:get-captured-media-preview',
  DOWNLOAD_CAPTURED_MEDIA: 'socialize:download-captured-media',
  COPY_PROFILE_SELECTION: 'socialize:copy-profile-selection',
  NAVIGATE_PROFILE: 'socialize:navigate-profile'
} as const

export const IPC_EVENTS = {
  STATE_CHANGED: 'socialize:state-changed',
  BADGES_CHANGED: 'socialize:badges-changed',
  UPDATE_STATUS: 'socialize:update-status',
  MEDIA_COUNT_CHANGED: 'socialize:media-count-changed',
  OPEN_MEDIA_CAPTURE: 'socialize:open-media-capture'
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

export const proxyHostSchema = z
  .string()
  .trim()
  .min(1, 'Proxy host is required')
  .max(255, 'Proxy host is too long')
  .refine((value) => !/[\s/@?#]/.test(value), 'Enter only a hostname or IP address without protocol')

export const networkRouteSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('direct') }).strict(),
  z.object({ mode: z.literal('system') }).strict(),
  z
    .object({
      mode: z.literal('proxy'),
      protocol: z.enum(['http', 'socks5']),
      host: proxyHostSchema,
      port: z.number().int().min(1, 'Port must be 1–65535').max(65535, 'Port must be 1–65535'),
      username: z.string().max(255).optional(),
      password: z.string().max(255).optional()
    })
    .strict()
])

export const localeOverrideSchema = z
  .string()
  .trim()
  .min(2)
  .max(35)
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'Invalid locale tag (e.g. en-US)')

export const timezoneOverrideSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((tz) => {
    try {
      Intl.DateTimeFormat('en-US', { timeZone: tz })
      return true
    } catch {
      return false
    }
  }, 'Invalid IANA timezone (e.g. Europe/Berlin)')

export const profileIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid profile ID')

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

export const setLocalePayloadSchema = z
  .object({
    locale: localeSchema
  })
  .strict()

export const updateSettingsPayloadSchema = z
  .object({
    locale: localeSchema.optional(),
    idleLockMinutes: z.number().int().min(0).max(240).optional(),
    defaultNetworkRoute: networkRouteSchema.optional(),
    notificationPrivacyMode: z.boolean().optional(),
    autoCheckUpdates: z.boolean().optional()
  })
  .strict()

export const testNetworkRoutePayloadSchema = z
  .object({
    route: networkRouteSchema
  })
  .strict()

export const createProfilePayloadSchema = z
  .object({
    platform: platformIdSchema,
    label: profileLabelSchema,
    telegramVariant: telegramVariantSchema.optional(),
    networkRoute: networkRouteSchema.optional(),
    localeOverride: localeOverrideSchema.optional(),
    timezoneOverride: timezoneOverrideSchema.optional()
  })
  .strict()

export const updateProfilePayloadSchema = z
  .object({
    id: profileIdSchema,
    label: profileLabelSchema.optional(),
    telegramVariant: telegramVariantSchema.optional(),
    networkRoute: networkRouteSchema.nullable().optional(),
    localeOverride: localeOverrideSchema.nullable().optional(),
    timezoneOverride: timezoneOverrideSchema.nullable().optional()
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

export const permissionKindSchema = z.enum(['camera', 'microphone', 'screen', 'geolocation'])

export const permissionDecisionSchema = z.enum(['allow', 'deny'])

export const vaultSettingsSchema = z
  .object({
    locale: localeSchema,
    idleLockMinutes: z.number().int().min(0).max(240),
    defaultNetworkRoute: networkRouteSchema,
    notificationPrivacyMode: z.boolean().optional(),
    autoCheckUpdates: z.boolean().optional()
  })
  .strict()

export const accountProfileSchema = z
  .object({
    id: profileIdSchema,
    platform: platformIdSchema,
    label: profileLabelSchema,
    partitionId: z.string().min(1).max(160).regex(/^[a-zA-Z0-9:_-]+$/),
    telegramVariant: telegramVariantSchema.optional(),
    networkRoute: networkRouteSchema.optional(),
    localeOverride: localeOverrideSchema.optional(),
    timezoneOverride: timezoneOverrideSchema.optional(),
    permissions: z
      .object({
        camera: permissionDecisionSchema.optional(),
        microphone: permissionDecisionSchema.optional(),
        screen: permissionDecisionSchema.optional(),
        geolocation: permissionDecisionSchema.optional()
      })
      .strict()
      .optional(),
    order: z.number().int().min(0).max(10000),
    suspended: z.boolean(),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite()
  })
  .strict()

export const setProfilePermissionPayloadSchema = z
  .object({
    id: profileIdSchema,
    permission: permissionKindSchema,
    decision: permissionDecisionSchema.nullable()
  })
  .strict()

export const deleteProfilePayloadSchema = z
  .object({
    id: profileIdSchema
  })
  .strict()

export const exportBackupPayloadSchema = z
  .object({
    passphrase: masterPasswordSchema,
    includeSessions: z.boolean()
  })
  .strict()

export const importBackupPayloadSchema = z
  .object({
    passphrase: unlockPasswordSchema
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

export const profileScopedPayloadSchema = z
  .object({
    profileId: profileIdSchema
  })
  .strict()

export const downloadCapturedMediaPayloadSchema = z
  .object({
    profileId: profileIdSchema,
    mediaId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/)
  })
  .strict()

export const navigateProfilePayloadSchema = z
  .object({
    profileId: profileIdSchema,
    action: z.enum(['back', 'forward', 'reload'])
  })
  .strict()
