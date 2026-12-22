import { z } from 'zod'

export const IPC_CHANNELS = {
  GET_STATE: 'socialize:get-state',
  SETUP_VAULT: 'socialize:setup-vault',
  CONFIRM_RECOVERY_KEY: 'socialize:confirm-recovery-key',
  UNLOCK_VAULT: 'socialize:unlock-vault',
  LOCK_VAULT: 'socialize:lock-vault',
  SET_LOCALE: 'socialize:set-locale'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const MIN_MASTER_PASSWORD_LENGTH = 8
export const MAX_MASTER_PASSWORD_LENGTH = 512

export const localeSchema = z.enum(['fa', 'en'])

export const masterPasswordSchema = z
  .string()
  .min(MIN_MASTER_PASSWORD_LENGTH, 'Master Password must be at least 8 characters')
  .max(MAX_MASTER_PASSWORD_LENGTH, 'Master Password is too long')

export const unlockPasswordSchema = z
  .string()
  .min(1, 'Master Password is required')
  .max(MAX_MASTER_PASSWORD_LENGTH, 'Master Password is too long')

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

export const setLocalePayloadSchema = z
  .object({
    locale: localeSchema
  })
  .strict()
