// Modified by Sonar Hub contributors, 2026-12-13. See NOTICE.
import { getMusicUrl } from '@renderer/core/music'
import { appSetting } from '@renderer/store/setting'
import { userApi } from '@renderer/store'
import { watch } from '@common/utils/vueTools'
import { createCoverWarmup } from './coverWarmup'

const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean, effectiveType?: string } }).connection
const weakNetwork = () => !navigator.onLine || connection?.saveData === true || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '')

function allowed(musicInfo: LX.Music.MusicInfo) {
  if (appSetting['player.hoverPreload'] !== true || musicInfo.source === 'local' ||
      musicInfo.meta.toggleMusicInfo != null || !userApi.status || !/^user_api_/.test(appSetting['common.apiSource'])) return false
  if (document.hidden || weakNetwork()) return false
  const current = window.lxData.audio
  return !!current && current.paused && (!current.src || current.readyState >= 3)
}

export const coverWarmup = createCoverWarmup({
  allowed,
  createAudio: () => new Audio(),
  load: async(musicInfo: LX.Music.MusicInfoOnline) => getMusicUrl({ musicInfo, allowToggleSource: false }),
})

// A single subscription for the lifetime of the renderer, never one per virtual row.
watch(() => [appSetting['player.hoverPreload'], appSetting['player.playQuality'], appSetting['common.apiSource']], coverWarmup.cancel)
window.addEventListener('offline', coverWarmup.cancel)
window.addEventListener('blur', coverWarmup.cancel)
document.addEventListener('visibilitychange', coverWarmup.cancel)
connection?.addEventListener('change', () => { if (weakNetwork()) coverWarmup.cancel() })
