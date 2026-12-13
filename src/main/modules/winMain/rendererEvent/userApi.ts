// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { WIN_MAIN_RENDERER_EVENT_NAME } from '@common/ipcNames'
import { mainHandle } from '@common/mainIpc'
import {
  getApiList,
  getRunningSourceId,
  importApi,
  updateApi,
  removeApi,
  setApi,
  getStatus,
  request,
  cancelRequest,
  setAllowShowUpdateAlert,
} from '@main/modules/userApi'
import { BrowserWindow, ipcMain, session } from 'electron'
import { getWebContents, sendEvent } from '@main/modules/winMain/main'
import { createGate, errorCode } from '@main/modules/userApi/audition/guard'
import { createBatchGate, batchCode } from '@main/modules/userApi/audition/batch'
import { createFileGate, codeOf } from '@main/modules/userApi/checkFiles'
import * as fileSourceHub from '../../../../renderer/utils/sourceHub'
import { importCheckedFiles, importVerifiedBatch, updateVerifiedCatalog, getLibraryRevision } from '@main/modules/userApi/utils'
import { createAutoGate, autoCode } from '@main/modules/userApi/audition/auto'
import { verifyAudio } from '@main/modules/userApi/audition/sandbox'

export default () => {
  // No second active source: the audition runs in a private sandbox, not in the singleton player.
  const execute = async(candidate: unknown, signal: AbortSignal) => verifyAudio({ BrowserWindow, session }, candidate, signal)
  const gate = createGate(execute)
  const batch = createBatchGate(execute, {
    list: getApiList,
    save: importVerifiedBatch,
    scope: () => JSON.stringify([
      global.lx.appSetting['common.sourceRepos'],
      global.lx.appSetting['common.sourceInstallOrigins'],
      global.lx.appSetting['common.apiSource'],
    ]),
  })
  const automatic = createAutoGate(execute, {
    list: getApiList,
    settings: () => global.lx.appSetting,
    active: getRunningSourceId,
    generation: getLibraryRevision,
    save: (rows: Parameters<typeof updateVerifiedCatalog>[0], fresh: () => void) => updateVerifiedCatalog(rows, fresh,
      id => id !== getRunningSourceId() && id !== global.lx.appSetting['common.apiSource']),
  })
  const fileGate = createFileGate({
    hub: fileSourceHub,
    list: getApiList,
    settings: () => global.lx.appSetting,
    active: getRunningSourceId,
    generation: getLibraryRevision,
    save: importCheckedFiles,
  })
  const owners = new WeakSet<Electron.WebContents>()
  function owner(event: Electron.IpcMainInvokeEvent) {
    const sender = getWebContents()
    if (event.sender !== sender || !event.senderFrame || event.senderFrame !== sender.mainFrame) throw Error('WINDOW')
    if (!owners.has(sender)) {
      owners.add(sender)
      const discard = () => { gate.cancel(sender, null); batch.cancel(sender, null); automatic.cancel(sender, null); fileGate.cancel(sender, null) }
      sender.once('destroyed', discard)
      sender.on('render-process-gone', discard)
      sender.on('did-start-navigation', (_e, _url, inPage, main) => { if (!inPage && main) discard() })
    }
    return sender
  }
  ipcMain.handle('personal-files:cancel', (event, ticket) => {
    if (typeof ticket === 'string' && ticket) fileGate.cancel(owner(event), ticket)
  })
  const fileRoutes = { inspect: fileGate.inspect, commit: fileGate.commit }
  for (const [name, route] of Object.entries(fileRoutes)) {
    ipcMain.handle('personal-files:' + name, async(event, input) => {
      try {
        const sender = owner(event)
        const result = await route(sender, input)
        if (!result || typeof result !== 'object') throw Error('STALE')
        return { ok: true, ...result }
      } catch (err) { return { ok: false, code: codeOf(err) } }
    })
  }
  ipcMain.handle('personal-audition:start', async(event, input) => {
    try {
      const sender = owner(event)
      batch.cancel(sender, null)
      automatic.cancel(sender, null)
      return { ok: true, ...await gate.start(sender, input) }
    } catch (err) { return { ok: false, code: errorCode(err) } }
  })
  ipcMain.handle('personal-audition:cancel', (event, ticket) => {
    if (typeof ticket === 'string' && ticket) {
      const sender = owner(event)
      gate.cancel(sender, ticket)
      batch.cancel(sender, ticket)
      automatic.cancel(sender, ticket)
    }
  })
  const autoRoutes = { open: automatic.open, test: automatic.test, commit: automatic.commit }
  for (const [name, route] of Object.entries(autoRoutes)) {
    ipcMain.handle('personal-audition:auto-' + name, async(event, input) => {
      try {
        const sender = owner(event)
        if (name === 'open') { gate.cancel(sender, null); batch.cancel(sender, null) }
        const result = await route(sender, input)
        if (!result || typeof result !== 'object') throw Error('UNVERIFIED')
        return { ok: true, ...result }
      } catch (err) { return { ok: false, code: autoCode(err) } }
    })
  }
  const batchRoutes = { open: batch.open, test: batch.test, finish: batch.finish, import: batch.commit }
  for (const [name, route] of Object.entries(batchRoutes)) {
    ipcMain.handle('personal-audition:batch-' + name, async(event, input) => {
      try {
        const sender = owner(event)
        if (name === 'open') { gate.cancel(sender, null); automatic.cancel(sender, null) }
        const answer = await route(sender, input)
        if (!answer || typeof answer !== 'object') throw Error('UNVERIFIED')
        return { ok: true, ...answer }
      } catch (err) { return { ok: false, code: batchCode(err) } }
    })
  }
  mainHandle<unknown, LX.UserApi.ImportUserApi>(WIN_MAIN_RENDERER_EVENT_NAME.import_user_api, async({ event, params }) => {
    const { script } = gate.consume(owner(event), params, false)
    if (getApiList().length >= 20) throw Error('LIMIT')
    return importApi(script)
  })

  mainHandle<string[], LX.UserApi.UserApiInfo[]>(WIN_MAIN_RENDERER_EVENT_NAME.remove_user_api, async({ params: apiIds }) => {
    return removeApi(apiIds)
  })

  mainHandle<unknown, LX.UserApi.ImportUserApi & { changed: boolean }>(WIN_MAIN_RENDERER_EVENT_NAME.update_user_api, async({ event, params }) => {
    const { id, script, origin, revision } = gate.consume(owner(event), params, true)
    return updateApi(id, script, { key: origin, sha: revision })
  })

  mainHandle<LX.UserApi.UserApiSetApiParams>(WIN_MAIN_RENDERER_EVENT_NAME.set_user_api, async({ params: apiId }) => {
    await setApi(apiId)
  })

  mainHandle<LX.UserApi.UserApiInfo[]>(WIN_MAIN_RENDERER_EVENT_NAME.get_user_api_list, async() => {
    return getApiList()
  })

  mainHandle<LX.UserApi.UserApiStatus>(WIN_MAIN_RENDERER_EVENT_NAME.get_user_api_status, async() => {
    return getStatus()
  })

  mainHandle<LX.UserApi.UserApiSetAllowUpdateAlertParams>(WIN_MAIN_RENDERER_EVENT_NAME.user_api_set_allow_update_alert, async({ params: { id, enable } }) => {
    setAllowShowUpdateAlert(id, enable)
  })

  mainHandle<LX.UserApi.UserApiRequestParams>(WIN_MAIN_RENDERER_EVENT_NAME.request_user_api, async({ params }) => {
    return request(params)
  })
  mainHandle<LX.UserApi.UserApiRequestCancelParams>(WIN_MAIN_RENDERER_EVENT_NAME.request_user_api_cancel, async({ params: requestKey }) => {
    cancelRequest(requestKey)
  })
}

export const sendStatusChange = (status: LX.UserApi.UserApiStatus) => {
  sendEvent(WIN_MAIN_RENDERER_EVENT_NAME.user_api_status, status)
}
export const sendShowUpdateAlert = (info: LX.UserApi.UserApiUpdateInfo) => {
  sendEvent(WIN_MAIN_RENDERER_EVENT_NAME.user_api_show_update_alert, info)
}
