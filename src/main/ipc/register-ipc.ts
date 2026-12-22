import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type { VaultService } from '../vault/vault-service'
import { dispatchIpcRequest } from './dispatch'

export function registerIpcHandlers(service: VaultService): void {
  for (const channel of Object.values(IPC_CHANNELS)) {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (_event, rawPayload: unknown) =>
      dispatchIpcRequest(service, channel, rawPayload)
    )
  }
}
