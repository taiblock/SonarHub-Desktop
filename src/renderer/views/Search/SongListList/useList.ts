// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by lx-optimize on 2026-11-22
import { ref, nextTick, onBeforeUnmount } from '@common/utils/vueTools'
import { addHistoryWord } from '@renderer/store/search/action'
// import { useI18n } from '@renderer/plugins/i18n'
// import { } from '@renderer/store/search/state'
import type { SearchListInfo, ListInfoItem } from '@renderer/store/search/songlist'
import { search as searchSongList, listInfos } from '@renderer/store/search/songlist'

export type SearchSource = LX.OnlineSource | 'all'

export default () => {
  const listRef = ref<any>(null)

  const listInfo = ref<SearchListInfo>({
    page: 1,
    limit: 30,
    total: 0,
    list: [],
    key: null,
    noItemLabel: '',
    tagId: '',
    sortId: '',
  })

  const search = (text: string, source: SearchSource, page: number) => {
    // console.log(text, source, page)
    listInfo.value = listInfos[source] as SearchListInfo
    if (text.length) void addHistoryWord(text)
    void searchSongList(text, page, source).then((list: ListInfoItem[]) => {
      // console.log(list)
      if (listInfo.value.key == window.lx.songListInfo.searchKey && window.lx.songListInfo.searchPosition) {
        void nextTick(() => {
          listRef.value?.scrollTo(window.lx.songListInfo.searchPosition)
        })
      } else if (list.length && listRef.value) {
        window.lx.songListInfo.searchKey = null
        void nextTick(() => {
          // 外层判过 listRef.value，但 nextTick 是下一个微任务 —— 这中间用户切了页
          // 或被搜的接口失败、列表整体卸载，ref 已经是 null。这里必须再判一次。
          listRef.value?.scrollTo(0)
        })
      }
    })
  }

  // P13：从独立路由页搬进浮层后就不再「离开路由」了，得在卸载时保存滚动位置，
  // 否则 onBeforeRouteLeave 拿不到活动路由记录（浮层不在 RouterView 里），
  // 关掉再打开的结果页会永远从顶部开始
  onBeforeUnmount(() => {
    window.lx.songListInfo.searchKey = listInfo.value.key
    if (listRef.value) window.lx.songListInfo.searchPosition = listRef.value.getScrollTop()
  })


  return {
    listRef,
    listInfo,
    search,
  }
}
