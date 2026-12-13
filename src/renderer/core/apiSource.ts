// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { activeSourceCache } from '@renderer/utils/activeSourceCache'
import { apiSource, qualityList, userApi } from '@renderer/store'
import { appSetting, setApiSource } from '@renderer/store/setting'
import { setUserApi as setUserApiAction } from '@renderer/utils/ipc'
import musicSdk from '@renderer/utils/musicSdk'
import apiSourceInfo from '@renderer/utils/musicSdk/api-source-info'

let prevId: string | null = null
let activation = 0
export const setUserApi = async(apiId: string) => {
  if (prevId == apiId) return
  const ticket = ++activation
  prevId = apiId
  activeSourceCache.select(apiId)
  if (!window.lx.apiInitPromise[1]) window.lx.apiInitPromise[2](false)
  if (window.lx.apiInitPromise[1]) {
    window.lx.apiInitPromise[0] = new Promise<boolean>(resolve => {
      window.lx.apiInitPromise[1] = false
      window.lx.apiInitPromise[2] = (result: boolean) => {
        window.lx.apiInitPromise[1] = true
        resolve(result)
      }
    })
  }

  if (/^user_api/.test(apiId)) {
    qualityList.value = {}
    userApi.status = false
    userApi.message = 'initing'

    await setUserApiAction(apiId).then(() => {
      if (ticket !== activation || prevId !== apiId) return
      apiSource.value = apiId
    }).catch(() => {
      if (ticket !== activation || prevId !== apiId) return
      if (!window.lx.apiInitPromise[1]) window.lx.apiInitPromise[2](false)
      userApi.status = false
      userApi.message = 'failed'
      let api = apiSourceInfo.find(api => !api.disabled)
      if (!api) return
      apiSource.value = api.id
      if (api.id != appSetting['common.apiSource']) setApiSource(api.id)
    })
  } else {
    // @ts-expect-error
    qualityList.value = musicSdk.supportQuality[apiId] ?? {}
    apiSource.value = apiId
    void setUserApiAction(apiId)
    if (!window.lx.apiInitPromise[1]) window.lx.apiInitPromise[2](true)
  }

  if (ticket !== activation || prevId !== apiId) return
  if (apiId != appSetting['common.apiSource']) setApiSource(apiId)
}
