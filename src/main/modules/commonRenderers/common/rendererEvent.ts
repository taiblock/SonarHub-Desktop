// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { clipboard } from 'electron'
import { mainHandle, mainOn } from '@common/mainIpc'
import { CMMON_EVENT_NAME } from '@common/ipcNames'
import { getFonts } from '@main/utils/fontManage'

// 公共操作事件（公共，只注册一次）
export default () => {
  mainHandle<LX.AppSetting>(CMMON_EVENT_NAME.get_app_setting, async() => {
    return global.lx.appSetting
  })
  mainHandle<Partial<LX.AppSetting>>(CMMON_EVENT_NAME.set_app_setting, async({ params: config }) => {
    global.lx.event_app.update_config(config)
  })

  mainHandle<LX.EnvParams>(CMMON_EVENT_NAME.get_env_params, async() => {
    return global.envParams
  })

  mainOn(CMMON_EVENT_NAME.clear_env_params_deeplink, () => {
    global.envParams.deeplink = null
  })

  mainHandle<string[]>(CMMON_EVENT_NAME.get_system_fonts, async() => {
    return getFonts()
  })

  // 剪贴板必须走主进程：Electron 44 起渲染进程的 electron 模块不再导出 clipboard，
  // 而主进程的 clipboard 一直可用，且不受焦点/用户手势限制。
  mainHandle(CMMON_EVENT_NAME.read_clipboard_text, async() => {
    return clipboard.readText()
  })
  mainHandle<string>(CMMON_EVENT_NAME.write_clipboard_text, async({ params: text }) => {
    await clipboard.writeText(text)
  })
}

