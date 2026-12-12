// A-020 · 音枢安卓端桥接契约（v2，2026-11-26 修订）
//
// 定位：这是 renderer 与宿主之间**唯一**的接缝。桌面侧由 Electron 实现，
// 安卓侧由 Kotlin 实现；renderer 代码只认这里的方法名，不认 IPC 事件名。
// 因此本文件一旦冻结，改一个方法名等于两端同时改 —— 这正是想要的。
//
// 三条硬规则（由 check.mjs 强制，不靠自觉）：
//   1. 每个方法都要在 kotlin/Ports.kt 里有同名方法。名字对不上直接判红。
//   2. 桌面版 utils/ipc.ts 的每个导出，必须在 manifest.mjs 里被指派到某个方法，
//      或被明确标为 desktop-only 并给出安卓替代方案。新增 IPC 而不更新映射 = 判红。
//   3. 桌面专属能力（窗口、热键、桌面歌词窗口、应用内更新）不伪装成 Port。
//      它们在安卓上不是「待实现」，而是「不该存在」，替代方案写在 manifest 里。
//
// 标注约定：
//   `// ← ipc:a, ipc:b`  该方法吸收桌面版这几个 IPC 导出
//   `// [android-only]`  安卓新增能力，桌面版没有对应 IPC（因为桌面在 WebView 里直接播）
//
// ── v2 改了什么（12 条，方法数 99 → 96）──────────────────────────────────
// 评审见 03-设计文档/安卓端/平台桥契约-v2评审.md。判据不是「名字对不对得上」，
// 而是「调用方按这个名字调，会得到它以为的那个结果吗」。三类错：
//
//   A. 参数被宿主丢掉 → 静默执行了更大的动作（最危险）
//      · 删 lyrics.clear(musicId)：桌面 clearLyric 零调用方，且与 clearLyricRaw 同通道
//        （clear_lyric_raw，全清），清一首会清掉全部
//      · 删 source.getOther()：桌面 get_other_source 要 key，0 参调用查空桶返回 []
//      · 删 source.saveOther(list)：桌面要 {id, list}，缺 id 会写进 undefined 桶；零调用方
//
//   B. 入参不够表达调用方的意图（宿主只能猜，猜错不报错）
//      · invoke 加第 4 参 requestKey：key 必须调用方生成，否则 cancel 无从对应
//      · clearUrl() 改全清：桌面 musicUrlClear 本就全清，唯一调用方也是「清空全部」
//      · clearRaw() 改全清：同上，clear_lyric_raw 全清
//      · settings.getThemes 返回 ThemeBundle：不能丢 themes/userThemes 之分（removeTheme
//        只该删用户主题），也不能丢背景图 URL base（丢了自定义主题背景全 404）
//      · save / saveEdited 收 LyricInfo：只传 lrc 字符串会丢翻译/罗马音/逐字（数据丢失）
//      · download.create 加 addMusicLocationType：缺了落到默认分支，用户选了「顶部」也不生效
//
//   C. 同名不同事 / 隐含宿主状态
//      · download.update(taskId, patch) → replace(list)：桌面队列状态机在渲染层，宿主只持久化；
//        按条改会引出「读全表-改一条-写回」的覆盖竞态
//      · shell.openSaveDir() → saveFile(opts)：桌面 show_save_dialog 是「另存为对话框」，
//        不是「打开下载目录」，名字会诱导 M3 调错
//
// ── v2.1 签名订正（方法数仍是 96，只改两处返回类型）────────────────────────
// v2 的 12 条审的是「参数够不够表达意图」，没审「返回类型与宿主传输方式是否一致」。
// 适配器接完最后四个端口时，这两处矛盾暴露出来了 —— 声明成 void 的走不了 send，
// 声明成 Promise 的走不了 mainOn，最后只能靠例外清单绕，而例外清单正是下一轮假绿的温床：
//
//   · SyncPort.sendAction: void → Promise<unknown>
//     桌面 `sync_action` 是 mainHandle，且 get_server_status / get_client_status / generate_code
//     三个动作**就是靠返回值交结果**的；声明 void 等于让这三个查询永远拿不到数据。
//   · AppPort.clearDeeplinkParams: Promise<void> → void
//     桌面 `clear_env_params_deeplink` 是 mainOn（渲染层一直用 ipcRenderer.send），没有回执可等。
//
// 判据只有一条：**签名必须描述宿主真实做的事**。描述不了就改签名，不要让适配器写例外。

export type Unsubscribe = () => void
export type Quality = '128k' | '320k' | 'flac' | 'flac24bit' | 'hires' | 'atmos' | 'master'
export type PlayState = 'idle' | 'buffering' | 'playing' | 'paused' | 'stopped' | 'error'
export type SceneId = string
export type RecipeId = string
export type AddMusicLocationType = 'top' | 'bottom'

export interface Track {
  id: string
  source: string
  name: string
  singer: string
  interval?: string
}

/** 进度/状态快照。宿主侧以 ≤200ms 节流上报，渲染层不再自己算时间。 */
export interface ProgressInfo {
  state: PlayState
  position: number
  duration: number
  buffered: number
}

/** 输出电平。P36 那套 `getOutputLevel()` 端到端判据就挂在这个字段上。 */
export interface LevelInfo {
  rms: number
  peak: number
  lufs: number
}

export interface DspParams {
  vinyl: number
  width: number
  warmth: number
  drive: number
  eq: number[]
  limiter: number
}

export interface Preset {
  id: string
  name: string
  data: unknown
}

export interface SourceMeta {
  id: string
  name: string
  version?: string
  /** 平台键（wy/tx/kw/kg/mg…）→ 该平台的音质与支持动作 */
  sources: Record<string, { name: string; qualitys: Quality[]; actions: string[] }>
}

/** 源脚本更新结果。changed=false 表示脚本内容与已装版本一致，meta 仍是当前元信息。 */
export interface SourceUpdateResult {
  meta: SourceMeta
  changed: boolean
}

export interface SourceResult {
  url?: string
  quality?: Quality
  /** 部分源要求带 Referer/UA 才允许拉流，必须原样透传给播放内核 */
  headers?: Record<string, string>
  raw?: unknown
}

export interface UserApiStatus {
  status: 'idle' | 'loading' | 'ready' | 'error'
  message?: string
}

/**
 * 歌词四轨。字段与桌面 `LX.Music.LyricInfo` 一一对应 —— 不能只传 `lyric`：
 * 用户编辑一次歌词（哪怕只是调偏移）回来发现翻译/罗马音/逐字没了，是数据丢失且不报错。
 */
export interface LyricInfo {
  /** 原文 LRC */
  lyric: string
  /** 翻译 */
  tlyric?: string | null
  /** 罗马音 */
  rlyric?: string | null
  /** 逐字 */
  lxlyric?: string | null
}

/** 主题。`isCustom` 决定它能不能被 removeTheme 删掉（内置主题是打包资源，删不掉）。 */
export interface Theme {
  id: string
  name: string
  isDark: boolean
  isDarkFont: boolean
  isCustom: boolean
  /** CSS 变量表：--color-* / --background-image 等。渲染层直接灌到 :root */
  config: Record<string, unknown>
}

export interface ThemeBundle {
  themes: Theme[]
  /** 用户导入的主题。与 themes 分开，是因为 removeTheme 只该删这一份 */
  userThemes: Theme[]
  /**
   * 主题背景图的 URL base —— 不是「数据目录」这种装饰性信息。
   * 渲染层 `buildBgUrl(originUrl, base)` 把 `--background-image` 的相对路径拼成可用 URL；
   * 少了它，自定义主题的背景图全部 404，页面变纯色。
   * 桌面是文件路径；安卓给 WebView 能直接拼的形式（如 Capacitor 的 `_capacitor_file_` 前缀）。
   */
  imageBaseUrl: string
}

export type DownloadTaskStatus = 'run' | 'waiting' | 'pause' | 'error' | 'completed'
export type DownloadFileExt = 'mp3' | 'flac' | 'wav' | 'ape'

/**
 * 下载队列的一项。字段与桌面 `LX.Download.ListItem` 对齐 —— 宿主只负责持久化，
 * 进度、重试、状态迁移都由渲染层的队列状态机算好再整表写回。
 */
export interface DownloadTask {
  id: string
  /** 桌面拼写就是 isComplate（少一个 e）。别顺手改 —— 改了两端就要多一层字段映射 */
  isComplate: boolean
  status: DownloadTaskStatus
  statusText: string
  downloaded: number
  total: number
  progress: number
  speed: string
  writeQueue: number
  metadata: {
    musicInfo: unknown
    url: string | null
    quality: Quality
    ext: DownloadFileExt
    fileName: string
    filePath: string
    listId?: string
  }
}

export interface SaveFileOptions {
  title?: string
  /** 对话框里的默认文件名（含扩展名） */
  defaultName?: string
  /** 允许的扩展名，如 ['mp3', 'flac']；空表示不限 */
  extensions?: string[]
}

// ─────────────────────────────────────────────────────────────────────────────
// 1) 播放控制（高频、小载荷）
// ─────────────────────────────────────────────────────────────────────────────
export interface PlaybackPort {
  // [android-only] 桌面版由 WebView 里的 <audio> 自己播，安卓必须显式下发
  load(track: Track, quality: Quality): Promise<void>
  play(): Promise<void>
  pause(): Promise<void>
  seek(ms: number): Promise<void>
  setVolume(v: number): Promise<void>
  setMute(mute: boolean): Promise<void>

  /** [android-only] 进度流；宿主节流 ≤200ms，渲染层据此驱动歌词与进度条 */
  onProgress(cb: (p: ProgressInfo) => void): Unsubscribe
  /** [android-only] 电平流；供可视化与 P36 的端到端音效判据 */
  onLevel(cb: (p: LevelInfo) => void): Unsubscribe
  /** [android-only] 播放错误（解码失败 / 403 / 网络断） */
  onError(cb: (e: { code: string; message: string }) => void): Unsubscribe

  // ← ipc:sendPlayerStatus  渲染层状态回灌（宿主据此刷通知栏与 MediaSession）
  reportStatus(patch: Partial<ProgressInfo>): void
  // ← ipc:sendOpenAPIAction  openapi 动作下发
  dispatchOpenApi(action: string): Promise<unknown>
  // ← ipc:onPlayerAction  宿主侧按钮（通知栏 / 蓝牙 / 线控）→ 渲染层
  onAction(cb: (action: string, data?: unknown) => void): Unsubscribe
  // ← ipc:setPlayerAction  渲染层声明当前可用的播放器按钮集合
  setControlButtons(flags: Record<string, boolean>): void
}

// ─────────────────────────────────────────────────────────────────────────────
// 2) DSP 参数（中频、结构化）
// ─────────────────────────────────────────────────────────────────────────────
export interface DspPort {
  applyScene(id: SceneId): Promise<void>
  applyRecipe(id: RecipeId): Promise<void>
  setManual(p: Partial<DspParams>): Promise<void>
  /** 端到端延迟（ms）。AVRCP 与歌词对齐全靠它，必须真实测量而非估算。 */
  getLatency(): Promise<number>

  // ← ipc:getUserSoundEffectEQPresetList
  getEqPresets(): Promise<Preset[]>
  // ← ipc:saveUserSoundEffectEQPresetList
  saveEqPresets(list: Preset[]): Promise<void>
  // ← ipc:getUserSoundEffectConvolutionPresetList
  getConvolutionPresets(): Promise<Preset[]>
  // ← ipc:saveUserSoundEffectConvolutionPresetList
  saveConvolutionPresets(list: Preset[]): Promise<void>
}

// ─────────────────────────────────────────────────────────────────────────────
// 3) 音源运行时（低频、重载荷）
// ─────────────────────────────────────────────────────────────────────────────
export interface SourcePort {
  // ← ipc:importUserApi
  install(script: string): Promise<SourceMeta>
  // ← ipc:updateUserApi
  update(id: string, script: string): Promise<SourceUpdateResult>
  // ← ipc:setUserApi
  setActive(id: string): Promise<void>
  // ← ipc:removeUserApi
  remove(ids: string[]): Promise<void>
  // ← ipc:getUserApiList
  list(): Promise<SourceMeta[]>
  /**
   * ← ipc:sendUserApiRequest
   * `requestKey` 必须由调用方生成并持有，与 `cancel` 成对。宿主自己造 key 的话调用方
   * 拿不到，取消就无从对应；也不能靠 invoke 的返回值回传 —— 搜索是立即发起的，
   * 等 Promise 回来再取消已经晚了（桌面在调用点就生成 `request__${...}`）。
   */
  invoke(sourceId: string, action: string, info: unknown, requestKey: string): Promise<SourceResult>
  // ← ipc:userApiRequestCancel
  cancel(requestKey: string): Promise<void>
  // ← ipc:onUserApiStatus
  onStatus(cb: (s: UserApiStatus) => void): Unsubscribe
  // ← ipc:onShowUserApiUpdateAlert
  onUpdateAlert(cb: (m: SourceMeta) => void): Unsubscribe
  // ← ipc:setAllowShowUserApiUpdateAlert
  setAllowUpdateAlert(id: string, allow: boolean): Promise<void>

  // ← ipc:getMusicUrl  已解析 URL 的缓存（键 = musicId_quality）
  getCachedUrl(musicId: string, quality: Quality): Promise<string | null>
  // ← ipc:saveMusicUrl
  saveUrl(musicId: string, quality: Quality, url: string): Promise<void>
  /**
   * ← ipc:clearMusicUrl
   * **全清，不是按条清**。桌面 musicUrlClear 无参；唯一调用方是设置页「清空 URL 缓存」。
   * 想做「清这一首」得另加 removeUrl(musicId, quality)，那时宿主需要新的 DB 方法 ——
   * 将来真有调用方再说，现在不猜。
   */
  clearUrl(): Promise<void>
  // ← ipc:getMusicUrlCount
  urlCacheCount(): Promise<number>

  // 「其它音源」（换源搜索结果）的持久化：只保留清空与计数，写入路径在桌面已停用
  // ← ipc:clearOtherSource
  clearOther(): Promise<void>
  // ← ipc:getOtherSourceCount
  otherCount(): Promise<number>
}

// ─────────────────────────────────────────────────────────────────────────────
// 扩展 Port：M1 不冻结，但必须先占用命名空间，避免 M3 时各写一套
// ─────────────────────────────────────────────────────────────────────────────

/** 设置与视图状态持久化。安卓用 Room + DataStore 替换桌面的 JSON 文件。 */
export interface SettingsPort {
  // ← ipc:getSetting
  get(): Promise<Record<string, unknown>>
  // ← ipc:updateSetting
  update(patch: Record<string, unknown>): Promise<void>
  // ← ipc:onSettingChanged
  onChanged(cb: (patch: Record<string, unknown>) => void): Unsubscribe

  // ← ipc:getThemes, ipc:saveTheme, ipc:removeTheme
  getThemes(): Promise<ThemeBundle>
  saveTheme(theme: Theme): Promise<void>
  removeTheme(id: string): Promise<void>

  // ← ipc:getLastStartInfo, ipc:saveLastStartInfo
  getLastStartInfo(): Promise<unknown>
  saveLastStartInfo(info: unknown): void
  // ← ipc:getPlayInfo, ipc:savePlayInfo
  getPlayInfo(): Promise<unknown>
  savePlayInfo(info: unknown): void
  // ← ipc:getSearchHistoryList, ipc:saveSearchHistoryList
  getSearchHistoryList(): Promise<unknown>
  saveSearchHistoryList(list: unknown): void
  // ← ipc:getListPositionInfo, ipc:saveListPositionInfo
  getListPositionInfo(): Promise<unknown>
  saveListPositionInfo(info: unknown): void
  // ← ipc:getListPrevSelectId, ipc:saveListPrevSelectId
  getListPrevSelectId(): Promise<unknown>
  saveListPrevSelectId(id: unknown): void
  // ← ipc:getListUpdateInfo, ipc:saveListUpdateInfo
  getListUpdateInfo(): Promise<unknown>
  saveListUpdateInfo(info: unknown): void
  // ← ipc:getLeaderboardSetting, ipc:saveLeaderboardSetting
  getLeaderboardSetting(): Promise<unknown>
  saveLeaderboardSetting(v: unknown): void
  // ← ipc:getSongListSetting, ipc:saveSongListSetting
  getSongListSetting(): Promise<unknown>
  saveSongListSetting(v: unknown): void
  // ← ipc:getSearchSetting, ipc:saveSearchSetting
  getSearchSetting(): Promise<unknown>
  saveSearchSetting(v: unknown): void
  // ← ipc:getViewPrevState, ipc:saveViewPrevState
  getViewPrevState(): Promise<unknown>
  saveViewPrevState(v: unknown): void
}

/** 歌词持久化（原始 LRC / 用户编辑版）。播放中的歌词同步不走这里，走 PlaybackPort.onProgress。 */
export interface LyricsPort {
  // ← ipc:getPlayerLyric
  getForPlayer(musicId: string): Promise<unknown>
  // ← ipc:getLyricRaw, ipc:clearLyricRaw, ipc:getLyricRawCount
  getRaw(musicId: string): Promise<unknown>
  /** **全清**。桌面 clear_lyric_raw 无参；唯一调用方是设置页「清空全部歌词」。 */
  clearRaw(): Promise<void>
  rawCount(): Promise<number>
  // ← ipc:getLyricEdited, ipc:saveLyricEdited, ipc:removeLyricEdited, ipc:clearLyricEdited, ipc:getLyricEditedCount
  getEdited(musicId: string): Promise<unknown>
  /** 写用户编辑版。收完整 LyricInfo —— 只传 lrc 会丢翻译/罗马音/逐字。 */
  saveEdited(musicId: string, lyric: LyricInfo): Promise<void>
  removeEdited(musicId: string): Promise<void>
  clearEdited(): Promise<void>
  editedCount(): Promise<number>
  // ← ipc:saveLyric
  /**
   * 写原始歌词。收完整 LyricInfo。
   * 桌面 `saveLyric` 是个复合动作：写 raw，且当 `info.lyric != rawlrcInfo.lyric` 时再写一份
   * edited。v2 把「是否改过」的判断留给调用方 —— 渲染层已有两份数据，比较是纯数据操作，
   * 宿主侧保持「两次简单写、无隐藏状态」比在契约里藏一个条件分支更好测。
   */
  save(musicId: string, lyric: LyricInfo): Promise<void>
}

/** 歌曲下载队列。首发是否带下载待定（计划 D5），契约先占位。 */
export interface DownloadPort {
  // ← ipc:downloadTasksGet, ipc:downloadTasksCreate, ipc:downloadTasksUpdate, ipc:downloadTasksRemove, ipc:downloadListClear
  list(): Promise<DownloadTask[]>
  /** 追加任务。`addMusicLocationType` 决定插到当前列表的顶部还是末尾，缺了会静默走默认分支。 */
  create(tasks: DownloadTask[], addMusicLocationType: AddMusicLocationType): Promise<void>
  /**
   * 整表替换。宿主只持久化，不做合并 —— 合并语义属于调用方的队列状态机。
   * 实现必须在一个事务里（安卓用 Room `@Transaction`），否则「先删再插」中途崩溃会丢整个队列。
   */
  replace(list: DownloadTask[]): Promise<DownloadTask[]>
  remove(taskIds: string[]): Promise<void>
  clear(): Promise<void>
}

/** 局域网同步（与桌面版互通）。 */
export interface SyncPort {
  // ← ipc:onSyncAction, ipc:sendSyncAction
  onAction(cb: (action: unknown) => void): Unsubscribe
  /**
   * 发一条同步指令。**是请求-响应，不是通知**：桌面用 mainHandle 注册 `sync_action`，
   * 且 `get_server_status` / `get_client_status` / `generate_code` 三个动作的返回值就是查询结果。
   * v2.1 把它从 void 改成 Promise —— 声明 void 会让这三个查询永远拿不到数据。
   */
  sendAction(action: unknown): Promise<unknown>
  // ← ipc:getSyncServerDevices, ipc:removeSyncServerDevice
  devices(): Promise<unknown[]>
  removeDevice(clientId: string): Promise<void>
}

/** 系统能力：剪贴板、选择器、目录、缓存。全部走 Android 的 SAF / MediaStore。 */
export interface ShellPort {
  // ← ipc:readClipboardText, ipc:writeClipboardText
  readClipboard(): Promise<string>
  writeClipboard(text: string): Promise<void>
  // ← ipc:getSystemFonts
  getSystemFonts(): Promise<string[]>
  // ← ipc:showSelectDialog
  pickFile(opts: { title?: string; extensions?: string[] }): Promise<string | null>
  /**
   * ← ipc:openSaveDir
   * 弹系统保存对话框，返回用户选定的路径，取消返回 null。
   * 桌面通道名是 `show_save_dialog`，返回 `{ canceled, filePath }` —— 这里的形状是
   * 收敛后的结果，映射时要把 canceled 翻成 null。安卓用 SAF 的 ACTION_CREATE_DOCUMENT。
   */
  saveFile(opts: SaveFileOptions): Promise<string | null>
  /** ← ipc:openDirInExplorer  在文件管理器里定位（安卓用 ACTION_VIEW 打开所在目录）。 */
  openDir(path: string): Promise<void>
  /**
   * [android-only] 打开外部链接（申请页、更新日志、源主页）。
   * 桌面版走 common/utils/electron.ts 的 shell.openExternal，不是 IPC，所以 ipc.ts 里没有对应导出。
   * 这个缺口是 A-015 审计跑出来的 —— 4 个渲染层文件用它，原契约里漏了。
   */
  openUrl(url: string): Promise<void>
  // ← ipc:getCacheSize, ipc:clearCache
  cacheSize(): Promise<number>
  clearCache(): Promise<void>
}

/** 应用生命周期、深链、系统主题、应用更新（安卓走应用商店/侧载，不走 in-app 更新）。 */
export interface AppPort {
  // ← ipc:sendInited
  reportInited(): void
  // ← ipc:getEnvParams, ipc:clearEnvParamsDeeplink, ipc:onDeeplink
  getEnvParams(): Promise<Record<string, unknown>>
  /**
   * 清掉深链参数。**是通知**：桌面 `clear_env_params_deeplink` 用 mainOn 注册
   * （渲染层一直 `ipcRenderer.send`），没有回执可等 —— v2.1 从 Promise 改成 void。
   */
  clearDeeplinkParams(): void
  onDeeplink(cb: (url: string) => void): Unsubscribe
  // ← ipc:onThemeChange
  onSystemThemeChange(cb: (useDark: boolean) => void): Unsubscribe
}

/** 宿主必须具备的全部能力。Electron 与 Kotlin 各实现一份注入到 renderer。 */
export interface PlatformAdapter {
  readonly platform: 'electron' | 'android'
  readonly playback: PlaybackPort
  readonly dsp: DspPort
  readonly source: SourcePort
  readonly settings: SettingsPort
  readonly lyrics: LyricsPort
  readonly download: DownloadPort
  readonly sync: SyncPort
  readonly shell: ShellPort
  readonly app: AppPort
}
