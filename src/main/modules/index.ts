// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import registerUserApi from './userApi'
import registerWinMain from './winMain'
import registerHotKey from './hotKey'
import registerTray from './tray'
import registerAppMenu from './appMenu'
import registerWinLyric from './winLyric'
import registerCommonRenderers from './commonRenderers'
import registerPlayHistory from './playHistory'

let isRegistered = false
export default () => {
  if (isRegistered) return
  registerUserApi()
  registerCommonRenderers()
  registerWinMain()
  registerHotKey()
  registerTray()
  registerAppMenu()
  registerWinLyric()
  // M1 · 播放历史。必须最后注册：它在 before-quit 上挂落盘钩子，
  // 挂早了会被后面模块的注册流程覆盖不掉，挂晚了才保证是「最后写盘」。
  registerPlayHistory()
  isRegistered = true
}
