import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, IPC_EVENTS } from '@shared/ipc'
import type {
  AppStateSnapshot,
  BackupExportResult,
  BackupImportResult,
  CreateProfileInput,
  Locale,
  NetworkRoute,
  NetworkTestResult,
  PermissionDecision,
  PermissionKind,
  SetupVaultResult,
  SocializeBridge,
  SocializeResult,
  UpdateCheckResult,
  UpdateProfileInput,
  UpdateStatus,
  VaultSettings,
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
  unlockWithQuickUnlock: () =>
    ipcRenderer.invoke(IPC_CHANNELS.UNLOCK_WITH_QUICK_UNLOCK) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  enableQuickUnlock: () =>
    ipcRenderer.invoke(IPC_CHANNELS.ENABLE_QUICK_UNLOCK) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  disableQuickUnlock: () =>
    ipcRenderer.invoke(IPC_CHANNELS.DISABLE_QUICK_UNLOCK) as Promise<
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
  updateSettings: (settings: Partial<VaultSettings>) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, settings) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  testNetworkRoute: (route: NetworkRoute) =>
    ipcRenderer.invoke(IPC_CHANNELS.TEST_NETWORK_ROUTE, { route }) as Promise<
      SocializeResult<NetworkTestResult>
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
  setProfilePermission: (
    id: string,
    permission: PermissionKind,
    decision: PermissionDecision | null
  ) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_PROFILE_PERMISSION, { id, permission, decision }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  deleteProfile: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.DELETE_PROFILE, { id }) as Promise<
      SocializeResult<AppStateSnapshot>
    >,
  setViewBounds: (bounds: ViewBounds) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_VIEW_BOUNDS, bounds) as Promise<SocializeResult<null>>,
  exportBackup: (passphrase: string, includeSessions: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_BACKUP, { passphrase, includeSessions }) as Promise<
      SocializeResult<BackupExportResult>
    >,
  importBackup: (passphrase: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_BACKUP, { passphrase }) as Promise<
      SocializeResult<BackupImportResult>
    >,
  checkForUpdates: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CHECK_FOR_UPDATES) as Promise<
      SocializeResult<UpdateCheckResult>
    >,
  onStateChanged: (listener: (snapshot: AppStateSnapshot) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: AppStateSnapshot) => {
      listener(snapshot)
    }
    ipcRenderer.on(IPC_EVENTS.STATE_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.STATE_CHANGED, handler)
    }
  },
  onBadgesChanged: (listener: (counts: Record<string, number>) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, counts: Record<string, number>) => {
      listener(counts)
    }
    ipcRenderer.on(IPC_EVENTS.BADGES_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.BADGES_CHANGED, handler)
    }
  },
  getUpdateStatus: () =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_UPDATE_STATUS) as Promise<SocializeResult<UpdateStatus>>,
  downloadUpdate: () =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_UPDATE) as Promise<SocializeResult<UpdateStatus>>,
  installUpdate: () =>
    ipcRenderer.invoke(IPC_CHANNELS.INSTALL_UPDATE) as Promise<SocializeResult<null>>,
  openUpdateRelease: () =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_UPDATE_RELEASE) as Promise<SocializeResult<null>>,
  onUpdateStatus: (listener: (status: UpdateStatus) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => {
      listener(status)
    }
    ipcRenderer.on(IPC_EVENTS.UPDATE_STATUS, handler)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.UPDATE_STATUS, handler)
    }
  }
}

contextBridge.exposeInMainWorld('socialize', bridge)
