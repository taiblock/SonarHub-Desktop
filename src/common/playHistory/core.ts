// M1 · 播放历史与收听统计：纯逻辑。
//
// 这里所有函数都必须满足两条：给定输入就有确定输出、不读全局时间（时间一律由参数传入）。
// 原因很实际 —— 判据要能测「跨年」「时区」「今天没听但昨天听了」这些边界，
// 一旦函数内部偷看 Date.now()，测试就只能靠改系统时钟。

import {
  HEATMAP_LEVELS,
  HEATMAP_WEEKS,
  PLAY_HISTORY_CAP,
  type HeatmapCell,
  type HeatmapWeek,
  type PlayHistoryEntry,
  type PlayHistoryStats,
  type PlayHistoryTrack,
} from './types'

const MS_PER_DAY = 24 * 60 * 60 * 1000

const pad2 = (n: number): string => (n < 10 ? '0' + String(n) : String(n))

/** 本地时区的 YYYY-MM-DD。刻意不用 toISOString —— 那是 UTC，会让「今天」在东八区错 8 小时。 */
export const dayKey = (ts: number): string => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 当天零点的时间戳。 */
export const startOfDay = (ts: number): number => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** 本周周日零点。getDay() 里周日是 0，正好是热力图每列的起点。 */
export const startOfWeek = (ts: number): number => {
  const d = new Date(startOfDay(ts))
  d.setDate(d.getDate() - d.getDay())
  return d.getTime()
}

/** 提取重播所需信息：留下 meta 里除了互斥音源之外的全部字段。 */
const buildTrack = (music: {
  id: string
  source: string
  name: string
  singer: string
  interval?: string | null
  meta?: object
}): PlayHistoryTrack | undefined => {
  const source = music.meta
  if (source == null) return undefined
  const meta: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source)) {
    // toggleMusicInfo 是「这首歌在别的音源上的同一首」，它自己还带 meta，
    // 而且往往又是一层 toggleMusicInfo。存进去等于给每条历史挂一棵树。
    if (key === 'toggleMusicInfo' || value === undefined) continue
    meta[key] = value
  }
  return {
    id: music.id,
    name: music.name,
    singer: music.singer,
    source: music.source,
    interval: music.interval ?? null,
    meta,
  }
}

/** 从播放事件里挑出需要的字段。多余字段一律丢掉，避免把歌词、音质信息写进历史文件。 */
export const toEntry = (
  music: {
    id: string
    source: string
    name: string
    singer: string
    interval?: string | null
    meta?: object
  },
  playedAt: number,
): PlayHistoryEntry => {
  const meta = (music.meta ?? {}) as Record<string, unknown>
  const entry: PlayHistoryEntry = {
    id: music.id,
    source: music.source ?? '',
    name: music.name ?? '',
    singer: music.singer ?? '',
    playedAt,
  }
  // 可选字段只在真的有值时才写，否则 1000 条里会塞满 undefined 序列化后的空串
  const albumName = meta.albumName
  if (typeof albumName === 'string' && albumName !== '') entry.albumName = albumName
  const picUrl = meta.picUrl
  if (typeof picUrl === 'string' && picUrl !== '') entry.pic = picUrl
  if (music.interval) entry.interval = music.interval

  const track = buildTrack(music)
  if (track != null) entry.track = track
  return entry
}

/**
 * 追加一条并裁到容量上限。
 *
 * 不做「同曲合并」：事件流一旦合并就丢了时间维度，热力图和时段分布全废。
 * 重复事件只在**读取**时去重（见 dedupeRecent）。
 */
export const appendEntry = (
  entries: readonly PlayHistoryEntry[],
  entry: PlayHistoryEntry,
  cap: number = PLAY_HISTORY_CAP,
): PlayHistoryEntry[] => {
  const next = entries.concat(entry)
  return next.length > cap ? next.slice(next.length - cap) : next
}

/** 丢掉早于 before 的条目。 */
export const pruneBefore = (entries: readonly PlayHistoryEntry[], before: number): PlayHistoryEntry[] =>
  entries.filter(e => e.playedAt >= before)

/** 删掉某一首曲目的全部记录。 */
export const removeById = (entries: readonly PlayHistoryEntry[], id: string): PlayHistoryEntry[] =>
  entries.filter(e => e.id !== id)

export interface RecentPlayItem extends PlayHistoryEntry {
  /** 窗口内这条曲目被播放了几次。 */
  plays: number
}

/**
 * 「最近播放」列表：按 id 去重，每首只留最后一次，附带窗口内次数，按时间倒序。
 *
 * 去重放读取侧而不是写入侧，是为了让同一份事件流同时喂饱两种视图：
 * 列表要的是「每首一行」，热力图要的是「每次都在」。存一份、出两种形状。
 */
export const dedupeRecent = (entries: readonly PlayHistoryEntry[]): RecentPlayItem[] => {
  const map = new Map<string, RecentPlayItem>()
  for (const entry of entries) {
    const hit = map.get(entry.id)
    if (hit == null) {
      map.set(entry.id, { ...entry, plays: 1 })
      continue
    }
    hit.plays += 1
    // 事件流按时间顺序追加，后到的覆盖前面展示用的字段，保持与歌曲信息同步（封面可能换过）
    if (entry.playedAt >= hit.playedAt) {
      hit.playedAt = entry.playedAt
      hit.name = entry.name
      hit.singer = entry.singer
      if (entry.pic) hit.pic = entry.pic
      if (entry.albumName) hit.albumName = entry.albumName
      if (entry.interval) hit.interval = entry.interval
      if (entry.track) hit.track = entry.track
    }
  }
  return [...map.values()].sort((a, b) => b.playedAt - a.playedAt)
}

/** 单日次数 → 分档 0-4。 */
export const levelOf = (plays: number): number => {
  let level = 0
  for (let i = 1; i < HEATMAP_LEVELS.length; i++) {
    if (plays >= HEATMAP_LEVELS[i]) level = i
  }
  return level
}

export interface Heatmap {
  weeks: HeatmapWeek[]
  /** 月份标签挂在哪一列，month 是 1-12。文案交给调用方做 i18n。 */
  months: Array<{ week: number, month: number }>
  /** 窗口内单日最高次数，用于图例与 tooltip。 */
  max: number
}

/**
 * 构建贡献图式热力图。
 *
 * 最后一列的周六是今天所在周的周六，所以本周未来的日子会以 future 标记返回 ——
 * 它们要占位（保持网格对齐）但不能画成「这天没听」，那是在谎报数据。
 */
export const buildHeatmap = (
  entries: readonly PlayHistoryEntry[],
  now: number,
  weeks: number = HEATMAP_WEEKS,
): Heatmap => {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    const key = dayKey(entry.playedAt)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  const todayStart = startOfDay(now)
  const firstSunday = startOfWeek(now) - (weeks - 1) * 7 * MS_PER_DAY

  const result: HeatmapWeek[] = []
  const months: Array<{ week: number, month: number }> = []
  let lastMonth = -1
  let max = 0

  for (let w = 0; w < weeks; w++) {
    const column: HeatmapCell[] = []
    for (let d = 0; d < 7; d++) {
      const ts = firstSunday + (w * 7 + d) * MS_PER_DAY
      // 用「加上 N 天」而不是累加毫秒，是为了让夏令时切换的地区仍落在正确的那一天
      const date = new Date(ts)
      date.setHours(0, 0, 0, 0)
      const key = dayKey(date.getTime())
      const plays = counts.get(key) ?? 0
      if (plays > max) max = plays
      column.push({
        date: key,
        plays,
        level: levelOf(plays),
        future: date.getTime() > todayStart,
      })
    }
    // 每列的第一行是周日；月份变化打在这列上
    const first = new Date(firstSunday + w * 7 * MS_PER_DAY)
    const month = first.getMonth() + 1
    if (month !== lastMonth) {
      months.push({ week: w, month })
      lastMonth = month
    }
    result.push(column as HeatmapWeek)
  }

  return { weeks: result, months, max }
}

/**
 * 统计。
 *
 * currentStreak 的口径跟着 GitHub 走：今天听过就从今天往回数；今天还没听、昨天听过，
 * 则从昨天往回数 —— 一天还没过完就把连续记录判死刑，会让人早上打开软件看到归零。
 * 连续天数为 0 只有一种情况：昨天和今天都没有记录。
 */
export const computeStats = (
  entries: readonly PlayHistoryEntry[],
  now: number,
  topN: number = 5,
): PlayHistoryStats => {
  const byHour = new Array<number>(24).fill(0)
  const byDay = new Map<string, number>()
  const bySinger = new Map<string, number>()
  let firstPlayedAt = 0

  for (const entry of entries) {
    byHour[new Date(entry.playedAt).getHours()] += 1
    const key = dayKey(entry.playedAt)
    byDay.set(key, (byDay.get(key) ?? 0) + 1)
    if (entry.singer) bySinger.set(entry.singer, (bySinger.get(entry.singer) ?? 0) + 1)
    if (firstPlayedAt === 0 || entry.playedAt < firstPlayedAt) firstPlayedAt = entry.playedAt
  }

  const today = startOfDay(now)
  const hasDay = (offset: number): boolean => byDay.has(dayKey(today - offset * MS_PER_DAY))

  let currentStreak = 0
  // 今天没听则从昨天起算；昨天也没有就是 0
  let cursor = hasDay(0) ? 0 : (hasDay(1) ? 1 : -1)
  while (cursor >= 0 && hasDay(cursor)) {
    currentStreak += 1
    cursor += 1
  }

  const sortedDays = [...byDay.keys()].sort()
  let longestStreak = 0
  let run = 0
  let prev = 0
  for (const key of sortedDays) {
    const ts = new Date(`${key}T00:00:00`).getTime()
    run = (run > 0 && ts - prev === MS_PER_DAY) ? run + 1 : 1
    if (run > longestStreak) longestStreak = run
    prev = ts
  }

  const topSingers = [...bySinger.entries()]
    .map(([name, plays]) => ({ name, plays }))
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name))
    .slice(0, topN)

  return {
    totalPlays: entries.length,
    activeDays: byDay.size,
    currentStreak,
    longestStreak,
    byHour,
    topSingers,
    firstPlayedAt,
  }
}
