import {
  IPC_CHANNELS,
  type IpcChannel,
  changePasswordPayloadSchema,
  createProfilePayloadSchema,
  deleteProfilePayloadSchema,
  downloadCapturedMediaPayloadSchema,
  emptyPayloadSchema,
  exportBackupPayloadSchema,
  importBackupPayloadSchema,
  navigateProfilePayloadSchema,
  profileScopedPayloadSchema,
  reorderProfilesPayloadSchema,
  resetWithRecoveryPayloadSchema,
  selectProfilePayloadSchema,
  setLocalePayloadSchema,
  setProfilePermissionPayloadSchema,
  setProfileSuspendedPayloadSchema,
  setupVaultPayloadSchema,
  testNetworkRoutePayloadSchema,
  unlockVaultPayloadSchema,
  updateProfilePayloadSchema,
  updateSettingsPayloadSchema,
  viewBoundsPayloadSchema,
  wipeVaultPayloadSchema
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
      case IPC_CHANNELS.UNLOCK_WITH_QUICK_UNLOCK: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for unlock-with-quick-unlock')
        }
        return await service.unlockWithQuickUnlock()
      }
      case IPC_CHANNELS.ENABLE_QUICK_UNLOCK: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for enable-quick-unlock')
        }
        return await service.enableQuickUnlock()
      }
      case IPC_CHANNELS.DISABLE_QUICK_UNLOCK: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for disable-quick-unlock')
        }
        return await service.disableQuickUnlock()
      }
      case IPC_CHANNELS.LOCK_VAULT: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) return validationError('Unexpected payload for lock-vault')
        return await service.lockVault()
      }
      case IPC_CHANNELS.RESET_PASSWORD_WITH_RECOVERY: {
        const parsed = resetWithRecoveryPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid recovery payload')
        }
        return await service.resetPasswordWithRecovery(
          parsed.data.recoveryKey,
          parsed.data.newMasterPassword
        )
      }
      case IPC_CHANNELS.CHANGE_MASTER_PASSWORD: {
        const parsed = changePasswordPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid password change payload')
        }
        return await service.changeMasterPassword(
          parsed.data.currentPassword,
          parsed.data.newMasterPassword
        )
      }
      case IPC_CHANNELS.WIPE_VAULT: {
        const parsed = wipeVaultPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Explicit wipe confirmation is required')
        }
        return await service.wipeVault(parsed.data.confirmation)
      }
      case IPC_CHANNELS.SET_LOCALE: {
        const parsed = setLocalePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid locale payload')
        }
        return await service.setLocale(parsed.data.locale)
      }
      case IPC_CHANNELS.UPDATE_SETTINGS: {
        const parsed = updateSettingsPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid settings payload')
        }
        return await service.updateSettings(parsed.data)
      }
      case IPC_CHANNELS.TEST_NETWORK_ROUTE: {
        const parsed = testNetworkRoutePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid network route')
        }
        return await service.testNetworkRoute(parsed.data.route)
      }
      case IPC_CHANNELS.CREATE_PROFILE: {
        const parsed = createProfilePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid profile payload')
        }
        return await service.createProfile(parsed.data)
      }
      case IPC_CHANNELS.UPDATE_PROFILE: {
        const parsed = updateProfilePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid profile update payload')
        }
        return await service.updateProfile(parsed.data)
      }
      case IPC_CHANNELS.REORDER_PROFILES: {
        const parsed = reorderProfilesPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid reorder payload')
        }
        return await service.reorderProfiles(parsed.data.orderedIds)
      }
      case IPC_CHANNELS.SELECT_PROFILE: {
        const parsed = selectProfilePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid profile selection payload')
        }
        return await service.selectProfile(parsed.data.id)
      }
      case IPC_CHANNELS.SET_PROFILE_SUSPENDED: {
        const parsed = setProfileSuspendedPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid suspend payload')
        }
        return await service.setProfileSuspended(parsed.data.id, parsed.data.suspended)
      }
      case IPC_CHANNELS.SET_PROFILE_PERMISSION: {
        const parsed = setProfilePermissionPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid permission payload')
        }
        return await service.setProfilePermission(
          parsed.data.id,
          parsed.data.permission,
          parsed.data.decision
        )
      }
      case IPC_CHANNELS.DELETE_PROFILE: {
        const parsed = deleteProfilePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid delete payload')
        }
        return await service.deleteProfile(parsed.data.id)
      }
      case IPC_CHANNELS.SET_VIEW_BOUNDS: {
        const parsed = viewBoundsPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid view bounds payload')
        }
        return service.setViewBounds(parsed.data)
      }
      case IPC_CHANNELS.EXPORT_BACKUP: {
        const parsed = exportBackupPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid export payload')
        }
        return await service.exportBackup(parsed.data.passphrase, parsed.data.includeSessions)
      }
      case IPC_CHANNELS.IMPORT_BACKUP: {
        const parsed = importBackupPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError(parsed.error.issues[0]?.message ?? 'Invalid import payload')
        }
        return await service.importBackup(parsed.data.passphrase)
      }
      case IPC_CHANNELS.CHECK_FOR_UPDATES: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for check-for-updates')
        }
        return await service.checkForUpdates()
      }
      case IPC_CHANNELS.GET_UPDATE_STATUS: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for get-update-status')
        }
        return service.getUpdateStatus()
      }
      case IPC_CHANNELS.DOWNLOAD_UPDATE: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for download-update')
        }
        return await service.downloadUpdate()
      }
      case IPC_CHANNELS.INSTALL_UPDATE: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for install-update')
        }
        return await service.installUpdate()
      }
      case IPC_CHANNELS.OPEN_UPDATE_RELEASE: {
        const parsed = emptyPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Unexpected payload for open-update-release')
        }
        return await service.openUpdateRelease()
      }
      case IPC_CHANNELS.LIST_CAPTURED_MEDIA: {
        const parsed = profileScopedPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid profile ID')
        }
        return service.listCapturedMedia(parsed.data.profileId)
      }
      case IPC_CHANNELS.CLEAR_CAPTURED_MEDIA: {
        const parsed = profileScopedPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid profile ID')
        }
        return service.clearCapturedMedia(parsed.data.profileId)
      }
      case IPC_CHANNELS.GET_CAPTURED_MEDIA_PREVIEW: {
        const parsed = downloadCapturedMediaPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid media preview payload')
        }
        return await service.getCapturedMediaPreview(parsed.data.profileId, parsed.data.mediaId)
      }
      case IPC_CHANNELS.DOWNLOAD_CAPTURED_MEDIA: {
        const parsed = downloadCapturedMediaPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid media download payload')
        }
        return await service.downloadCapturedMedia(parsed.data.profileId, parsed.data.mediaId)
      }
      case IPC_CHANNELS.COPY_PROFILE_SELECTION: {
        const parsed = profileScopedPayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid copy payload')
        }
        return service.copyProfileSelection(parsed.data.profileId)
      }
      case IPC_CHANNELS.NAVIGATE_PROFILE: {
        const parsed = navigateProfilePayloadSchema.safeParse(rawPayload)
        if (!parsed.success) {
          return validationError('Invalid navigation payload')
        }
        return service.navigateProfile(parsed.data.profileId, parsed.data.action)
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
