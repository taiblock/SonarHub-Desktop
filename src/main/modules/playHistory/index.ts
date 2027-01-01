import { mainHandle } from '@common/mainIpc'
import { PLAY_HISTORY_EVENT_NAME } from '@common/ipcNames'
import type { PlayHistoryDb, PlayHistoryEntry } from '@common/playHistory'
import { addEntry, clearHistory, getHistory, hookBeforeQuit, removeEntries } from './store'

export default () => {
  hookBeforeQuit()

  mainHandle<undefined, PlayHistoryDb>(
    PLAY_HISTORY_EVENT_NAME.get,
    async() => getHistory(),
  )

  mainHandle<{ entry: PlayHistoryEntry }>(
    PLAY_HISTORY_EVENT_NAME.add,
    async({ params }) => {
      // 只收不返：调用方在渲染层已经把自己那条 push 进数组了，
      // 回传整份历史（最多 1000 条）等于每切一首歌就跨进程搬 150KB
      addEntry(params.entry)
    },
  )

  mainHandle<{ ids: string[] } | { id: string }>(
    PLAY_HISTORY_EVENT_NAME.remove,
    async({ params }) => {
      removeEntries('ids' in params ? params.ids : [params.id])
    },
  )

  mainHandle<undefined>(
    PLAY_HISTORY_EVENT_NAME.clear,
    async() => {
      clearHistory()
    },
  )
}
