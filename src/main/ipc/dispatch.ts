import {
  IPC_CHANNELS,
  type IpcChannel,
  emptyPayloadSchema,
  setLocalePayloadSchema,
  setupVaultPayloadSchema,
  unlockVaultPayloadSchema
} from '@shared/ipc'
import type { SocializeResult } from '@shared/types'
import type { VaultService } from '../vault/vault-service'

function validationError(message: string): SocializeResult<never> {
  return {
    ok: false,
    error: { code: 'VALIDATION_ERROR', message }
  }
}

/**
 * Pure IPC dispatcher shared between live ipcMain handlers and unit tests so
 * runtime payload validation is exercised identically without importing Electron.
 */
export async function dispatchIpcRequest(
  service: VaultService,
  channel: IpcChannel,
  rawPayload: unknown
): Promise<SocializeResult<unknown>> {
  try {
    switch (channel) {
      case IPC_CHANNELS.GET_STATE: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) return validationError('Unexpected payload for get-state')
        return await service.getState()
      }
      case IPC_CHANNELS.SETUP_VAULT: {
        const parsed = setupVaultPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid setup payload')
        }
        return await service.setupVault(parsed.data.masterPassword)
      }
      case IPC_CHANNELS.CONFIRM_RECOVERY_KEY: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for confirm-recovery-key')
        }
        return await service.confirmRecoveryKey()
      }
      case IPC_CHANNELS.UNLOCK_VAULT: {
        const parsed = unlockVaultPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid unlock payload')
        }
        return await service.unlockVault(parsed.data.masterPassword)
      }
      case IPC_CHANNELS.LOCK_VAULT: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) return validationError('Unexpected payload for lock-vault')
        return await service.lockVault()
      }
      case IPC_CHANNELS.SET_LOCALE: {
        const parsed = setLocalePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid locale payload')
        }
        return await service.setLocale(parsed.data.locale)
      }
      default:
        return validationError('Unknown IPC channel')
    }
  } catch {
    return {
      ok: false,
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected internal error' }
    }
  }
}
