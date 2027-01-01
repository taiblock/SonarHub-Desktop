// M1 · 渲染层对播放历史通道的封装。
//
// 不写进 utils/ipc.ts：那个文件的导出面是 96 方法的跨平台契约，播放历史是
// 桌面独有实现（安卓端自己管存储），塞进去会让安卓门禁逐条比对时误报缺实现。

import { rendererInvoke } from '@common/rendererIpc'
import { PLAY_HISTORY_EVENT_NAME } from '@common/ipcNames'
import type { PlayHistoryDb, PlayHistoryEntry } from '@common/playHistory'

export const getPlayHistory = async(): Promise<PlayHistoryDb> =>
  rendererInvoke<undefined, PlayHistoryDb>(PLAY_HISTORY_EVENT_NAME.get, undefined)

export const addPlayHistoryEntry = async(entry: PlayHistoryEntry): Promise<void> =>
  rendererInvoke<{ entry: PlayHistoryEntry }>(PLAY_HISTORY_EVENT_NAME.add, { entry })

export const removePlayHistory = async(ids: string[]): Promise<void> =>
  rendererInvoke<{ ids: string[] }>(PLAY_HISTORY_EVENT_NAME.remove, { ids })

export const clearPlayHistory = async(): Promise<void> =>
  rendererInvoke<undefined>(PLAY_HISTORY_EVENT_NAME.clear, undefined)
