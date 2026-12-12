import { reactive } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { showSelectDialog } from '@renderer/utils/ipc'
import { getListMusics, overwriteListMusics } from '@renderer/store/list/action'
import {
  LOCAL_MUSIC_LIST_ID,
  syncLocalMusicLibrary,
  type ScanProgress,
  type ScanResult,
} from '@renderer/utils/localMusicLibrary'

/**
 * 本地音乐库页面状态。
 *
 * 歌曲本体不在这里 —— 它们在列表系统的 `local_library` 表里。
 * 这里只管「扫哪些目录、扫到哪一步、上次扫出什么」。
 */

export interface LocalMusicState {
  folders: string[]
  scanning: boolean
  progress: ScanProgress
  lastResult: ScanResult | null
  lastScan: number
  loaded: boolean
}

export const localMusicState = window.lxData.localMusic = reactive<LocalMusicState>({
  folders: [],
  scanning: false,
  progress: { phase: 'scanning', done: 0, total: 0 },
  lastResult: null,
  lastScan: 0,
  loaded: false,
})

export const initLocalMusic = () => {
  localMusicState.folders = [...appSetting['localMusic.folders']]
  localMusicState.lastScan = appSetting['localMusic.lastScan']
  localMusicState.loaded = true
}

/** 直接设定扫描目录。系统对话框之外的入口（配置导入、验证探针）走这里 */
export const setLocalFolders = (folders: string[]) => {
  localMusicState.folders = [...new Set(folders.filter(f => !!f))]
  persistFolders()
}

const persistFolders = () => {
  // appSetting 本身也是响应式的，但 updateSetting 才是真正落盘的路径。
  // 先改本地 state 让界面立刻跟上（主进程对相同值不回推，见 M3 的教训）。
  appSetting['localMusic.folders'] = [...localMusicState.folders]
  updateSetting({ 'localMusic.folders': [...localMusicState.folders] })
}

/** 弹系统目录选择框并加入扫描列表。返回是否真的加了 */
export const addLocalFolder = async(): Promise<boolean> => {
  const { canceled, filePaths } = await showSelectDialog({
    title: window.i18n.t('local_music__select_folder'),
    properties: ['openDirectory', 'multiSelections'],
  })
  if (canceled || !filePaths?.length) return false

  let added = 0
  for (const folder of filePaths) {
    // 去重：父子目录都加进来会导致同一首歌被扫两次。
    // 这里只挡完全相同的路径；父子重叠由扫描后的 filePath 去重兜住。
    if (localMusicState.folders.includes(folder)) continue
    localMusicState.folders.push(folder)
    added++
  }
  if (added) persistFolders()
  return added > 0
}

export const removeLocalFolder = (folder: string) => {
  const index = localMusicState.folders.indexOf(folder)
  if (index < 0) return
  localMusicState.folders.splice(index, 1)
  persistFolders()
}

/**
 * 重新扫描。
 *
 * 不并发：两次扫描同时写同一张列表，后写的全量覆盖会把前一次的增量抹掉。
 * 页面按钮在 scanning 期间禁用，这里再守一道，防止快捷键/脚本绕过。
 */
export const rescanLocalMusic = async(): Promise<ScanResult | null> => {
  if (localMusicState.scanning) return null
  localMusicState.scanning = true
  localMusicState.progress = { phase: 'scanning', done: 0, total: 0 }
  try {
    const result = await syncLocalMusicLibrary((progress) => {
      localMusicState.progress = progress
    })
    localMusicState.lastResult = result
    localMusicState.lastScan = appSetting['localMusic.lastScan']
    return result
  } finally {
    localMusicState.scanning = false
    localMusicState.progress = { phase: 'scanning', done: 0, total: 0 }
  }
}

window.lxData.localMusicApi = {
  setFolders: setLocalFolders,
  rescan: rescanLocalMusic,
  getList: () => getListMusics(LOCAL_MUSIC_LIST_ID),
  // 用 overwrite 而不是 clearListMusics：后者只清 db，不回推 renderer 缓存，
  // getListMusics 读到的是旧数据（既有行为，不是本地音乐库的问题）
  clear: () => overwriteListMusics({ listId: LOCAL_MUSIC_LIST_ID, musicInfos: [] }),
  listId: LOCAL_MUSIC_LIST_ID,
}
