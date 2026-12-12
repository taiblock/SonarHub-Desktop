// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import keyBind from '../utils/keyBind'
import { HOTKEY_COMMON } from '@common/hotKey'
import Event from './Event'
import { appSetting } from '@renderer/store/setting'
import { isPlay, musicInfo } from '@renderer/store/player/state'

declare class keyEventTypes extends Event {
  on(event: string, listener: (event: LX.KeyDownEevent) => any): void
  off(event: string, listener: (event: LX.KeyDownEevent) => any): void
}

export type KeyEventTypes = keyEventTypes

export const createKeyEventHub = (): keyEventTypes => {
  return new Event()
}

window.lx.isEditingHotKey = false
// let appHotKeyConfig: LX.HotKeyConfigAll = window.lx.appHotKeyConfig

/**
 * 快捷键动作被触发时的快照。
 *
 * 有些动作在 emit 返回时已经来不及读「结果」了 —— `playNext` 里要 await 取 URL，
 * `toggle_play` 在「空 URL」分支会重新取流。所以把**操作前**的状态一并交出去，
 * 订阅方据此判断用户的意图，而不是去猜异步落地后的结果。
 */
export interface HotkeySnapshot {
  isPlay: boolean
  /** 动作前的歌曲 id。切歌提示据此判断「真的换了一首」还是「没有下一首」 */
  musicId: string | null
}

type HotkeyActionTap = (action: string, before: HotkeySnapshot) => void

const actionTaps = new Set<HotkeyActionTap>()

/**
 * 订阅「任意快捷键动作已触发」。
 *
 * 改造前 `window.key_event.emit(action)` 直接写在两处（本文件与 event/index.ts 的
 * 全局快捷键入口）。想在「按了快捷键」时做点统一的事，只能去每个 handler 里各写一行 ——
 * 而快捷键是用户可自定义的，handler 会漏。收成一个出口之后，一处订阅覆盖全部。
 *
 * @returns 取消订阅
 */
export const onHotkeyAction = (tap: HotkeyActionTap) => {
  actionTaps.add(tap)
  return () => {
    actionTaps.delete(tap)
  }
}

export const emitHotkeyAction = (action: string) => {
  const before: HotkeySnapshot = {
    isPlay: isPlay.value,
    musicId: musicInfo.id,
  }
  window.key_event.emit(action)
  if (!actionTaps.size) return
  for (const tap of actionTaps) tap(action, before)
}

export const registerKeyEvent = () => {
  keyBind.bindKey((key, eventKey, type, event, keys, isEditing) => {
    // console.log(`key_${key}_${type}`)
    window.app_event.keyDown({ event, keys, key, eventKey, type })
    // console.log(event, key)
    // console.log(key, eventKey, type, event, keys)
    if (window.lx.isEditingHotKey || (isEditing && type == 'down') || event?.lx_handled) return
    if (event && window.lx.appHotKeyConfig.local.enable && window.lx.appHotKeyConfig.local.keys[key] && (key != 'escape' || !((event.target as HTMLElement).classList.contains('ignore-esc')))) {
      // console.log(key, eventKey, type, keys, isEditing)
      event.preventDefault()
      if (type == 'up') return

      // 软件内快捷键的最小化触发时
      // 如果已启用托盘，则隐藏程序，否则最小化程序 https://github.com/lyswhut/lx-music-desktop/issues/603
      if (window.lx.appHotKeyConfig.local.keys[key].action == HOTKEY_COMMON.min.action && appSetting['tray.enable']) {
        emitHotkeyAction(HOTKEY_COMMON.hide_toggle.action)
        return
      }

      emitHotkeyAction(window.lx.appHotKeyConfig.local.keys[key].action)
      return
    }
    // console.log(`key_${key}_${type}`)
    window.key_event.emit(`key_${key}_${type}`, { event, keys, key, eventKey, type })
    if (key != eventKey) window.key_event.emit(`key_${eventKey}_${type}`, { event, keys, key, eventKey, type })
  })
}

export const unregisterKeyEvent = () => {
  keyBind.unbindKey()
}

export const clearDownKeys = () => {
  keyBind.clearDownKeys()
}
