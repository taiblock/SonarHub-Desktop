// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// import { useCommit } from '@common/utils/vueTools'
import { defaultList } from '@renderer/store/list/state'
import { getListMusics, addListMusics } from '@renderer/store/list/action'
import { addTempPlayList } from '@renderer/store/player/action'
import { appSetting } from '@renderer/store/setting'
import { type Ref } from '@common/utils/vueTools'
import { playList } from '@renderer/core/player'
import { LIST_IDS } from '@common/constants'

export default ({ selectedList, props, removeAllSelect, emit }: {
  selectedList: Ref<LX.Music.MusicInfoOnline[]>
  props: {
    list: LX.Music.MusicInfoOnline[]
  }
  removeAllSelect: () => void
  emit: (event: 'show-menu' | 'play-list' | 'togglePage', ...args: any[]) => void
}) => {
  let clickTime = 0
  let clickIndex = -1

  const handlePlayMusic = async(index: number, single: boolean) => {
    const targetSong = props.list[index]
    if (selectedList.value.length && !single) {
      await addListMusics(defaultList.id, [...selectedList.value])
      removeAllSelect()
    } else {
      await addListMusics(defaultList.id, [targetSong])
    }
    // 必须等「加完」再取一次列表：插入位置是设置项决定的（默认插到顶部），
    // 加之前那份快照里根本没有这首歌，findIndex 只会得到 -1，playList 也就永远不执行 ——
    // 在歌单/推荐歌单里双击一首没在试听列表里的歌，表现就是「点了没反应」。
    const listMusics = await getListMusics(defaultList.id)
    const targetIndex = listMusics.findIndex(s => s.id === targetSong.id)
    if (targetIndex > -1) playList(defaultList.id, targetIndex)
  }

  const handlePlayMusicLater = (index: number, single: boolean) => {
    if (selectedList.value.length && !single) {
      addTempPlayList(selectedList.value.map(s => ({ listId: LIST_IDS.PLAY_LATER, musicInfo: s })))
      removeAllSelect()
    } else {
      addTempPlayList([{ listId: LIST_IDS.PLAY_LATER, musicInfo: props.list[index] }])
    }
  }

  const doubleClickPlay = (index: number) => {
    // P58（安卓）：手机上没有「双击」这种语言 —— 桌面双击是为了和拖拽选中区分，
    // 触屏没有拖拽选中，双击只会让人以为第一次点击没生效。安卓包里
    // window.__sonarAndroid 由 webview-compat-shim.js 置 true，这里直接单点即播。
    // 桌面行为保持不变（同一个函数、同一个 400ms 窗口）。
    if ((window as any).__sonarAndroid) {
      if (appSetting['list.isClickPlayList']) {
        emit('play-list', index)
      } else {
        void handlePlayMusic(index, true)
      }
      return
    }
    if (
      window.performance.now() - clickTime > 400 ||
      clickIndex !== index
    ) {
      clickTime = window.performance.now()
      clickIndex = index
      return
    }
    if (appSetting['list.isClickPlayList']) {
      emit('play-list', index)
    } else {
      void handlePlayMusic(index, true)
    }
    clickTime = 0
    clickIndex = -1
  }

  return {
    handlePlayMusic,
    handlePlayMusicLater,
    doubleClickPlay,
  }
}
