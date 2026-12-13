import { mainSend } from '@common/mainIpc'
import { BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import fs from 'fs'
import path from 'node:path'
import { openDevTools as handleOpenDevTools } from '@main/utils'
import USER_API_RENDERER_EVENT_NAME from './rendererEvent/name'
import { getScript } from './utils'

let browserWindow: Electron.BrowserWindow | null = null

let html: string | null = null
let dir: string | null = null

const denyEvents = [
  'will-navigate',
  'will-redirect',
  'will-attach-webview',
  'will-prevent-unload',
  'media-started-playing',
] as const


export const getProxy = () => {
  if (global.lx.appSetting['network.proxy.enable'] && global.lx.appSetting['network.proxy.host']) {
    return {
      host: global.lx.appSetting['network.proxy.host'],
      port: global.lx.appSetting['network.proxy.port'],
    }
  }
  const envProxy = envParams.cmdParams['proxy-server']
  if (envProxy) {
    if (envProxy && typeof envProxy == 'string') {
      const [host, port = ''] = envProxy.split(':')
      return {
        host,
        port,
      }
    }
  }
  return {
    host: '',
    port: '',
  }
}
const handleUpdateProxy = (keys: Array<keyof LX.AppSetting>) => {
  if (keys.includes('network.proxy.enable') || (global.lx.appSetting['network.proxy.enable'] && keys.some(k => k.startsWith('network.proxy.')))) {
    sendEvent(USER_API_RENDERER_EVENT_NAME.proxyUpdate, getProxy())
  }
}

let generation = 0
export const isActiveSourceFrame = (event: Electron.IpcMainEvent) => {
  if (!browserWindow || browserWindow.isDestroyed()) return false
  return browserWindow.webContents === event.sender && event.senderFrame === event.sender.mainFrame
}

export const createWindow = async(userApi: LX.UserApi.UserApiInfo) => {
  const closing = closeWindow()
  const requestGeneration = generation
  await closing
  if (requestGeneration !== generation) return
  dir ??= process.env.NODE_ENV !== 'production' ? webpackUserApiPath : path.join(__dirname, 'userApi')

  if (!html) {
    // eslint-disable-next-line require-atomic-updates
    html = await fs.promises.readFile(path.join(dir, 'renderer/user-api.html'), 'utf8')
  }
  const script = await getScript(userApi.id)
  if (requestGeneration !== generation || global.lx.appSetting['common.apiSource'] !== userApi.id) return
  const preloadUrl = process.env.NODE_ENV !== 'production'
    ? `${path.join(__dirname, '../dist/user-api-preload.js')}`
    : `${path.join(__dirname, 'user-api-preload.js')}`
  // console.log(preloadUrl)

  /**
   * Initial window options
   */
  browserWindow = new BrowserWindow({
    // enableRemoteModule: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    roundedCorners: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      partition: 'sonar-active-source-' + randomUUID(),
      contextIsolation: true,
      // worldSafeExecuteJavaScript: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: false,

      spellcheck: false,
      autoplayPolicy: 'document-user-activation-required',
      enableWebSQL: false,
      disableDialogs: true,
      // nativeWindowOpen: false,
      webgl: false,
      images: false,

      preload: preloadUrl,
    },
  })

  for (const eventName of denyEvents) {
    // @ts-expect-error
    browserWindow.webContents.on(eventName, (event: Electron.Event) => {
      event.preventDefault()
    })
  }
  const own = browserWindow
  own.webContents.session.setPermissionCheckHandler(() => false)
  own.webContents.session.setPermissionRequestHandler((_wc, _permission, answer) => { answer(false) })
  own.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  own.once('closed', () => {
    if (browserWindow === own) {
      browserWindow = null
      global.lx.event_app.off('updated_config', handleUpdateProxy)
    }
  })
  own.once('ready-to-show', () => {
    if (requestGeneration !== generation || browserWindow !== own || own.isDestroyed() ||
        global.lx.appSetting['common.apiSource'] !== userApi.id) return
    global.lx.event_app.on('updated_config', handleUpdateProxy)
    mainSend(own, USER_API_RENDERER_EVENT_NAME.initEnv, { ...userApi, script, proxy: getProxy() })
  })
  try {
    await own.loadURL('data:text/html;charset=UTF-8,' + encodeURIComponent(html))
  } catch (err) {
    if (requestGeneration === generation) {
      await closeWindow()
      throw err
    }
  }
}

export const closeWindow = async() => {
  generation++
  global.lx.event_app.off('updated_config', handleUpdateProxy)
  const own = browserWindow
  browserWindow = null
  if (!own || own.isDestroyed()) return
  const privateSession = own.webContents.session
  own.destroy()
  // This session belongs only to this window, never to the player or its cookies.
  await Promise.allSettled([privateSession.clearAuthCache(), privateSession.clearStorageData(), privateSession.clearCache()])
}

export const sendEvent = <T = any>(name: string, params?: T) => {
  if (!browserWindow) return
  mainSend(browserWindow, name, params)
}

export const openDevTools = () => {
  if (!browserWindow) return
  handleOpenDevTools(browserWindow.webContents)
}
