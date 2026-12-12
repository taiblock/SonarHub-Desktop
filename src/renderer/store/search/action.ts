// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by lx-optimize on 2026-11-22

import { throttle } from '@common/utils/common'
import { toRaw } from '@common/utils/vueTools'
import {
  getSearchHistoryList,
  saveSearchHistoryList,
} from '@renderer/utils/ipc'
import { appSetting } from '../setting'
import { searchText, historyList, searchPanelVisible, searchType, searchPage, searchSource } from './state'


export const setSearchText = (text: string) => {
  searchText.value = text
}

/**
 * 唤起搜索浮层。原来这里是 router.push('/search?text=…')：整页替换掉当前界面，
 * 关掉搜索还得再点回原来那页；而现在每个页面都能唤起同一个浮层，界面不会被换走。
 */
export const openSearch = (text: string, type?: 'music' | 'songlist') => {
  if (text) searchText.value = text
  if (type) searchType.value = type
  searchPage.value = 1
  searchPanelVisible.value = true
}
export const closeSearch = () => { searchPanelVisible.value = false }
export const setSearchSource = (source: LX.OnlineSource | 'all') => {
  searchSource.value = source
  searchPage.value = 1
}

let isInitedSearchHistory = false
const saveSearchHistoryListThrottle = throttle((list: LX.List.SearchHistoryList) => {
  saveSearchHistoryList(list)
}, 500)


export const getHistoryList = async() => {
  if (isInitedSearchHistory || historyList.length) return
  historyList.push(...(await getSearchHistoryList() ?? []))
  isInitedSearchHistory ||= true
}
export const addHistoryWord = async(word: string) => {
  if (!appSetting['search.isShowHistorySearch']) return
  if (!isInitedSearchHistory) await getHistoryList()
  let index = historyList.indexOf(word)
  if (index == 0) return
  if (index > -1) historyList.splice(index, 1)
  if (historyList.length >= 15) historyList.splice(14, historyList.length - 14)
  historyList.unshift(word)
  saveSearchHistoryListThrottle(toRaw(historyList))
}
export const removeHistoryWord = (index: number) => {
  historyList.splice(index, 1)
  saveSearchHistoryListThrottle(toRaw(historyList))
}
export const clearHistoryList = (id: string) => {
  historyList.splice(0, historyList.length)
  saveSearchHistoryList([])
}
