/**
 * 安卓端「移动首页数据出口」（V52）
 *
 * 为什么要有这个文件：
 *   手机的搜索首页要放「推荐歌单 / 排行榜」卡片，但这两块数据在渲染层的 store 里，
 *   mobile-shell.js 是**独立注入的脚本**，拿不到 webpack 闭包里的 musicSdk。
 *   桌面本来就有「把引用挂到 window.lxData 上」的惯例（见 plugins/player/index.ts 的
 *   `window.lxData.audio = audio`），这里沿用同一条约定，只挂函数、不改任何状态。
 *
 * 设计约束：
 *   · 只读：不写 store、不改 UI 状态，调用方拿到的是纯数据快照；
 *   · 惰性：模块加载时只挂引用，真正发请求是在手机端点开搜索页时；
 *   · 失败即空：任何一个源抽风都返回 []，让手机端自己决定显示空态，
 *     不让异常冒到渲染层（否则一次网络抖动会白屏）。
 */

import musicSdk from '@renderer/utils/musicSdk'
import { toNewMusicInfo } from '@renderer/utils'

type Source = LX.OnlineSource

/** 候选音源按「手机端可用性」排序：酷我接口最稳，其次酷狗、QQ。 */
const SOURCE_ORDER: Source[] = ['kw', 'kg', 'tx', 'wy', 'mg']

const pickSource = (): Source => {
  const sdk = musicSdk as unknown as Record<string, any>
  for (const id of SOURCE_ORDER) {
    if (sdk[id]?.songList?.getList) return id
  }
  return 'kw'
}

export interface MobileFeedListItem {
  id: string
  name: string
  img: string
  playCount: string | number
  source: Source
  author: string
}

export interface MobileFeedBoard {
  id: string
  name: string
  source: Source
}

/**
 * 推荐歌单。参数与桌面「歌单广场」同一套：sortId（排序）+ tabId（分类）+ page。
 * 分类 id 与排序 id 都从 sdk 自己报的目录里取，不写死 —— 各源的值不一样。
 *
 * V56：多了一个 opts —— 手机首页要「月度最热 / 民谣 / 古风 …」分成几块横滑，
 * 每块就是一次 `getList(sortId, tabId, 1)`。不传 opts 时行为与 V52 完全一致
 * （默认取热门分类 + 第一个排序），老调用点不用改。
 */
export const getFeedSongLists = async(
  source?: Source,
  limit = 18,
  opts?: { sortId?: string, tabId?: string },
): Promise<MobileFeedListItem[]> => {
  const src = source ?? pickSource()
  const sdk = (musicSdk as unknown as Record<string, any>)[src]
  if (!sdk?.songList?.getList) return []

  let tabId = opts?.tabId ?? ''
  let sortId = opts?.sortId ?? 'hot'
  if (!tabId || !opts?.sortId) {
    try {
      const tags = await sdk.songList.getTags()
      // 各源的结构不完全一致：有的是 { hot: [...] }，有的是数组。两种都认。
      const hotGroup = Array.isArray(tags) ? tags[0] : tags?.hot
      if (!tabId && Array.isArray(hotGroup) && hotGroup.length) tabId = String(hotGroup[0].id ?? '')
      const sortList = sdk.songList.sortList
      if (!opts?.sortId && Array.isArray(sortList) && sortList.length) sortId = String(sortList[0].id ?? 'hot')
    } catch {
      /* 拿不到目录就用默认参数继续，getList 自己会兜底 */
    }
  }

  try {
    const res = await sdk.songList.getList(sortId, tabId, 1)
    return (res?.list || []).slice(0, limit).map((it: any) => ({
      id: String(it.id ?? ''),
      name: String(it.name ?? ''),
      img: String(it.img ?? ''),
      playCount: it.play_count ?? '',
      source: (it.source || src) as Source,
      author: String(it.author ?? ''),
    })).filter((it: MobileFeedListItem) => it.id && it.name)
  } catch {
    return []
  }
}

/**
 * 分类目录（扁平化）：`{ id, name }`，按 sdk 报的顺序。
 *
 * 手机首页按「名字」挑分类（民谣 / 古风 / 电子 …），因为 id 各源完全不同、
 * 还会随源更新变；名字是给人看的、跨源更稳。找不到的分类由调用方跳过。
 */
export const getFeedTags = async(source?: Source): Promise<Array<{ id: string, name: string }>> => {
  const src = source ?? pickSource()
  const sdk = (musicSdk as unknown as Record<string, any>)[src]
  if (!sdk?.songList?.getTags) return []
  try {
    const tags = await sdk.songList.getTags()
    const groups = Array.isArray(tags) ? tags : Object.values(tags || {})
    const out: Array<{ id: string, name: string }> = []
    const seen = new Set<string>()
    for (const g of groups) {
      if (!Array.isArray(g)) continue
      for (const t of g) {
        const id = String(t?.id ?? '')
        const name = String(t?.name ?? '')
        if (!id || !name || seen.has(id)) continue
        seen.add(id)
        out.push({ id, name })
      }
    }
    return out
  } catch {
    return []
  }
}

/**
 * 榜单目录（热歌榜 / 飙升榜 / 新歌榜 …），给手机端的「排行榜」横滑用。
 *
 * id 统一拼成 `${source}__${bangid}`，与桌面 BoardList 的约定一致 ——
 * 手机端只拿得到这个字符串，取封面时再拆开（见 getFeedBoardCover）。
 * 榜单接口本身**没有封面字段**（BoardItem 只有 id/name/bangid），
 * 所以封面一律走下面的 boardCover 现取。
 */
export const getFeedBoards = async(source?: Source): Promise<MobileFeedBoard[]> => {
  const src = source ?? pickSource()
  const sdk = (musicSdk as unknown as Record<string, any>)[src]
  const lb = sdk?.leaderboard
  if (typeof lb?.getBoards !== 'function') return []
  try {
    const res = await lb.getBoards()
    return (res?.list || [])
      // 榜单 id 各源已经自带 `${source}__${bangid}` 前缀（实测 kw 返回 "kw__93"）。
      // 之前又拼了一次 source，变成 kw__kw__93，拆出来的 bangId 是 "kw" ——
      // 请求直接落空，封面永远是空字符串。这里只补缺前缀的情况。
      .map((b: any) => {
        const raw = String(b.id ?? '')
        return { id: raw.includes('__') ? raw : src + '__' + raw, name: String(b.name ?? ''), source: src }
      })
      .filter((b: MobileFeedBoard) => b.id && b.name)
  } catch {
    return []
  }
}

/**
 * 取某个榜单的封面：用榜单第一首歌的封面。
 * 为什么不在 getFeedBoards 里一起取：6 个榜 = 6 次列表请求，会把「排行榜」这一段
 * 拖到好几秒才出现。改成手机端先把卡片画出来（占位渐变），拿到封面再逐张填进去。
 */
export const getFeedBoardCover = async(boardId: string): Promise<string> => {
  const [src, bangId] = String(boardId || '').split('__')
  if (!src || !bangId) return ''
  const sdk = (musicSdk as unknown as Record<string, any>)[src]
  if (!sdk?.leaderboard?.getList) return ''
  try {
    const res = await sdk.leaderboard.getList(bangId, 1)
    const first = (res?.list || [])[0]
    if (!first) return ''
    const info: any = toNewMusicInfo(first)
    return String(info?.meta?.picUrl || info?.picUrl || '')
  } catch {
    return ''
  }
}

const lxData = (window as any).lxData || ((window as any).lxData = {})
lxData.feed = {
  songLists: getFeedSongLists,
  tags: getFeedTags,
  boards: getFeedBoards,
  boardCover: getFeedBoardCover,
}
