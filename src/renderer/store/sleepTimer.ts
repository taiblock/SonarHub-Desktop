// M1 · 睡眠定时器。
//
// 只有两种模式：按时长、按曲目数。
//
// 没有做 Alger 那套「播完当前列表」：这个播放器默认就是「列表播完即停」，
// 那个档位在默认设置下和「什么都不做」是同一件事，多一个选项只是多一次犹豫。
//
// 淡出用 plugins/player 的 setVolume 而不是 store 里的 volume ——
// store 的 volume 被 useVolume.ts 用 watch 盯着，每次改动都会 debounce 保存进设置。
// 拿它做淡出，用户设置里的音量会被改成 0，第二天打开软件发现没声音。

import { reactive, watch } from '@common/utils/vueTools'
import { pause } from '@renderer/core/player'
import { setVolume as setPlayerVolume } from '@renderer/plugins/player'
import { playMusicInfo } from '@renderer/store/player/state'
import { volume } from '@renderer/store/player/volume'

export type SleepMode = 'off' | 'time' | 'songs'

export const sleepTimerState = reactive({
  mode: 'off' as SleepMode,
  /** 定时模式：结束时刻（毫秒时间戳）。 */
  endAt: 0,
  /** 定时模式：剩余秒数，每秒刷新。 */
  remainSec: 0,
  /** 曲目模式：还剩几首。 */
  remainSongs: 0,
  /** 正在淡出。用来禁用按钮，避免连续触发两次暂停。 */
  stopping: false,
})

let tickTimer: ReturnType<typeof setInterval> | null = null

const clearTick = (): void => {
  if (tickTimer == null) return
  clearInterval(tickTimer)
  tickTimer = null
}

const FADE_STEPS = 18

/**
 * 淡出再暂停。
 *
 * 直接 pause 会让声音「啪」地断掉 —— 戴着耳机的用户会被那一下惊到，
 * 而这恰恰是睡眠定时最常出现的使用场景。1.2 秒的线性淡出足够软。
 */
const fadeOutAndPause = async(): Promise<void> => {
  if (sleepTimerState.stopping) return
  sleepTimerState.stopping = true
  const base = volume.value
  try {
    for (let step = 1; step <= FADE_STEPS; step++) {
      setPlayerVolume(base * (1 - step / FADE_STEPS))
      await new Promise(resolve => setTimeout(resolve, 65))
    }
    pause()
  } finally {
    // 用最新的音量恢复：淡出这一秒多里用户可能刚调过音量条
    setPlayerVolume(volume.value)
    sleepTimerState.stopping = false
  }
}

const sleepNow = async(): Promise<void> => {
  cancelSleepTimer()
  await fadeOutAndPause()
}

export const cancelSleepTimer = (): void => {
  clearTick()
  sleepTimerState.mode = 'off'
  sleepTimerState.endAt = 0
  sleepTimerState.remainSec = 0
  sleepTimerState.remainSongs = 0
}

/** 按分钟定时。剩余时间每秒刷新，到点淡出暂停。 */
export const startSleepByTime = (minutes: number): void => {
  cancelSleepTimer()
  sleepTimerState.mode = 'time'
  sleepTimerState.endAt = Date.now() + minutes * 60 * 1000
  sleepTimerState.remainSec = minutes * 60
  tickTimer = setInterval(() => {
    const left = Math.max(0, Math.round((sleepTimerState.endAt - Date.now()) / 1000))
    sleepTimerState.remainSec = left
    if (left <= 0) void sleepNow()
  }, 1000)
}

/** 按曲目数：当前这首播完后，再放 n-1 首就停。 */
export const startSleepBySongs = (count: number): void => {
  cancelSleepTimer()
  sleepTimerState.mode = 'songs'
  sleepTimerState.remainSongs = count
}

/** 把剩余时间格式化成 mm:ss（超过一小时给 h:mm:ss）。 */
export const formatRemain = (sec: number): string => {
  if (sec <= 0) return '00:00'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n: number): string => (n < 10 ? '0' + String(n) : String(n))
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

let inited = false
/** 在应用初始化里调用一次：曲目切换时递减剩余首数。 */
export const initSleepTimer = (): void => {
  if (inited) return
  inited = true
  watch(() => {
    const info = playMusicInfo.musicInfo
    return info != null && 'id' in info ? info.id : null
  }, () => {
    if (sleepTimerState.mode !== 'songs') return
    sleepTimerState.remainSongs -= 1
    if (sleepTimerState.remainSongs <= 0) void sleepNow()
  })
}
