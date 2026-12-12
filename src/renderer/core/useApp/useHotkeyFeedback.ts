import { HOTKEY_PLAYER, HOTKEY_SEEK_STEP } from '@common/hotKey'
import { onBeforeUnmount } from '@common/utils/vueTools'
import { onHotkeyAction, type HotkeySnapshot } from '@renderer/event'
import { showHotkeyToast } from '@renderer/store/hotkeyToast'
import { musicInfo, playMusicInfo } from '@renderer/store/player/state'
import { isMute, volume } from '@renderer/store/player/volume'

/**
 * 快捷键浮层提示的动作表。
 *
 * 为什么只覆盖播放类动作，不做「所有快捷键都弹」：
 * - 窗口类（最小化 / 隐藏 / 关闭）触发后窗口本身就变了，再弹一条是废话；
 * - 「聚焦搜索框」的反馈就是光标跳进去，弹字反倒多余；
 * - 桌面歌词那三个动作由歌词窗口自己处理，主窗口这里根本收不到。
 *
 * 所以真正需要「确认」的，只有那些**在托盘状态、播放详情页、最小化后重新聚焦时
 * 肉眼看不到结果**的动作 —— 也就是下面这十一个。
 */

const t = (key: string, params?: Record<string, string | number>) => window.i18n.t(key as any, params as any)

/** 「歌名 · 歌手」，没有歌时返回 null */
const trackName = () => {
  if (!musicInfo.id) return null
  return musicInfo.singer ? `${musicInfo.name} · ${musicInfo.singer}` : musicInfo.name
}
const hasMusic = () => playMusicInfo.musicInfo != null

/**
 * 切歌后的新歌名。
 *
 * `next` / `prev` 是异步的（`playNext` 里要 await 取 URL），动作通知发出那一刻
 * 读到的还是上一首。所以交给提示层按帧问：歌变了才返回，没变就继续等
 * —— 一直等到它自己放弃（约 500ms）说明确实没切过去，那副标题就空着。
 */
const changedTrackName = (before: HotkeySnapshot) => () => {
  const name = trackName()
  return name != null && musicInfo.id !== before.musicId ? name : null
}

const volumeIcon = () => volume.value < 0.35 ? 'volume-low' as const : 'volume' as const

const handleAction = (action: string, before: HotkeySnapshot) => {
  switch (action) {
    case HOTKEY_PLAYER.toggle_play.action: {
      // 没歌可播时 `play()` 会直接 return —— 那时说「正在播放」是谎报。
      // 反过来用 before.isPlay 判断意图而不是读结果：从暂停恢复到播放时，
      // 若当前 URL 已被清空，`play()` 会先重新取流再播，emit 返回那一刻 isPlay 仍是 false。
      if (!before.isPlay && !hasMusic()) return
      showHotkeyToast(before.isPlay
        ? { key: 'toggle_play', title: t('hotkey_toast_paused'), icon: 'pause', resolveSubtitle: trackName }
        : { key: 'toggle_play', title: t('hotkey_toast_playing'), icon: 'play', resolveSubtitle: trackName })
      return
    }
    case HOTKEY_PLAYER.next.action: {
      if (!hasMusic()) return
      showHotkeyToast({
        key: 'next',
        title: t('hotkey_toast_next'),
        icon: 'next',
        resolveSubtitle: changedTrackName(before),
      })
      return
    }
    case HOTKEY_PLAYER.prev.action: {
      if (!hasMusic()) return
      showHotkeyToast({
        key: 'prev',
        title: t('hotkey_toast_prev'),
        icon: 'prev',
        resolveSubtitle: changedTrackName(before),
      })
      return
    }
    // 上升 / 下降 / 静音共用一个浮层：用户交替按上下调音量时，
    // 应该看到同一个数字在跳，而不是一个个浮层叠起来。
    case HOTKEY_PLAYER.volume_up.action:
    case HOTKEY_PLAYER.volume_down.action: {
      showHotkeyToast({
        key: 'volume',
        title: t('hotkey_toast_volume', { value: Math.round(volume.value * 100) }),
        icon: volumeIcon(),
      })
      return
    }
    case HOTKEY_PLAYER.volume_mute.action: {
      showHotkeyToast(isMute.value
        ? { key: 'volume', title: t('hotkey_toast_mute'), icon: 'mute' }
        : { key: 'volume', title: t('hotkey_toast_unmute'), icon: volumeIcon() })
      return
    }
    case HOTKEY_PLAYER.music_love.action: {
      if (!hasMusic()) return
      showHotkeyToast({
        key: 'collect',
        title: t('hotkey_toast_love'),
        icon: 'heart',
        resolveSubtitle: trackName,
      })
      return
    }
    case HOTKEY_PLAYER.music_unlove.action: {
      if (!hasMusic()) return
      showHotkeyToast({
        key: 'collect',
        title: t('hotkey_toast_unlove'),
        icon: 'heart-outline',
        resolveSubtitle: trackName,
      })
      return
    }
    case HOTKEY_PLAYER.music_dislike.action: {
      if (!hasMusic()) return
      showHotkeyToast({
        key: 'dislike',
        title: t('hotkey_toast_dislike'),
        icon: 'dislike',
        resolveSubtitle: trackName,
      })
      return
    }
    // 快进 / 快退不带「跳到 01:23」—— 播放进度本身会跟着变，
    // 而托盘状态下这个浮层的作用是「确认那一下生效了」，不是报时间。
    case HOTKEY_PLAYER.seekforward.action: {
      showHotkeyToast({
        key: 'seek',
        title: t('hotkey_toast_seek_forward', { step: HOTKEY_SEEK_STEP }),
        icon: 'seek-forward',
      })
      return
    }
    case HOTKEY_PLAYER.seekbackward.action: {
      showHotkeyToast({
        key: 'seek',
        title: t('hotkey_toast_seek_backward', { step: HOTKEY_SEEK_STEP }),
        icon: 'seek-backward',
      })
    }
  }
}

export default () => {
  const unregister = onHotkeyAction((action: string, before: HotkeySnapshot) => {
    handleAction(action, before)
  })

  onBeforeUnmount(unregister)
}
