// M1 · 播放历史与收听统计：数据契约。
//
// 三边共用（主进程落盘、渲染层展示、node:test 判据），
// 所以这里只有类型、常量、纯函数；import 一律相对路径、零三方依赖。
//
// 设计取舍：**历史是「播放事件流」，不是「最近播放列表」。**
// 事件流多存一些（同曲出现多次），换来的是热力图、时段分布、连续天数全都能直接从它算出来，
// 不需要再维护第二份按天聚合的表 —— 两份数据就一定有对不齐的一天。
// 列表要的「去重」在读取时算（dedupeRecent），属于展示层的事。

/**
 * 重播用的最小曲目信息。
 *
 * 为什么要存：只留 id/歌名的话，历史列表点了没法播 —— 取播放地址需要 meta 里的
 * songId / hash / qualitys。而 meta 里的 toggleMusicInfo（互斥音源）体积大且会往上递归，
 * 必须剔掉。剩下的部分一条约 400-500 字节，1000 条约 500KB，落盘能接受。
 */
export interface PlayHistoryTrack {
  id: string
  name: string
  singer: string
  source: string
  interval?: string | null
  meta: Record<string, unknown>
}

/** 一条播放事件。字段刻意压到最小，1000 条约 150KB，落盘和 IPC 都不痛。 */
export interface PlayHistoryEntry {
  /** 曲目 id，与 LX.Music.MusicInfo['id'] 同源。去重与跳转都靠它。 */
  id: string
  /** 音源标识（kw / kg / tx / wy / mg / local）。 */
  source: string
  name: string
  singer: string
  albumName?: string
  /** 封面地址。允许为空串 —— 本地音乐常常没有封面。 */
  pic?: string
  /** 时长文案，如 '04:32'。不存秒数：这份数据只用来显示。 */
  interval?: string
  /** 播放开始时间（毫秒时间戳）。 */
  playedAt: number
  /** 重播所需信息。老版本数据可能没有，此时界面降级为「按歌名搜索」。 */
  track?: PlayHistoryTrack
}

/** 历史容量上限。超出后从最旧的开始丢。 */
export const PLAY_HISTORY_CAP = 1000

/**
 * 落盘的数据形状。
 *
 * totalPlays 单独存一份累计值，而不是用 entries.length：
 * 窗口滚动会让老记录被裁掉，届时「总共听过多少首」会跟着变小 —— 那是数据在往回走。
 * 累计值只增不减，才撑得住「你已经听了 N 次」这种长期叙事。
 */
export interface PlayHistoryDb {
  entries: PlayHistoryEntry[]
  totalPlays: number
  /** 最后一次落盘时间，用于排查「记录怎么没写进去」。 */
  updatedAt: number
}

/** 热力图覆盖的周数。53 周 ≈ 一年零一周，保证「去年今日」也在格子里。 */
export const HEATMAP_WEEKS = 53

/** 热力图分档上限：0 次 / 1-2 / 3-5 / 6-10 / 11+。 */
export const HEATMAP_LEVELS = [0, 1, 3, 6, 11] as const

export interface PlayHistoryStats {
  /** 窗口内事件条数。 */
  totalPlays: number
  /** 有播放记录的天数。 */
  activeDays: number
  /** 截至今天的连续收听天数。今天没听则为 0 —— 断了就是断了，不美化。 */
  currentStreak: number
  /** 历史最长连续天数。 */
  longestStreak: number
  /** 24 小时分布，索引 0-23。 */
  byHour: number[]
  /** 按播放次数排序的歌手，取前 N。 */
  topSingers: Array<{ name: string, plays: number }>
  /** 窗口内最早一次播放的时间戳，空数据时为 0。 */
  firstPlayedAt: number
}

/** 热力图的一格。 */
export interface HeatmapCell {
  /** YYYY-MM-DD（本地时区）。 */
  date: string
  plays: number
  /** 0-4，对应 HEATMAP_LEVELS 的档位。 */
  level: number
  /** 落在未来（本周内还没到的日子），渲染时应当隐形占位而不是画成空格。 */
  future: boolean
}

/** 一列 = 一周（周日到周六），共 HEATMAP_WEEKS 列。 */
export type HeatmapWeek = [HeatmapCell, HeatmapCell, HeatmapCell, HeatmapCell, HeatmapCell, HeatmapCell, HeatmapCell]
