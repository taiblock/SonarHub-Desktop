// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { getHotKeyConfig, onFocus, onKeyDown, onUpdateHotkey } from '@renderer/utils/ipc'
import { registerKeyEvent, createKeyEventHub, emitHotkeyAction } from './keyEvent'
// import { registerRendererEvents, unregisterRendererEvents } from './rendererEvent'
import { createAppEventHub } from './appEvent'

export const registerEvents = () => {
  window.lx.isEditingHotKey = false
  window.app_event = createAppEventHub()
  window.key_event = createKeyEventHub()

  const setHotkeyConfig = ({ local, global }: LX.HotKeyConfigAll) => {
    window.lx.appHotKeyConfig = {
      local,
      global,
    }
  }

  void getHotKeyConfig().then(setHotkeyConfig)

  onUpdateHotkey(({ params }) => {
    setHotkeyConfig(params)
  })

  onKeyDown(({ params: { key } }) => {
    const keyInfo = window.lx.appHotKeyConfig.global.keys[key]
    // 走统一出口：全局快捷键与软件内快捷键应当有同样的反馈，
    // 改造前这里直接 emit，只有软件内那条路能被订阅到。
    if (keyInfo) emitHotkeyAction(keyInfo.action)
  })

  onFocus(() => {
    window.app_event.focus()
  })

  registerKeyEvent()
  // registerRendererEvents()
}

// export const unregisterEvents = () => {
//   unregisterKeyEvent()
//   // unregisterRendererEvents()
// }

export { clearDownKeys } from './keyEvent'
// M4：快捷键动作的统一出口与订阅点。放在这里而不是让调用方直接摸 keyEvent.ts，
// 是因为「动作已触发」是应用级事件，不是键盘绑定实现的细节。
export { onHotkeyAction, emitHotkeyAction } from './keyEvent'

export type { AppEventTypes } from './appEvent'
export type { KeyEventTypes, HotkeySnapshot } from './keyEvent'

registerEvents()
