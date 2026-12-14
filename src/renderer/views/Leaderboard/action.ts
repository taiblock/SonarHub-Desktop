import { userLists } from '@renderer/store/list/state'
import { dialog } from '@renderer/plugins/Dialog'
import syncSourceList from '@renderer/store/list/syncSourceList'
import { getListDetail, getListDetailAll } from '@renderer/store/leaderboard/action'
import { createUserList } from '@renderer/store/list/action'
import { playCollection } from '@renderer/core/player/collectionPlayback'
import { toMD5 } from '@renderer/utils'

const getListId = (id: string) => `board__${id}`

export const addSongListDetail = async(id: string, name: string, source: LX.OnlineSource) => {
  // console.log(this.listDetail.info)
  // if (!this.listDetail.info.name) return
  const listId = getListId(id)
  const targetList = userLists.find(l => l.sourceListId == listId)
  if (targetList) {
    const confirm = await dialog.confirm({
      message: window.i18n.t('duplicate_list_tip', { name: targetList.name }),
      cancelButtonText: window.i18n.t('lists__import_part_button_cancel'),
      confirmButtonText: window.i18n.t('confirm_button_text'),
    })
    if (!confirm) return
    void syncSourceList(targetList)
    return
  }

  const list = await getListDetailAll(id)
  await createUserList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: listId,
  })
}

export const playSongListDetail = async(id: string, list?: LX.Music.MusicInfoOnline[], index = 0, ordered = false) => {
  const result = await playCollection(getListId(id),
    async () => !ordered && list?.length ? list : (await getListDetail(id, 1)).list,
    () => getListDetailAll(id),
    { index, ordered })
  if (result === 'unsupported') void dialog(window.i18n.t('list__play_no_source'))
  if (result === 'empty' || result === 'failed') void dialog(window.i18n.t('list__play_unavailable'))
}
