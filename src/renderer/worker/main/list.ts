// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
// import { throttle } from '@common/utils'

import { SPLIT_CHAR } from '@common/constants'
import { filterFileName, sortInsert, similar, arrPushByPosition, arrShuffle } from '@common/utils/common'
import { joinPath, saveTextChunks } from '@common/utils/nodejs'
import { createLocalMusicInfo } from '@renderer/utils/music'


/**
 * 过滤列表中已播放的歌曲
 */
export const filterMusicList = async({ playedList, listId, list, playerMusicInfo, dislikeInfo, isNext }: {
  /**
   * 已播放列表
   */
  playedList: LX.Player.PlayMusicInfo[]
  /**
   * 列表id
   */
  listId: string
  /**
   * 播放列表
   */
  list: Array<LX.Music.MusicInfo | LX.Download.ListItem>
  /**
   * 下载目录
   */
  // savePath: string
  /**
   * 播放器内当前歌曲（`playInfo.playerPlayIndex`指向的歌曲）
   */
  playerMusicInfo?: LX.Music.MusicInfo | LX.Download.ListItem
  /**
   * 不喜欢的歌曲名字列表
   */
  dislikeInfo: Omit<LX.Dislike.DislikeInfo, 'rules'>

  isNext: boolean
}) => {
  let playerIndex = -1

  const canPlayList: Array<LX.Music.MusicInfo | LX.Download.ListItem> = []
  // Each history item consumes a single occurrence. Preserve old numeric IDs.
  const useLegacy = !!playedList.length && (playedList.some(m => m.listId == listId && !m.isTempPlay && typeof m.musicInfo.id != 'string') ||
    list.some(m => typeof m.id != 'string'))
  const playedCounts = new Map<string, number>()
  const legacyIds: string[] = []
  for (const entry of playedList) {
    if (entry.listId != listId || entry.isTempPlay) continue
    const id = entry.musicInfo.id
    if (useLegacy) legacyIds.push(id)
    else playedCounts.set(id, (playedCounts.get(id) ?? 0) + 1)
  }
  const bySong = dislikeInfo.musicNames.size > 0
  const bySinger = dislikeInfo.singerNames.size > 0
  const byPair = dislikeInfo.names.size > 0
  const checkDislike = bySong || bySinger || byPair
  const normalize = (text: string = '') => {
    if (!text) return ''
    if (text.includes(SPLIT_CHAR.DISLIKE_NAME)) text = text.replaceAll(SPLIT_CHAR.DISLIKE_NAME, SPLIT_CHAR.DISLIKE_NAME_ALIAS)
    return text.toLocaleLowerCase().trim()
  }
  const hasDislike = (info: LX.Music.MusicInfo) => {
    const name = bySong || byPair ? normalize(info.name) : ''
    if (bySong && dislikeInfo.musicNames.has(name)) return true
    const singer = bySinger || byPair ? normalize(info.singer) : ''
    if (bySinger && dislikeInfo.singerNames.has(singer)) return true
    return byPair && dislikeInfo.names.has(name + SPLIT_CHAR.DISLIKE_NAME + singer)
  }

  let isDislike = false
  const filteredList: Array<LX.Music.MusicInfo | LX.Download.ListItem> = list.filter(s => {
    // if (!assertApiSupport(s.source)) return false
    if ('progress' in s) {
      if (!s.isComplate) return false
    } else if (checkDislike && hasDislike(s)) {
      if (s.id != playerMusicInfo?.id) return false
      isDislike = true
    }

    canPlayList.push(s)

    if (useLegacy) {
      const match = legacyIds.findIndex(id => id == s.id)
      if (match < 0) return true
      legacyIds.splice(match, 1)
      return false
    }
    const remaining = playedCounts.get(s.id)
    if (!remaining) return true
    if (remaining === 1) playedCounts.delete(s.id)
    else playedCounts.set(s.id, remaining - 1)
    return false
  })
  if (playerMusicInfo) {
    if (isDislike) {
      // If history already removed the current song, splice(-1) would
      // discard an unrelated track (or restart the cycle one song early).
      if (filteredList.length && !filteredList.some(m => m.id == playerMusicInfo.id)) {
        return { filteredList, canPlayList, playerIndex }
      }
      if (filteredList.length <= 1) {
        filteredList.splice(0, 1)
        if (canPlayList.length > 1) {
          let currentMusicIndex = canPlayList.findIndex(m => m.id == playerMusicInfo.id)
          if (isNext) {
            playerIndex = currentMusicIndex - 1
            if (playerIndex < 0 && canPlayList.length > 1) playerIndex = canPlayList.length - 2
          } else {
            playerIndex = currentMusicIndex
            if (canPlayList.length <= 1) playerIndex = -1
          }
          canPlayList.splice(currentMusicIndex, 1)
        } else canPlayList.splice(0, 1)
      } else {
        let currentMusicIndex = filteredList.findIndex(m => m.id == playerMusicInfo.id)
        if (isNext) {
          playerIndex = currentMusicIndex - 1
          if (playerIndex < 0 && filteredList.length > 1) playerIndex = filteredList.length - 2
        } else {
          playerIndex = currentMusicIndex
          if (filteredList.length <= 1) playerIndex = -1
        }
        filteredList.splice(currentMusicIndex, 1)
      }
    } else {
      playerIndex = (filteredList.length ? filteredList : canPlayList).findIndex(m => m.id == playerMusicInfo.id)
    }
  }
  return {
    filteredList,
    canPlayList,
    playerIndex,
  }
}

export type SortFieldName = 'name' | 'singer' | 'albumName' | 'interval' | 'source'
export type SortFieldType = 'up' | 'down' | 'random'

export const sortListMusicInfo = async(list: LX.Music.MusicInfo[], sortType: SortFieldType, fieldName: SortFieldName, localeId: string) => {
  if (sortType === 'random') {
    arrShuffle(list)
    return list
  }
  if (sortType !== 'up' && sortType !== 'down') return list
  const descending = sortType === 'down'
  const large = list.length >= 64
  if (fieldName === 'interval') {
    // Reuse exact legacy parse results for repeated labels in this sort only.
    // A large catalogue with all unique labels cannot grow this map unbounded.
    const cache = large ? new Map<string, number>() : null
    const read = (value: string) => {
      if (!value) return 0
      const cached = cache?.get(value)
      if (cached !== undefined) return cached
      const parts = value.split(':')
      let seconds = 0
      let unit = 1
      while (parts.length) {
        seconds += parseInt(parts.pop()!) * unit
        unit *= 60
      }
      if (cache && cache.size < 4096) cache.set(value, seconds)
      return seconds
    }
    list.sort((a, b) => {
      const left = descending ? b.interval : a.interval
      const right = descending ? a.interval : b.interval
      if (left == null) return right == null ? 0 : -1
      return right == null ? 1 : read(left) - read(right)
    })
    return list
  }
  if (fieldName !== 'name' && fieldName !== 'singer' && fieldName !== 'source' && fieldName !== 'albumName') return list
  const key = (row: LX.Music.MusicInfo) => fieldName === 'albumName' ? row.meta.albumName : row[fieldName]
  // Reusing a collator avoids an ICU setup per localeCompare. Older runtimes
  // without it and short lists follow the same string method as before.
  let compare: ((a: string, b: string) => number) | undefined
  list.sort((a, b) => {
    const left = key(descending ? b : a)
    const right = key(descending ? a : b)
    if (left == null) return right == null ? 0 : -1
    if (right == null) return 1
    if (typeof left !== 'string' || !large || typeof Intl === 'undefined' || typeof Intl.Collator !== 'function') return left.localeCompare(right, localeId)
    compare ??= new Intl.Collator(localeId).compare
    return compare(left, right)
  })
  return list
}

const variantRxp = /(\(|（).+(\)|）)/g
const variantRxp2 = /\s|'|\.|,|，|&|"|、|\(|\)|（|）|`|~|-|<|>|\||\/|\]|\[/g
/**
 * 过滤列表内重复的歌曲
 * @param list 歌曲列表
 * @param isFilterVariant 是否过滤 Live Explicit 等歌曲名
 * @returns
 */
export const filterDuplicateMusic = async(list: LX.Music.MusicInfo[], isFilterVariant: boolean = true) => {
  type ListMapValue = Array<{ id: string, index: number, musicInfo: LX.Music.MusicInfo }>
  const listMap = new Map<string, ListMapValue>()
  const duplicateList = new Set<string>()
  const handleFilter = (name: string, index: number, musicInfo: LX.Music.MusicInfo) => {
    if (listMap.has(name)) {
      const targetMusicInfo = listMap.get(name)
      targetMusicInfo!.push({
        id: musicInfo.id,
        index,
        musicInfo,
      })
      duplicateList.add(name)
    } else {
      listMap.set(name, [{
        id: musicInfo.id,
        index,
        musicInfo,
      }])
    }
  }
  if (isFilterVariant) {
    list.forEach((musicInfo, index) => {
      let musicInfoName = musicInfo.name.toLowerCase().replace(variantRxp, '').replace(variantRxp2, '')
      musicInfoName ||= musicInfo.name.toLowerCase().replace(/\s+/g, '')
      handleFilter(musicInfoName, index, musicInfo)
    })
  } else {
    list.forEach((musicInfo, index) => {
      const musicInfoName = musicInfo.name.toLowerCase().trim()
      handleFilter(musicInfoName, index, musicInfo)
    })
  }
  // console.log(duplicateList)
  const duplicateNames = Array.from(duplicateList)
  duplicateNames.sort((a, b) => a.localeCompare(b))
  return duplicateNames.map(name => listMap.get(name)!).flat()
}

export const searchListMusic = (list: LX.Music.MusicInfo[], text: string) => {
  const fullMathNameResults = new Set<LX.Music.MusicInfo>()
  const fullMathSingerResults = new Set<LX.Music.MusicInfo>()
  const fullMathAlbumResults = new Set<LX.Music.MusicInfo>()
  const textLower = text.toLowerCase()
  for (const mInfo of list) {
    if (mInfo.name?.toLowerCase().includes(textLower)) {
      fullMathNameResults.add(mInfo)
    } else if (mInfo.singer?.toLowerCase().includes(textLower)) {
      fullMathSingerResults.add(mInfo)
    } else if (mInfo.meta.albumName?.toLowerCase().includes(textLower)) {
      fullMathAlbumResults.add(mInfo)
    }
  }
  let result: LX.Music.MusicInfo[] = []
  let rxp = new RegExp(text.split('').map(s => s.replace(/[.*+?^${}()|[\]\\]/, '\\$&')).join('.*') + '.*', 'i')
  for (const mInfo of list) {
    if (fullMathNameResults.has(mInfo) || fullMathSingerResults.has(mInfo) || fullMathAlbumResults.has(mInfo)) continue

    const str = `${mInfo.name}${mInfo.singer}${mInfo.meta.albumName ? mInfo.meta.albumName : ''}`
    if (rxp.test(str)) result.push(mInfo)
  }

  const sortedList: Array<{ num: number, data: LX.Music.MusicInfo }> = []

  for (const mInfo of result) {
    sortInsert(sortedList, {
      num: similar(text, `${mInfo.name}${mInfo.singer}${mInfo.meta.albumName ? mInfo.meta.albumName : ''}`),
      data: mInfo,
    })
  }
  return [
    ...fullMathNameResults.values(),
    ...fullMathSingerResults.values(),
    ...fullMathAlbumResults.values(),
    ...sortedList.map(item => item.data).reverse(),
  ]
}

/**
 * 创建排序后的列表
 * @param list 原始列表
 * @param position 新位置
 * @param ids 要调整顺序的歌曲id
 * @returns
 */
export const createSortedList = (list: LX.Music.MusicInfo[], position: number, ids: string[]) => {
  const infos: LX.Music.MusicInfo[] = []
  const map = new Map<string, LX.Music.MusicInfo>()
  for (const item of list) map.set(item.id, item)
  for (const id of ids) {
    infos.push(map.get(id)!)
    map.delete(id)
  }
  list = list.filter(mInfo => map.has(mInfo.id))
  arrPushByPosition(list, infos, Math.min(position, list.length))
  return list
}


/**
 * 创建本地列表音乐信息
 * @param filePaths 文件路径
 */
export const createLocalMusicInfos = async(filePaths: string[]): Promise<LX.Music.MusicInfoLocal[]> => {
  const list: LX.Music.MusicInfoLocal[] = []
  for await (const path of filePaths) {
    const musicInfo = await createLocalMusicInfo(path)
    if (!musicInfo) continue
    list.push(musicInfo)
  }

  return list
}

// Resolve collisions after filename filtering and case-folding for Windows.
const exportFileName = (dir: string, extension: string) => {
  const used = new Set<string>()
  const next = new Map<string, number>()
  return (name: string) => {
    const stem = 'lx_list_' + (filterFileName(name) || 'playlist')
    const key = stem.toLowerCase()
    let number = next.get(key) ?? 1
    let candidate: string
    do {
      candidate = number === 1 ? stem : stem + ' (' + number + ')'
      number++
    } while (used.has(candidate.toLowerCase()))
    used.add(candidate.toLowerCase())
    next.set(key, number)
    return joinPath(dir, candidate + extension)
  }
}

type ExportList = LX.List.MyDefaultListInfoFull | LX.List.MyLoveListInfoFull | LX.List.UserListInfoFull

// One BOM and bounded text batches, irrespective of playlist length.
// Never split an individual row (including supplementary Unicode characters).
function* exportChunks(lines: Iterable<string>) {
  let chunk = '\ufeff'
  for (const text of lines) {
    if (chunk.length + text.length > 32768 && chunk) {
      yield chunk
      chunk = ''
    }
    chunk += text
  }
  if (chunk) yield chunk
}
function* textRecords(lists: ExportList[]) {
  for (let i = 0; i < lists.length; i++) {
    if (i) yield '\n\n'
    const rows = lists[i].list
    for (let j = 0; j < rows.length; j++) {
      const m = rows[j]
      yield (j ? '\n' : '') + m.name + '  ' + m.singer + '  ' + (m.meta.albumName ?? '')
    }
  }
}
export const exportPlayListToText = async(savePath: string, lists: ExportList[], isMerge: boolean) => {
  if (isMerge) {
    await saveTextChunks(savePath, exportChunks(textRecords(lists)))
  } else {
    const fileName = exportFileName(savePath, '.txt')
    for (const list of lists) await saveTextChunks(fileName(list.name), exportChunks(textRecords([list])))
  }
}

const csvCell = (value: string) => {
  if (!value) return ''
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value
}
function* csvRecords(lists: ExportList[], header: string) {
  yield header
  let first = true
  for (const list of lists) {
    for (const m of list.list) {
      yield (first ? '' : '\n') + csvCell(m.name) + ',' + csvCell(m.singer) + ',' + csvCell(m.meta.albumName ?? '')
      first = false
    }
  }
}
export const exportPlayListToCSV = async(savePath: string, lists: ExportList[], isMerge: boolean, header: string) => {
  if (isMerge) {
    await saveTextChunks(savePath, exportChunks(csvRecords(lists, header)))
  } else {
    const fileName = exportFileName(savePath, '.csv')
    for (const list of lists) await saveTextChunks(fileName(list.name), exportChunks(csvRecords([list], header)))
  }
}
