// 本文件由 09-安卓端/probes/a011-platform-adapter/gen-manifest.mjs 生成，请勿手改。
// 真源：05-验证探针/android/a020-bridge-contract/ports.ts（v2）。
// 契约一改，这里必须重新生成；a011 探针会比对生成物是否新鲜，不一致直接判红。

export const PORT_METHODS = {
  playback: [
    'load',
    'play',
    'pause',
    'seek',
    'setVolume',
    'setMute',
    'onProgress',
    'onLevel',
    'onError',
    'reportStatus',
    'dispatchOpenApi',
    'onAction',
    'setControlButtons',
  ], // PlaybackPort · 13
  dsp: [
    'applyScene',
    'applyRecipe',
    'setManual',
    'getLatency',
    'getEqPresets',
    'saveEqPresets',
    'getConvolutionPresets',
    'saveConvolutionPresets',
  ], // DspPort · 8
  source: [
    'install',
    'update',
    'setActive',
    'remove',
    'list',
    'invoke',
    'cancel',
    'onStatus',
    'onUpdateAlert',
    'setAllowUpdateAlert',
    'getCachedUrl',
    'saveUrl',
    'clearUrl',
    'urlCacheCount',
    'clearOther',
    'otherCount',
  ], // SourcePort · 16
  settings: [
    'get',
    'update',
    'onChanged',
    'getThemes',
    'saveTheme',
    'removeTheme',
    'getLastStartInfo',
    'saveLastStartInfo',
    'getPlayInfo',
    'savePlayInfo',
    'getSearchHistoryList',
    'saveSearchHistoryList',
    'getListPositionInfo',
    'saveListPositionInfo',
    'getListPrevSelectId',
    'saveListPrevSelectId',
    'getListUpdateInfo',
    'saveListUpdateInfo',
    'getLeaderboardSetting',
    'saveLeaderboardSetting',
    'getSongListSetting',
    'saveSongListSetting',
    'getSearchSetting',
    'saveSearchSetting',
    'getViewPrevState',
    'saveViewPrevState',
  ], // SettingsPort · 26
  lyrics: [
    'getForPlayer',
    'getRaw',
    'clearRaw',
    'rawCount',
    'getEdited',
    'saveEdited',
    'removeEdited',
    'clearEdited',
    'editedCount',
    'save',
  ], // LyricsPort · 10
  download: [
    'list',
    'create',
    'replace',
    'remove',
    'clear',
  ], // DownloadPort · 5
  sync: [
    'onAction',
    'sendAction',
    'devices',
    'removeDevice',
  ], // SyncPort · 4
  shell: [
    'readClipboard',
    'writeClipboard',
    'getSystemFonts',
    'pickFile',
    'saveFile',
    'openDir',
    'openUrl',
    'cacheSize',
    'clearCache',
  ], // ShellPort · 9
  app: [
    'reportInited',
    'getEnvParams',
    'clearDeeplinkParams',
    'onDeeplink',
    'onSystemThemeChange',
  ], // AppPort · 5
} as const

/** 契约方法总数，96 个。适配器覆盖率的分母。 */
export const PORT_TOTAL = 96

export type PortKey = keyof typeof PORT_METHODS
export type PortMethod<K extends PortKey = PortKey> = (typeof PORT_METHODS)[K][number]
