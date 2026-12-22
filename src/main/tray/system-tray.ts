import { Menu, Tray, nativeImage } from 'electron'

// Minimal 16x16 indigo shield PNG data URL so tray creation works without external icon files.
const TRAY_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWElEQVQ4T2NkoBAwUqifYdQAhtEwCkbBKBgFo2AUjALSDfhPjfD/HxD8/08c8F+D4H+GgR0MBP9xGYAhgE6D4P80Cv6Ta8B/SoT/09CgAfgvGgWjYBQMNgAAQ1Mf5T48T8wAAAAASUVORK5CYII='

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
