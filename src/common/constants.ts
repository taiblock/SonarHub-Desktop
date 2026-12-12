// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by lx-optimize on 2026-11-21: 榜单设置新增 visibleBoards（ADR-012）
export const URL_SCHEME_RXP = /^lxmusic:\/\//

export const SPLIT_CHAR = {
  DISLIKE_NAME: '@',
  DISLIKE_NAME_ALIAS: '#',
} as const

export const STORE_NAMES = {
  APP_SETTINGS: 'config_v2',
  DATA: 'data',
  SYNC: 'sync',
  HOTKEY: 'hot_key',
  USER_API: 'user_api',
  LRC_RAW: 'lyrics',
  LRC_EDITED: 'lyrics_edited',
  THEME: 'theme',
  SOUND_EFFECT: 'sound_effect',
  // M1 · 播放历史。单独一个文件，避免高频写入拖慢 data.json 的整体重写
  PLAY_HISTORY: 'play_history',
} as const

export const APP_EVENT_NAMES = {
  winMainName: 'win_main',
  winLyricName: 'win_lyric',
  trayName: 'tray',
} as const

export const LIST_IDS = {
  DEFAULT: 'default',
  LOVE: 'love',
  TEMP: 'temp',
  DOWNLOAD: 'download',
  PLAY_LATER: null,
} as const

export const DATA_KEYS = {
  viewPrevState: 'viewPrevState',
  playInfo: 'playInfo',
  searchHistoryList: 'searchHistoryList',
  listScrollPosition: 'listScrollPosition',
  listPrevSelectId: 'listPrevSelectId',
  listUpdateInfo: 'listUpdateInfo',
  ignoreVersion: 'ignoreVersion',

  leaderboardSetting: 'leaderboardSetting',
  songListSetting: 'songListSetting',
  searchSetting: 'searchSetting',

  lastStartInfo: 'lastStartInfo',

  // V30 本地账号身份层：只存「账号列表 + 当前账号 id」，不存密码、不隔离数据。
  // 形状：{ accounts: Array<{ id, name, createdAt }>, currentId: string }
  localAccounts: 'localAccounts',
} as const

// P12：榜单显示配置的形状是「源 id → 榜单 id 数组」；默认给空对象（= 全部显示）。
// 这里单独声明而不是写 `{} as Record<...>` —— standard-with-typescript 禁止对对象字面量做类型断言
const emptyVisibleBoards: Record<string, string[]> = {}

export const DEFAULT_SETTING = {
  leaderboard: {
    source: 'kw',
    boardId: 'kw__16',
    // P12：每个音源显示哪些榜单（源 id → 榜单 id 数组）。键不存在 = 全部显示，
    // 这样上游新增榜单时不会因为「没勾过」而被藏起来
    visibleBoards: emptyVisibleBoards,
  },

  songList: {
    source: 'kw',
    sortId: 'new',
    tagId: '',
  },

  search: {
    temp_source: 'kw',
    source: 'all',
    type: 'music',
  },

  viewPrevState: {
    // P13：/search 已不是路由页，默认视图回落到歌单页
    url: '/songList/list',
    query: {},
  },
}

export const DOWNLOAD_STATUS = {
  RUN: 'run',
  WAITING: 'waiting',
  PAUSE: 'pause',
  ERROR: 'error',
  COMPLETED: 'completed',
} as const

export const QUALITYS = ['flac24bit', 'flac', 'wav', 'ape', '320k', '192k', '128k'] as const

export const TRAY_AUTO_ID = -1
