// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { getPlayInfo } from '@renderer/utils/ipc'
import music from '@renderer/utils/musicSdk'
import { log } from '@common/utils'
import { getListMusics, getUserLists, registerAction } from '@renderer/store/list/action'


import useInitUserApi from './useInitUserApi'
import { playList } from '@renderer/core/player'
import { onBeforeUnmount } from '@common/utils/vueTools'
import { initDislikeInfo, registerRemoteDislikeAction } from '@renderer/core/dislikeList'
// V52：把「推荐歌单 / 榜单目录」挂到 window.lxData.feed 上，供安卓 WebView 的
// 搜索首页渲染真实卡片。纯 side-effect 导入，不改变这里的初始化顺序。
import '@renderer/core/mobileFeed'

const initPrevPlayInfo = async() => {
  const info = await getPlayInfo()
  window.lx.restorePlayInfo = null
  if (!info?.listId || info.index < 0) return
  const list = await getListMusics(info.listId)
  if (!list[info.index]) return
  window.lx.restorePlayInfo = info
  // R2：启动只恢复「上次播到哪」，不自动出声 —— 「启动软件后自动播放音乐」
  // 选项已删除。想听歌是用户主动的事，静默出声反而吓人。
  playList(info.listId, info.index)
}

export default () => {
  const initUserApi = useInitUserApi()

  let unregister: null | (() => void) = null
  let unregisterDislikeEvent: null | (() => void) = null

  onBeforeUnmount(() => {
    if (unregister) unregister()
    if (unregisterDislikeEvent) unregisterDislikeEvent()
  })

  return async() => {
    await Promise.all([
      initUserApi(), // 自定义API
    ]).catch(err => {
      log.error(err)
    })
    void music.init() // 初始化音乐sdk
    unregister = registerAction((ids) => {
      window.app_event.myListUpdate(ids)
    })
    window.lxData.userLists = await getUserLists() // 获取用户列表
    unregisterDislikeEvent = registerRemoteDislikeAction()
    await initDislikeInfo() // 获取不喜欢列表
    await initPrevPlayInfo().catch(err => {
      log.error(err)
    }) // 初始化上次的歌曲播放信息
  }
}
