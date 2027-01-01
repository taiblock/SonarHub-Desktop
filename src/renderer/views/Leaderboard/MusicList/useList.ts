import { ref } from '@common/utils/vueTools'
// import { useI18n } from '@renderer/plugins/i18n'
// import { } from '@renderer/store/search/state'
import { getAndSetListDetail } from '@renderer/store/leaderboard/action'
import { listDetailInfo } from '@renderer/store/leaderboard/state'
import { playSongListDetail } from '../action'

export default () => {
  const listRef = ref<any>(null)
  const retry = ref<{ id: string, page: number } | null>(null)
  let request = 0

  const handlePlayList = (index: number) => {
    void playSongListDetail(listDetailInfo.id, listDetailInfo.list, index)
  }

  const getList = (id: string, page: number, manual = false) => {
    const latest = ++request
    retry.value = null
    void getAndSetListDetail(id, page, manual).then(applied => {
      if (applied) setTimeout(() => {
        if (latest === request && listRef.value) listRef.value.scrollToTop()
      })
    }).catch(() => {
      if (latest === request) retry.value = { id, page }
    })
  }

  const retryList = () => {
    if (retry.value) getList(retry.value.id, retry.value.page, true)
  }

  return {
    listRef,
    listDetailInfo,
    getList,
    retry,
    retryList,
    handlePlayList,
  }
}
