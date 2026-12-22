import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type {
  AppStateSnapshot,
  Locale,
  SetupVaultResult,
  SocializeBridge,
  SocializeResult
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
  setLocale: (locale: Locale) =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_LOCALE, { locale }) as Promise<
      SocializeResult<AppStateSnapshot>
    >
}

contextBridge.exposeInMainWorld('socialize', bridge)
