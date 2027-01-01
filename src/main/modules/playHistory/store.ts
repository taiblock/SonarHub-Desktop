// M1 · 播放历史落盘。
//
// 为什么不复用 data.json：那个文件是歌单、播放进度、各种设置的家，每次 set 都
// 全量同步写盘。历史是高频写入（一首歌一条），塞进去会让「切歌」变成「重写整个
// data.json」—— 数据量上去以后切歌会卡。单独一个文件，加上延迟批量写，代价可控。

import { app } from 'electron'
import { STORE_NAMES } from '@common/constants'
import { appendEntry, PLAY_HISTORY_CAP, type PlayHistoryDb, type PlayHistoryEntry } from '@common/playHistory'
import getStore from '@main/utils/store'
import { log } from '@common/utils'

/**
 * 落盘延迟。
 *
 * 3 秒是「连续切歌只写一次」与「异常退出最多丢 3 秒」之间的折中。
 * 用户正常听歌时，切歌间隔远大于 3 秒，等价于每首歌写一次；
 * 快速连点下一首时，只会在停下来的那一刻写一次。
 */
const FLUSH_DELAY = 3000

let cache: PlayHistoryDb | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null
let dirty = false

const store = () => getStore(STORE_NAMES.PLAY_HISTORY)

const readDb = (): PlayHistoryDb => {
  if (cache != null) return cache
  const raw = store().get<Partial<PlayHistoryDb>>('db')
  cache = {
    entries: Array.isArray(raw?.entries) ? raw.entries : [],
    totalPlays: typeof raw?.totalPlays === 'number' ? raw.totalPlays : 0,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : 0,
  }
  return cache
}

const writeNow = (): void => {
  if (!dirty || cache == null) return
  cache.updatedAt = Date.now()
  try {
    store().set('db', cache)
    dirty = false
  } catch (err) {
    // 落盘失败不该影响播放：内存里还有，下次写入会重试
    log.error('play history write failed', err)
  }
}

const scheduleFlush = (): void => {
  dirty = true
  if (flushTimer != null) return
  flushTimer = setTimeout(() => {
    flushTimer = null
    writeNow()
  }, FLUSH_DELAY)
}

/** 立即落盘。退出前、清空、删除这类「用户期待马上生效」的操作要用它。 */
export const flushHistory = (): void => {
  if (flushTimer != null) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  writeNow()
}

export const getHistory = (): PlayHistoryDb => {
  const db = readDb()
  return { entries: db.entries, totalPlays: db.totalPlays, updatedAt: db.updatedAt }
}

export const addEntry = (entry: PlayHistoryEntry): void => {
  const db = readDb()
  if (typeof entry?.id !== 'string' || entry.id === '' || typeof entry.playedAt !== 'number') return
  db.entries = appendEntry(db.entries, entry, PLAY_HISTORY_CAP)
  db.totalPlays += 1
  scheduleFlush()
}

// Destructive edits are durable before acknowledgment. Keep the previous cache
// (including pending append events) if the store's atomic replace fails.
const commitEdit = (next: PlayHistoryDb): void => {
  next.updatedAt = Date.now()
  store().set('db', next)
  cache = next
  dirty = false
  if (flushTimer != null) clearTimeout(flushTimer)
  flushTimer = null
}

export const removeEntries = (ids: readonly string[]): void => {
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')) throw new TypeError('Invalid history selection')
  const selected = new Set(ids)
  const db = readDb()
  const remaining = db.entries.filter(e => !selected.has(e.id))
  if (remaining.length !== db.entries.length) commitEdit({ ...db, entries: remaining })
}

export const removeEntry = (id: string): void => { removeEntries([id]) }

export const clearHistory = (): void => {
  commitEdit({ entries: [], totalPlays: 0, updatedAt: 0 })
}

/**
 * 进程退出前把没写的补上。
 *
 * 只挂一次：模块注册函数在应用生命周期里只跑一遍，但 before-quit 可能因为
 * 托盘常驻被触发多次，重复绑定会让同一个 handler 堆叠。
 */
let hooked = false
export const hookBeforeQuit = (): void => {
  if (hooked) return
  hooked = true
  app.on('before-quit', flushHistory)
}
