import { ipcMain, type WebContents } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type { VaultService } from '../vault/vault-service'
import { dispatchIpcRequest } from './dispatch'

export function registerIpcHandlers(
  service: VaultService,
  getTrustedWebContents?: () => WebContents | null
): void {
  for (const channel of Object.values(IPC_CHANNELS)) {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (event, rawPayload: unknown) => {
      if (getTrustedWebContents) {
        const trusted = getTrustedWebContents()
        if (!trusted || event.sender !== trusted || event.senderFrame !== trusted.mainFrame) {
          return {
            ok: false,
            error: { code: 'VALIDATION_ERROR', message: 'Unauthorized IPC sender' }
          }
        }
      }
      return dispatchIpcRequest(service, channel, rawPayload)
    })
  }
}
