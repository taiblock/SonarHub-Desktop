// M1 · 播放历史与收听统计（渲染层唯一出口）。
//
// 界面只认这里的三样东西：playHistoryState（原始事件流）、
// recentPlays / historyStats / historyHeatmap（从事件流算出来的三种视图）。
// 三者都从同一份 events 派生，不各自缓存 —— 缓存就有「列表更新了而热力图没更新」的缝。
//
// 记录入口只有一个 recordPlay()。别在播放按钮、快捷键、托盘菜单里各记一次：
// 那样「同一首歌被记两遍」这类问题会永远修不干净。

import { computed, reactive } from '@common/utils/vueTools'
import {
  appendEntry,
  buildHeatmap,
  computeStats,
  dedupeRecent,
  PLAY_HISTORY_CAP,
  toEntry,
  type PlayHistoryEntry,
} from '@common/playHistory'
import {
  addPlayHistoryEntry,
  clearPlayHistory,
  getPlayHistory,
  removePlayHistory,
} from '@renderer/utils/playHistory'

export const playHistoryState = reactive({
  entries: [] as PlayHistoryEntry[],
  /**
   * 累计播放次数。来自主进程，不随窗口裁剪而减小 ——
   * 它是「你已经听了 N 次」这种长期叙事唯一的依据。
   */
  totalPlays: 0,
  loading: true,
  /** 首屏没拉到数据时不要渲染空态，否则会闪一下「还没有播放记录」 */
  loaded: false,
})

/** 最近播放：按曲目去重，每首一行。 */
export const recentPlays = computed(() => dedupeRecent(playHistoryState.entries))

/** 统计。now 取一次当前时间即可：数据不变时数字本来也不会变。 */
export const historyStats = computed(() => computeStats(playHistoryState.entries, Date.now()))

/** 热力图网格。 */
export const historyHeatmap = computed(() => buildHeatmap(playHistoryState.entries, Date.now()))

export const loadPlayHistory = async(): Promise<void> => {
  try {
    const db = await getPlayHistory()
    playHistoryState.entries = db.entries
    // 累计值可能比窗口内条数大（老记录被裁掉了），取大者更符合直觉
    playHistoryState.totalPlays = Math.max(db.totalPlays, db.entries.length)
  } catch (err) {
    console.log('get play history failed', err)
  } finally {
    playHistoryState.loading = false
    playHistoryState.loaded = true
  }
}

/**
 * 记录时接受的最小形状。
 *
 * 不用 LX.Music.MusicInfo：调用方传进来的可能是下载列表项里的 MusicInfoOnline，
 * 只要求「有这几个字段」比要求「是某种具体类型」更实在，也少一层类型断言。
 */
interface RecordableMusic {
  id: string
  source: string
  name: string
  singer: string
  interval?: string | null
  meta?: object
}

/**
 * 同曲去重窗口。
 *
 * 点当前正在播的那首歌，播放器会重新 setPlayMusicInfo 一次；如果不拦，
 * 列表里立刻多出一条同曲记录，用户看到的是「我点了一下就听了两遍」。
 * 3 秒足够盖住这种重复触发，又远小于最短的歌曲时长，不影响真实的重复播放。
 */
const DEDUPE_WINDOW = 3000

/**
 * 清空后的静默期。
 *
 * 清空那一刻正在播的歌会紧接着被重新记录一次（播放器状态没变，但一次 set 就足以触发），
 * 用户看到的是「点了清空，列表里还剩一条」—— 会以为没清干净。
 * 2 秒足够盖住这一次，又不至于吞掉「清空后马上切歌」的真实记录。
 */
const CLEAR_QUIET_WINDOW = 2000
let lastClearedAt = 0

/**
 * 记录一次播放。
 *
 * 调用点应该是「当前曲目真的换成另一首」的那一刻，而不是任何一个调用 play() 的地方 ——
 * play() 在「暂停后继续」时也会被调到，那是同一首歌的同一次收听。
 */
export const recordPlay = (music: RecordableMusic | null | undefined): void => {
  if (music?.id == null || music.id === '') return

  if (Date.now() - lastClearedAt < CLEAR_QUIET_WINDOW) return

  const last = playHistoryState.entries[playHistoryState.entries.length - 1]
  if (last != null && last.id === music.id && Date.now() - last.playedAt < DEDUPE_WINDOW) return

  const entry = toEntry({
    id: music.id,
    source: music.source,
    name: music.name,
    singer: music.singer,
    interval: music.interval,
    meta: music.meta,
  }, Date.now())

  // 先更新界面再落盘：落盘是异步的、可能失败，而用户看到列表里多一行不该等磁盘
  const next = appendEntry(playHistoryState.entries, entry, PLAY_HISTORY_CAP)
  playHistoryState.entries = next
  playHistoryState.totalPlays += 1

  void addPlayHistoryEntry(entry).catch(err => {
    console.log('write play history failed', err)
  })
}

export const removeHistoryItems = async(ids: string[]): Promise<void> => {
  const selected = new Set(ids)
  const records = new Set(playHistoryState.entries.filter(e => selected.has(e.id)))
  await removePlayHistory([...selected])
  // A song played again while IPC was in flight is a new event.
  playHistoryState.entries = playHistoryState.entries.filter(e => !records.has(e))
}

export const clearAllHistory = async(): Promise<void> => {
  const records = new Set(playHistoryState.entries)
  const before = playHistoryState.totalPlays
  await clearPlayHistory()
  lastClearedAt = Date.now()
  playHistoryState.entries = playHistoryState.entries.filter(e => !records.has(e))
  playHistoryState.totalPlays = Math.max(playHistoryState.entries.length, playHistoryState.totalPlays - before)
}
