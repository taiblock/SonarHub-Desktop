// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import {
  computed,
} from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, setLockDesktopLyric, setVisibleDesktopLyric } from '@renderer/store/setting'

export default () => {
  const t = useI18n()

  // 旧口径：「关闭桌面歌词\n(右击锁定歌词)」这一整串既当 aria-label 又当 title。
  // 播放条的 LRC 键（P19）改成 aria-label 必须只念动作、右击提示另走 aria-description，
  // 否则读屏会把括号里的操作说明念成按钮名。播放详情层底栏那颗胶囊仍在用这个完整串
  // （它自己有独立的 aria-label），保持原样不动。
  const toggleDesktopLyricBtnTitle = computed(() => {
    return `${
      appSetting['desktopLyric.enable']
        ? t('player__desktop_lyric_off')
        : t('player__desktop_lyric_on')
    }\n(${
      appSetting['desktopLyric.isLock']
        ? t('player__desktop_lyric_unlock')
        : t('player__desktop_lyric_lock')
    })`
  })

  // 只描述右击会发生什么，给 aria-description / title 用
  const toggleLockDesktopLyricHint = computed(() => {
    return appSetting['desktopLyric.isLock']
      ? t('player__desktop_lyric_unlock')
      : t('player__desktop_lyric_lock')
  })

  const toggleDesktopLyric = () => {
    setVisibleDesktopLyric(!appSetting['desktopLyric.enable'])
  }
  const toggleLockDesktopLyric = () => {
    setLockDesktopLyric(!appSetting['desktopLyric.isLock'])
  }

  return {
    toggleDesktopLyricBtnTitle,
    toggleLockDesktopLyricHint,
    toggleDesktopLyric,
    toggleLockDesktopLyric,
  }
}
