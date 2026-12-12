import { reactive } from '@common/utils/vueTools'

/**
 * 快捷键浮层提示。
 *
 * 改动前按快捷键只有「声音变了 / 界面某个角落变了」这一种反馈。在托盘状态、
 * 播放详情页、或最小化后重新聚焦的瞬间，用户没办法确认「我刚才那一下到底生效没」。
 * 这个 store 负责把「动作已执行」这件事画到屏幕上。
 *
 * 刻意不做成通用 toast：播放器的提示几乎总是「一个动作 + 一个当前状态」
 * （暂停了 / 音量 64% / 已收藏），形态固定，做成通用组件反而要多写一层配置。
 */

export type HotkeyToastIcon =
  | 'play'
  | 'pause'
  | 'prev'
  | 'next'
  | 'volume'
  | 'volume-low'
  | 'mute'
  | 'heart'
  | 'heart-outline'
  | 'dislike'
  | 'seek-forward'
  | 'seek-backward'

export interface HotkeyToastState {
  visible: boolean
  /** 稳定标识。同一个 key 连续触发（长按音量键）只更新文案、不重播入场动画 */
  key: string
  title: string
  subtitle: string
  icon: HotkeyToastIcon
}

export const hotkeyToastState = window.lxData.hotkeyToast = reactive<HotkeyToastState>({
  visible: false,
  key: '',
  title: '',
  subtitle: '',
  icon: 'play',
})

export interface HotkeyToastPayload {
  key: string
  title: string
  icon: HotkeyToastIcon
  /**
   * 副标题可以稍后补上。
   *
   * 切歌要等 `playNext` 内部的 `await filterList` 走完才算真的换了歌，
   * 而快捷键动作是在 emit 之后同步通知的 —— 那一刻读到的还是上一首。
   * 所以这里接受一个取值函数：返回 null 表示「还没准备好」，下一帧再问。
   */
  resolveSubtitle?: () => string | null
  duration?: number
}

const DEFAULT_DURATION = 1500
/** 副标题最多等 30 帧（约 500ms）。切歌真加载不动时不能一直挂着 */
const SUBTITLE_MAX_FRAMES = 30

let hideTimer: ReturnType<typeof setTimeout> | null = null
let rafId = 0

const stopPolling = () => {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
}

export const dismissHotkeyToast = () => {
  stopPolling()
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  hotkeyToastState.visible = false
}

export const showHotkeyToast = (payload: HotkeyToastPayload) => {
  hotkeyToastState.key = payload.key
  hotkeyToastState.title = payload.title
  hotkeyToastState.icon = payload.icon
  hotkeyToastState.subtitle = ''
  // 已经在显示时改文案不会重播入场动画 —— 长按音量键是连续的阶跃，
  // 每次都弹一遍会有闪烁感，所以只让数字跳。
  hotkeyToastState.visible = true

  stopPolling()
  if (payload.resolveSubtitle) {
    const resolveSubtitle = payload.resolveSubtitle
    let frame = 0
    const tick = () => {
      const text = resolveSubtitle()
      if (text) {
        hotkeyToastState.subtitle = text
        rafId = 0
        return
      }
      if (++frame >= SUBTITLE_MAX_FRAMES) {
        rafId = 0
        return
      }
      rafId = requestAnimationFrame(tick)
    }
    tick()
  }

  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(dismissHotkeyToast, payload.duration ?? DEFAULT_DURATION)
}
