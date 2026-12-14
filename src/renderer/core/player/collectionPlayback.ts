// Modified by Sonar Hub contributors, 2026-12-14. See NOTICE.
import { LIST_IDS } from '@common/constants'
import { createCollectionQueue } from './collectionQueue'
import { playListById } from './action'
import { setTempList } from '@renderer/store/list/action'
import { listMusicOverwrite } from '@renderer/store/list/listManage/action'
import { tempListMeta } from '@renderer/store/list/state'
import { playInfo } from '@renderer/store/player/state'
import { assertApiSupport } from '@renderer/store/utils'

const queue = createCollectionQueue<LX.Music.MusicInfoOnline>({
  save: async (key, songs) => {
    await setTempList(key, songs)
    listMusicOverwrite(LIST_IDS.TEMP, songs)
  },
  play: (song, ordered, request) => playListById(LIST_IDS.TEMP, song.id,
    { ordered, collectionRequest: request, source: song.source }),
  active: key => tempListMeta.id === key && playInfo.playerListId === LIST_IDS.TEMP,
  playable: song => assertApiSupport(song.source),
})
export const playCollection = queue.play
export const cancelCollection = queue.cancel
export const currentCollectionRequest = queue.isCurrent
