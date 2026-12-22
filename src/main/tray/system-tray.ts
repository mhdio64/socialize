import { Menu, Tray, nativeImage } from 'electron'
import { TRAY_ICON_DATA_URL } from './tray-icon-data'

export interface SystemTrayOptions {
  onShow: () => void
  onLock: () => void
  onQuit: () => void
}

export function createSystemTray(options: SystemTrayOptions): Tray {
  const icon = nativeImage.createFromDataURL(TRAY_ICON_DATA_URL)
  const tray = new Tray(icon)
  tray.setToolTip('Socialize')

  const menu = Menu.buildFromTemplate([
    {
      label: 'Show Socialize',
      click: options.onShow
    },
    {
      label: 'Lock Vault (Strict Lock)',
      click: options.onLock
    },
    { type: 'separator' },
    {
      label: 'Quit Socialize',
      click: options.onQuit
    }
  ])

  tray.setContextMenu(menu)
  tray.on('click', options.onShow)
  return tray
}
