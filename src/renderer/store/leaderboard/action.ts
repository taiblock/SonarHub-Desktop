// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by lx-optimize on 2026-11-22
// import { getLeaderboardSetting } from '@renderer/utils/data'
import { deduplicationList, toNewMusicInfo } from '@renderer/utils'
import musicSdk from '@renderer/utils/musicSdk'
import { markRaw, markRawList } from '@common/utils/vueTools'
import { boards, type Board, listDetailInfo, type ListDetailInfo } from './state'

const cache = new Map<string, any>()
let activeVersion = 0

export const setBoard = (board: Board, source: LX.OnlineSource) => {
  // P15：「聚合搜索」(all) 不是榜单音源，getBoardsList 对它拿不到目录。
  // markRaw(undefined) 会抛 Object.defineProperty called on non-object，
  // 然后 webpack 报错浮层盖住整页 —— 用户看到的就是「切聚合大全就白屏」。
  if (!board || !Array.isArray(board.list)) return
  boards[source] = markRaw(board)
}

export const setListDetail = (result: ListDetailInfo, id: string, page: number) => {
  listDetailInfo.list = markRaw([...result.list])
  listDetailInfo.id = id
  listDetailInfo.source = result.source
  if (page == 1 || (result.total && result.list.length)) listDetailInfo.total = result.total
  else listDetailInfo.total = result.limit * page
  listDetailInfo.limit = result.limit
  listDetailInfo.page = page

  if (result.list.length) listDetailInfo.noItemLabel = ''
  else if (page == 1) listDetailInfo.noItemLabel = window.i18n.t('no_item')
}
export const clearListDetail = () => {
  ++activeVersion
  listDetailInfo.list = []
  listDetailInfo.id = ''
  listDetailInfo.source = null
  listDetailInfo.total = 0
  listDetailInfo.limit = 30
  listDetailInfo.page = 1
  listDetailInfo.key = null
  listDetailInfo.noItemLabel = ''
}

export const getBoardsList = async(source: LX.OnlineSource): Promise<Board | null> => {
  // const source = (await getLeaderboardSetting()).source as LX.OnlineSource
  // 「all」只有搜索能力，没有 leaderboard.getBoards；返回 null 让调用方说清楚原因，
  // 不要返回 undefined 让下游 markRaw 抛异常。
  const sdk = musicSdk[source]?.leaderboard
  // 保留 this：getBoards 内部会写 this.list，抽出来裸调会变成
  // "Cannot set properties of undefined (setting 'list')"
  return typeof sdk?.getBoards === 'function' ? sdk.getBoards() as Promise<Board> : null
}

/**
 * 获取排行榜内单页歌曲
 * @param id 排行榜id  {souce}__{id}
 * @param isRefresh 是否跳过缓存
 * @returns
 */
export const getListDetail = async(id: string, page: number, isRefresh = false): Promise<ListDetailInfo> => {
  // let [source, bangId] = tabId.split('__')
  // if (!bangId) return
  let key = `${id}__${page}`

  if (!isRefresh && cache.has(key)) return cache.get(key)

  const [source, bangId] = id.split('__') as [LX.OnlineSource, string]

  return musicSdk[source]?.leaderboard?.getList(bangId, page).then((result: ListDetailInfo) => {
    result.list = markRawList(deduplicationList(result.list.map(m => toNewMusicInfo(m)) as LX.Music.MusicInfoOnline[]))
    cache.set(key, result)
    return result
  })
}


/**
 * 获取排行榜内全部歌曲
 * @param id 排行榜id  {souce}__{id}
 * @param isRefresh 是否跳过缓存
 * @returns
 */
export const getListDetailAll = async(id: string, isRefresh = false): Promise<LX.Music.MusicInfoOnline[]> => {
  const [source, bangId] = id.split('__') as [LX.OnlineSource, string]
  // console.log(source, id)
  // eslint-disable-next-line @typescript-eslint/promise-function-async
  const loadData = async(id: string, page: number): Promise<ListDetailInfo> => {
    let key = `${source}__${id}__${page}`
    if (!isRefresh && cache.has(key)) return cache.get(key)

    return musicSdk[source]?.leaderboard.getList(id, page).then((result: ListDetailInfo) => {
      result.list = markRawList(deduplicationList(result.list.map(m => toNewMusicInfo(m)) as LX.Music.MusicInfoOnline[]))
      cache.set(key, result)
      return result
    }) ?? Promise.reject(new Error('source not found' + source))
  }
  // eslint-disable-next-line @typescript-eslint/promise-function-async
  return loadData(bangId, 1).then((result: ListDetailInfo) => {
    if (result.total <= result.limit) return result.list

    let maxPage = Math.ceil(result.total / result.limit)
    // eslint-disable-next-line @typescript-eslint/promise-function-async
    const loadDetail = (loadPage = 2): Promise<ListDetailInfo['list']> => {
      return loadPage == maxPage
        ? loadData(bangId, loadPage).then((result: ListDetailInfo) => result.list)
        // eslint-disable-next-line @typescript-eslint/promise-function-async
        : loadData(bangId, loadPage).then((result1: ListDetailInfo) => loadDetail(++loadPage).then((result2: ListDetailInfo['list']) => [...result1.list, ...result2]))
    }
    return loadDetail().then(result2 => [...result.list, ...result2])
  }).then((list: ListDetailInfo['list']) => deduplicationList(list))
}


/**
 * 获取并设置排行榜内单页歌曲
 * @param id 排行榜id  {souce}__{id}
 * @param isRefresh 是否跳过缓存
 * @returns
 */
export const getAndSetListDetail = async(id: string, page: number, isRefresh = false): Promise<boolean> => {
  const key = String(id) + '__' + page
  if (!isRefresh && listDetailInfo.key === key && listDetailInfo.list.length) return false

  if (listDetailInfo.id !== id || listDetailInfo.page !== page) clearListDetail()
  const request = ++activeVersion
  listDetailInfo.id = id
  listDetailInfo.page = page
  listDetailInfo.source = id.split('__')[0] as LX.OnlineSource
  listDetailInfo.key = key
  listDetailInfo.noItemLabel = window.i18n.t('list__loading')

  try {
    const result = await getListDetail(id, page, isRefresh)
    if (request !== activeVersion) return false
    setListDetail(result, id, page)
    return true
  } catch (error: unknown) {
    if (request !== activeVersion) return false
    const code = typeof error === 'object' && error ? (error as { code?: string }).code : null
    const reason = code === 'chart_access' ? 'leaderboard__unavailable_access' :
      code === 'chart_busy' ? 'leaderboard__unavailable_busy' :
        code === 'chart_timeout' || code === 'chart_network' ? 'leaderboard__unavailable_connection' :
          code === 'chart_format' ? 'leaderboard__unavailable_data' : 'list__load_failed'
    listDetailInfo.noItemLabel = window.i18n.t(reason)
    throw error
  }
}
