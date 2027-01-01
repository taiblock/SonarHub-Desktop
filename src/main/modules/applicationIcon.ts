import path from 'node:path'
import { applicationIconFileName } from '@common/appIcon'

export const getApplicationIconPath = (staticRoot: string, value: unknown, variant?: unknown) =>
  path.join(staticRoot, 'images', 'app-icons', applicationIconFileName(value, variant))

export const bindWindowApplicationIcon = (win: Electron.BrowserWindow) => {
  const events = global.lx.event_app
  const update = (keys: Array<keyof LX.AppSetting>) => {
    if (keys.includes('common.applicationIcon') && !win.isDestroyed()) {
      win.setIcon(getApplicationIconPath(global.staticPath, global.lx.appSetting['common.applicationIcon']))
    }
  }
  events.on('updated_config', update)
  win.once('closed', () => { events.off('updated_config', update) })
}
