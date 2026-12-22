import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type {
  AppStateSnapshot,
  CreateProfileInput,
  Locale,
  SetupVaultResult,
  SocializeBridge,
  SocializeResult,
  UpdateProfileInput,
  ViewBounds
} from '@shared/types'

const bridge: SocializeBridge = {
  getState: () =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_STATE) as Promise<SocializeResult<AppStateSnapshot>>,
  setupVault: (masterPassword: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETUP_VAULT, { masterPassword }) as Promise<
      SocializeResult<SetupVaultResult>
    >,
  confirmRecoveryKey: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CONFIRM_RECOVERY_KEY) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  unlockVault: (masterPassword: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.UNLOCK_VAULT, { masterPassword }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  lockVault: () =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCK_VAULT) as Promise<SocializeResult<AppStateSnapshot>>,
  resetPasswordWithRecovery: (recoveryKey: string, newMasterPassword: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.RESET_PASSWORD_WITH_RECOVERY, {
      recoveryKey,
      newMasterPassword
    }) as Promise<SocializeResult<SetupVaultResult>>,
  changeMasterPassword: (currentPassword: string, newMasterPassword: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CHANGE_MASTER_PASSWORD, {
      currentPassword,
      newMasterPassword
    }) as Promise<SocializeResult<AppStateSnapshot>>,
  wipeVault: (confirmation: 'WIPE') =>
    ipcRenderer.invoke(IPC_CHANNELS.WIPE_VAULT, { confirmation }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  setLocale: (locale: Locale) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_LOCALE, { locale }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  createProfile: (input: CreateProfileInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREATE_PROFILE, input) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  updateProfile: (input: UpdateProfileInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_PROFILE, input) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  reorderProfiles: (orderedIds: string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.REORDER_PROFILES, { orderedIds }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  selectProfile: (id: string | null) =>
    ipcRenderer.invoke(IPC_CHANNELS.SELECT_PROFILE, { id }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  setProfileSuspended: (id: string, suspended: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_PROFILE_SUSPENDED, { id, suspended }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  deleteProfile: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.DELETE_PROFILE, { id }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  setViewBounds: (bounds: ViewBounds) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_VIEW_BOUNDS, bounds) as Promise<SocializeResult<null>>
}

contextBridge.exposeInMainWorld('socialize', bridge)
