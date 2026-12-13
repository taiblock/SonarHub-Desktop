// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { closeWindow } from './main'
import { getUserApis, importApi as handleImportApi, updateApi as handleUpdateApi, removeApi as handleRemoveApi, setAllowShowUpdateAlert as saveAllowShowUpdateAlert } from './utils'
import { loadApi, endSelection, setAllowShowUpdateAlert as setRendererEventAllowShowUpdateAlert, init } from './rendererEvent/rendererEvent'

let userApiId: string | null
let selection = 0

export const getApiList = getUserApis
export const getRunningSourceId = () => userApiId

export const importApi = async(script: string): Promise<LX.UserApi.ImportUserApi> => {
  return {
    apiInfo: await handleImportApi(script),
    apiList: getUserApis(),
  }
}
export const updateApi = async(id: string, script: string, source?: LX.UserApi.UserApiInfo['personalOrigin']): Promise<LX.UserApi.ImportUserApi & { changed: boolean }> => {
  // A replacement is never an activation. Refuse even while the renderer is switching contexts.
  if (id === userApiId || id === global.lx.appSetting['common.apiSource']) throw new Error('ACTIVE_SOURCE')
  const { apiInfo, changed } = await handleUpdateApi(id, script, () => id === userApiId || id === global.lx.appSetting['common.apiSource'], source)
  return {
    apiInfo,
    apiList: getUserApis(),
    changed,
  }
}

export const removeApi = async(ids: string[]): Promise<LX.UserApi.UserApiInfo[]> => {
  handleRemoveApi(ids)
  if (userApiId && ids.includes(userApiId)) {
    userApiId = null
    endSelection()
    await closeWindow()
  }
  return getUserApis()
}

export const setApi = async(id: string) => {
  if (global.lx.appSetting['common.apiSource'] !== id) return
  const change = ++selection
  endSelection()
  if (userApiId) {
    userApiId = null
    await closeWindow()
  }
  if (change !== selection || global.lx.appSetting['common.apiSource'] !== id) return
  const apiList = getUserApis()
  if (!apiList.some(a => a.id === id)) {
    if (/^user_api_/.test(id)) throw new Error('SOURCE_NOT_FOUND')
    return
  }
  // Selection generation and local settings were both rechecked after the await.
  // eslint-disable-next-line require-atomic-updates
  userApiId = id
  await loadApi(id)
}

export const setAllowShowUpdateAlert = (id: string, enable: boolean) => {
  saveAllowShowUpdateAlert(id, enable)
  setRendererEventAllowShowUpdateAlert(id, enable)
}


export * from './rendererEvent/rendererEvent'

export default () => {
  init()

  global.lx.event_app.on('main_window_close', () => {
    endSelection()
    void closeWindow()
  })
}
