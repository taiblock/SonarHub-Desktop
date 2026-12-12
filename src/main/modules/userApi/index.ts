// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { closeWindow } from './main'
import { getUserApis, importApi as handleImportApi, updateApi as handleUpdateApi, removeApi as handleRemoveApi, setAllowShowUpdateAlert as saveAllowShowUpdateAlert } from './utils'
import { loadApi, setAllowShowUpdateAlert as setRendererEventAllowShowUpdateAlert, init } from './rendererEvent/rendererEvent'

let userApiId: string | null

export const getApiList = getUserApis

export const importApi = async(script: string): Promise<LX.UserApi.ImportUserApi> => {
  return {
    apiInfo: await handleImportApi(script),
    apiList: getUserApis(),
  }
}
export const updateApi = async(id: string, script: string): Promise<LX.UserApi.ImportUserApi & { changed: boolean }> => {
  const { apiInfo, changed } = await handleUpdateApi(id, script)
  // 更新的是当前正在跑的源时重建窗口，让新脚本立即生效（createWindow 内部会先 closeWindow）
  if (changed && userApiId === id) await loadApi(id)
  return {
    apiInfo,
    apiList: getUserApis(),
    changed,
  }
}

export const removeApi = async(ids: string[]): Promise<LX.UserApi.UserApiInfo[]> => {
  if (userApiId && ids.includes(userApiId)) {
    userApiId = null
    await closeWindow()
  }
  handleRemoveApi(ids)
  return getUserApis()
}

export const setApi = async(id: string) => {
  if (userApiId) {
    userApiId = null
    await closeWindow()
  }
  const apiList = getUserApis()
  if (!apiList.some(a => a.id === id)) return
  userApiId ||= id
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
    void closeWindow()
  })
}
