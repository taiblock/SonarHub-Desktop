import fs from 'node:fs'
import path from 'node:path'
import { basename, extname } from '@common/utils/nodejs'
import { toRaw } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import {
  createUserList,
  getListMusics,
  getUserLists,
  overwriteListMusics,
} from '@renderer/store/list/action'
import { createLocalMusicInfo } from './music'

/**
 * 本地音乐库：目录扫描 + 增量入库。
 *
 * 为什么不照搬 Alger 的 main 进程 scanner：
 * - 本方渲染层有 nodeIntegration，fs 与 music-metadata 都能直接用；
 *   而 `utils/music.ts` 里的 `createLocalMusicInfo()` 已经把单文件解析做好了
 *   （含歌手/时长/专辑/扩展名），再来一套主进程 IPC 只是把同一件事写第二遍。
 * - 歌曲不另建存储 —— 直接落进一个固定 id 的列表，播放/收藏/排序/搜索/同步
 *   全部复用列表系统。Alger 那套独立 store + 独立页面只为了显示，本方不需要。
 *
 * 增量口径：文件路径是身份，mtime 是内容版本。路径在且 mtime 没变 → 原样保留；
 * 新增或 mtime 变了 → 重新解析；路径不在了 → 从库里移除。
 */

/** 固定列表 id。不用随机 id，这样侧边栏入口与扫描逻辑永远指向同一张表 */
export const LOCAL_MUSIC_LIST_ID = 'local_library'

/** 支持的音频格式。比 Alger 多两个：ape / wma 在本方下载链路里本来就出现 */
export const SUPPORTED_AUDIO_FORMATS = [
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.m4a',
  '.aac',
  '.opus',
  '.ape',
  '.wma',
] as const

const FORMAT_SET = new Set<string>(SUPPORTED_AUDIO_FORMATS)

/** 元数据解析并发。8 个以上会把渲染层的 UI 帧率拖下去 */
const PARSE_CONCURRENCY = 4

/** 单个目录最多递归深度。防止误选到包含符号链接环的目录时无限走下去 */
const MAX_DEPTH = 32

export interface ScannedFile {
  path: string
  mtime: number
  size: number
}

export interface ScanProgress {
  phase: 'scanning' | 'parsing' | 'saving'
  done: number
  total: number
}

export interface ScanResult {
  total: number
  added: number
  changed: number
  unchanged: number
  failed: number
  removed: number
}

const isSupported = (filePath: string) => FORMAT_SET.has(extname(filePath).toLowerCase())

/**
 * 递归收集音频文件。
 *
 * 单个子目录读失败（权限、盘符掉线）只记一笔继续 —— 选一个几百 G 的音乐盘时，
 * 不会因为某个不能读的文件夹就把整次扫描作废。
 */
export const scanMusicFiles = async(folders: string[], onProgress?: (p: ScanProgress) => void): Promise<ScannedFile[]> => {
  const results: ScannedFile[] = []

  const walk = async(dir: string, depth: number): Promise<void> => {
    if (depth > MAX_DEPTH) return
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch (err) {
      console.warn('[localMusic] 目录读取失败，跳过:', dir, err)
      return
    }

    for (const entry of entries) {
      // 隐藏目录基本是系统缓存（.git / @eaDir / .DS_Store），扫它们纯属浪费
      if (entry.name.startsWith('.')) continue
      const fullPath = path.join(dir, entry.name)

      if (entry.isDirectory()) {
        await walk(fullPath, depth + 1)
        continue
      }
      if (!entry.isFile() || !isSupported(fullPath)) continue

      try {
        const stat = await fs.promises.stat(fullPath)
        results.push({ path: fullPath, mtime: stat.mtimeMs, size: stat.size })
        if (results.length % 50 === 0) onProgress?.({ phase: 'scanning', done: results.length, total: results.length })
      } catch (err) {
        console.warn('[localMusic] 文件信息读取失败，跳过:', fullPath, err)
      }
    }
  }

  for (const folder of folders) {
    if (!folder) continue
    try {
      const stat = await fs.promises.stat(folder)
      if (!stat.isDirectory()) {
        console.warn('[localMusic] 不是目录，跳过:', folder)
        continue
      }
      await walk(folder, 0)
    } catch (err) {
      console.warn('[localMusic] 文件夹不存在或不可访问，跳过:', folder, err)
    }
  }

  return results
}

/** 解析失败时的兜底条目：至少让用户在库里看到这个文件，而不是无声无息地消失 */
const buildFallbackInfo = (file: ScannedFile): LX.Music.MusicInfoLocal => {
  const ext = extname(file.path)
  return {
    id: file.path,
    name: basename(file.path, ext),
    singer: '',
    source: 'local',
    interval: null,
    meta: {
      filePath: file.path,
      ext: ext.replace(/^\./, ''),
      songId: file.path,
      albumName: '',
      picUrl: '',
      mtime: file.mtime,
    },
  }
}

/**
 * 并发解析元数据。
 *
 * 用索引写回而不是 push，保证列表顺序与扫描顺序一致 —— 否则每次增量扫描
 * 新解析出来的几首都跑到列表末尾，用户看着像「歌自己动了」。
 */
const parseFiles = async(files: ScannedFile[], onProgress?: (p: ScanProgress) => void) => {
  const results = new Array<LX.Music.MusicInfoLocal>(files.length)
  const failed: number[] = []
  let index = 0
  let done = 0

  const worker = async() => {
    while (index < files.length) {
      const current = index++
      const file = files[current]
      try {
        const info = await createLocalMusicInfo(file.path)
        if (info == null) {
          failed.push(current)
          results[current] = buildFallbackInfo(file)
        } else {
          info.meta.mtime = file.mtime
          results[current] = info
        }
      } catch (err) {
        console.warn('[localMusic] 元数据解析失败，使用兜底条目:', file.path, err)
        failed.push(current)
        results[current] = buildFallbackInfo(file)
      }
      done++
      onProgress?.({ phase: 'parsing', done, total: files.length })
    }
  }

  await Promise.all(Array.from({ length: Math.min(PARSE_CONCURRENCY, files.length) }, worker))
  return { infos: results, failedCount: failed.length }
}

/** 确保固定 id 的本地音乐库列表存在 */
const ensureLibraryList = async() => {
  const lists = await getUserLists()
  if (lists.some(list => list.id === LOCAL_MUSIC_LIST_ID)) return
  await createUserList({ id: LOCAL_MUSIC_LIST_ID, name: '本地音乐', position: 0 })
}

/**
 * 全量对账本地音乐库。
 *
 * 用「覆盖」而不是 add/remove 逐条操作：一次扫描可能有成千上万首歌，
 * 逐条 IPC 会把主进程 db 写爆；而且增量逻辑本身已经算出了完整结果，
 * 一次覆盖反而是最不容易出错的路径。
 */
export const syncLocalMusicLibrary = async(onProgress?: (p: ScanProgress) => void): Promise<ScanResult> => {
  const folders = appSetting['localMusic.folders']
  const files = await scanMusicFiles(folders, onProgress)

  await ensureLibraryList()
  // 列表里可能混有用户手动加进来的在线歌曲，先按 source 窄化到 local。
  // 不窄化会让 meta.filePath / meta.mtime 在 TS 上报错，运行时也会读到 undefined。
  const existing = toRaw(await getListMusics(LOCAL_MUSIC_LIST_ID)).filter(
    (info): info is LX.Music.MusicInfoLocal => info.source === 'local' && 'filePath' in info.meta,
  )
  const existingByPath = new Map(existing.map(info => [info.meta.filePath, info]))

  const toParse: ScannedFile[] = []
  let changed = 0
  const kept: LX.Music.MusicInfoLocal[] = []
  const currentPaths = new Set<string>()

  for (const file of files) {
    currentPaths.add(file.path)
    const old = existingByPath.get(file.path)
    if (old == null) {
      toParse.push(file)
      continue
    }
    if ((old.meta.mtime ?? 0) !== file.mtime) {
      toParse.push(file)
      changed++
      continue
    }
    kept.push(old)
  }

  const removed = existing.filter(info => !currentPaths.has(info.meta.filePath)).length
  const { infos, failedCount } = await parseFiles(toParse, onProgress)

  onProgress?.({ phase: 'saving', done: files.length, total: files.length })
  await overwriteListMusics({
    listId: LOCAL_MUSIC_LIST_ID,
    musicInfos: toRaw([...kept, ...infos]),
  })
  updateSetting({ 'localMusic.lastScan': Date.now() })

  return {
    total: files.length,
    added: toParse.length - changed,
    changed,
    unchanged: kept.length,
    failed: failedCount,
    removed,
  }
}
