// 平台桥 · Electron 主进程侧的路由表（AT-015）
//
// 这张表回答一件事：`settings.get` 这种端口方法，落到主进程的哪个既有通道上。
//
// 三条原则：
//   1. **不重写业务逻辑**。这里只做「方法名 → 通道名 + 参数整形」，落点全是已有的
//      mainHandle / mainOn 处理函数（mainIpc 的登记簿取出同一个函数对象）。
//      重写一遍是最容易的错，也是最贵的错：两份实现半年后没人分得清哪份是真的。
//   2. **语义对不上就不接**。接上去不报错但会做错事的（例如名字叫「打开目录」实为「保存文件」），
//      宁可标 contract-mismatch 等人拍板，也不猜。v2 把这类全都修完了，现在这个理由已清零；
//      留着这条是因为下一批仍可能冒出「同名不同事」，届时要写清差在哪，而不是含糊标一句「待定」。
//   3. **每个端口方法必须落在三个桶之一**（invoke / send / 排除），漏一个探针就红。
//      排除要写理由，不是「懒得做」的垃圾桶 —— 见 DESKTOP_EXCLUDED。
//
// 参数整形为什么需要：契约是位置参数（`saveUrl(id, quality, url)`），
// 老 IPC 是单载荷（`{id, url}`）。`pack` / `unpack` 就是这两者的翻译层，
// 也是「同一份语义、两种调用形状」唯一允许分叉的地方。

import { CMMON_EVENT_NAME as CMMON, WIN_MAIN_RENDERER_EVENT_NAME as WIN } from '../../common/ipcNames'
import { DATA_KEYS, DEFAULT_SETTING } from '../../common/constants'
import { EVENT } from '../../common/platform/bridge'

export interface InvokeRoute {
  channel: string
  /** 位置参数 → 老 IPC 的单载荷。缺省取 args[0]。 */
  pack?: (args: unknown[]) => unknown
  /** 老 IPC 返回值 → 契约声明值。缺省原样透传。 */
  unpack?: (value: unknown) => unknown
}

export interface SendRoute {
  channel: string
  pack?: (args: unknown[]) => unknown
}

export interface EventRoute {
  /**
   * 对应的契约方法（`端口.onXxx`）。
   * 写在这里不是为了运行，而是为了让「契约里每个 on* 都有人推」这件事可被机器检查 ——
   * 光有通道名，探针没法知道少接的是哪一个订阅。
   */
  method: string
  /** 端口事件名（`evt:` 前缀，见 common/platform/bridge.ts 的 EVENT）。 */
  event: string
  /** 老通道载荷 → 事件参数数组。缺省 `[payload]`。 */
  toArgs?: (payload: unknown) => unknown[]
}

/**
 * 排除理由只有三种，没有第四种：
 * - `desktop-local`：桌面上这件事在渲染进程里做完，不该过 IPC（播放、Web Audio DSP、外链）
 * - `no-handler`：契约有、桌面也没有处理函数（历史死代码），接上去就是死链
 * - `contract-mismatch`：语义/形状对不上，接了会静默错。需要契约 v2 或宿主侧新实现
 */
export type ExclusionReason = 'desktop-local' | 'no-handler' | 'contract-mismatch'

export interface Exclusion {
  reason: ExclusionReason
  note: string
}

const first = (args: unknown[]): unknown => args[0]

// 位置参数 → 老载荷的常用整形
const pair = (a: [string, string]): (args: unknown[]) => unknown => (args) => ({ [a[0]]: args[0], [a[1]]: args[1] })
const urlKey = (args: unknown[]): string => `${String(args[0])}_${String(args[1])}`

/**
 * 预设的两种形状：桌面是平铺（`EQPreset` 有 hz31…hz16000，`ConvolutionPreset` 有
 * source/mainGain/sendGain），契约是 `{ id, name, data }` —— 两类预设的字段完全不同，
 * 只有 data 能同时装下。
 *
 * 读出时把原对象整体塞进 data（渲染层照样拿得到它需要的每个字段），写回时再取出来。
 * 少了这层，M3 按契约读 `preset.data` 永远是 undefined，而列表看起来「有内容」——
 * 又是一次不报错的错，和 v2 修 `getThemes` 丢 imageBaseUrl 是同一类。
 */
const toPreset = (v: unknown): unknown => {
  const p = v as { id?: unknown, name?: unknown } | null
  return { id: p?.id ?? '', name: p?.name ?? '', data: v }
}
/** 写回时取 data；拿不到 data 就原样发（老调用方传的是平铺对象，不能因此写丢）。 */
const fromPreset = (v: unknown): unknown => (v as { data?: unknown } | null)?.data ?? v

/** `get_data` / `save_data` 是一对通用 KV 通道，键写在 DATA_KEYS 里。 */
const dataGet = (key: string): InvokeRoute => ({ channel: WIN.get_data, pack: () => key })
const dataSave = (key: string): SendRoute => ({
  channel: WIN.save_data,
  pack: (args) => ({ path: key, data: args[0] }),
})
/**
 * 带默认值的 getter。
 * 与 `renderer/utils/ipc.ts` 里的写法**逐字对应**（`(await invoke) ?? { ...DEFAULT_SETTING.x }`），
 * 默认值合并放在这里而不是适配器，是为了保证「切换前后取到的值完全相同」——
 * 少一个默认值，首屏就会读到 null，表现为「设置页空白」这种难查的现象。
 */
const dataGetOr = (key: string, fallback: Record<string, unknown>): InvokeRoute => ({
  channel: WIN.get_data,
  pack: () => key,
  unpack: (v) => v ?? { ...fallback },
})

// ─────────────────────────────────────────────────────────────────────────────
// invoke：请求-响应
// ─────────────────────────────────────────────────────────────────────────────
export const INVOKE_ROUTES: Record<string, InvokeRoute> = {
  // ── 播放：桌面只有这三件事真过 IPC（其余在渲染层 <audio> 里） ──────────────
  'playback.dispatchOpenApi': { channel: WIN.open_api_action },

  // ── DSP 预设（参数本身在渲染层 Web Audio 里，只有预设要落盘） ──────────────
  // 桌面返回的是平铺对象，契约要 { id, name, data } —— 形状翻译在这里做，两边都不必为对方改类型。
  'dsp.getEqPresets': {
    channel: WIN.get_sound_effect_eq_preset,
    unpack: (v) => (Array.isArray(v) ? v : []).map(toPreset),
  },
  'dsp.getConvolutionPresets': {
    channel: WIN.get_sound_effect_convolution_preset,
    unpack: (v) => (Array.isArray(v) ? v : []).map(toPreset),
  },

  // ── 音源运行时 ────────────────────────────────────────────────────────────
  'source.install': { channel: WIN.import_user_api },
  'source.update': { channel: WIN.update_user_api, pack: pair(['id', 'script']) },
  // UserApiSetApiParams 就是 string（见 common/types/user_api.d.ts），所以直接透传 id
  'source.setActive': { channel: WIN.set_user_api },
  'source.remove': { channel: WIN.remove_user_api },
  'source.list': { channel: WIN.get_user_api_list },
  'source.cancel': { channel: WIN.request_user_api_cancel },
  // 契约 (sourceId, action, info, requestKey) → 老 IPC { requestKey, data: { source, action, info } }
  // 老 IPC 是「一次请求一个 key」，key 由调用方生成（要拿它去 cancel），所以必须原样带过来。
  'source.invoke': {
    channel: WIN.request_user_api,
    pack: (args) => ({
      requestKey: args[3],
      data: { source: args[0], action: args[1], info: args[2] },
    }),
  },
  'source.setAllowUpdateAlert': { channel: WIN.user_api_set_allow_update_alert, pack: pair(['id', 'enable']) },
  'source.getCachedUrl': { channel: WIN.get_music_url, pack: urlKey },
  'source.saveUrl': {
    channel: WIN.save_music_url,
    pack: (args) => ({ id: urlKey(args), url: args[2] }),
  },
  // v2：clearUrl() 的语义就是全清，与桌面 clear_music_url 一致（v1 的按条清写法会静默清空缓存）
  'source.clearUrl': { channel: WIN.clear_music_url },
  'source.urlCacheCount': { channel: WIN.get_music_url_count },
  'source.clearOther': { channel: WIN.clear_other_source },
  'source.otherCount': { channel: WIN.get_other_source_count },

  // ── 设置 ──────────────────────────────────────────────────────────────────
  'settings.get': { channel: CMMON.get_app_setting },
  'settings.update': { channel: CMMON.set_app_setting },
  // 桌面返回 {themes, userThemes, dataPath}，v2 要 {themes, userThemes, imageBaseUrl}：
  // 三个字段一一对应，只改名不改值 —— dataPath 就是主题背景图的路径 base。
  'settings.getThemes': {
    channel: WIN.get_themes,
    unpack: (v) => {
      const b = v as { themes?: unknown, userThemes?: unknown, dataPath?: string } | null
      return {
        themes: b?.themes ?? [],
        userThemes: b?.userThemes ?? [],
        imageBaseUrl: b?.dataPath ?? '',
      }
    },
  },
  'settings.saveTheme': { channel: WIN.save_theme },
  'settings.removeTheme': { channel: WIN.remove_theme },

  'settings.getLastStartInfo': dataGet(DATA_KEYS.lastStartInfo),
  'settings.getPlayInfo': dataGet(DATA_KEYS.playInfo),
  'settings.getSearchHistoryList': dataGet(DATA_KEYS.searchHistoryList),
  'settings.getListPositionInfo': dataGet(DATA_KEYS.listScrollPosition),
  'settings.getListPrevSelectId': dataGet(DATA_KEYS.listPrevSelectId),
  'settings.getListUpdateInfo': dataGet(DATA_KEYS.listUpdateInfo),
  'settings.getLeaderboardSetting': dataGetOr(DATA_KEYS.leaderboardSetting, DEFAULT_SETTING.leaderboard),
  'settings.getSongListSetting': dataGetOr(DATA_KEYS.songListSetting, DEFAULT_SETTING.songList),
  'settings.getSearchSetting': dataGetOr(DATA_KEYS.searchSetting, DEFAULT_SETTING.search),
  'settings.getViewPrevState': dataGetOr(DATA_KEYS.viewPrevState, DEFAULT_SETTING.viewPrevState),

  // ── 歌词 ──────────────────────────────────────────────────────────────────
  'lyrics.getForPlayer': { channel: WIN.get_palyer_lyric },
  'lyrics.getRaw': { channel: WIN.get_lyric_raw },
  'lyrics.rawCount': { channel: WIN.get_lyric_raw_count },
  // v2：clearRaw() 全清，桌面 clear_lyric_raw 也是全清（无参数）
  'lyrics.clearRaw': { channel: WIN.clear_lyric_raw },
  'lyrics.getEdited': { channel: WIN.get_lyric_edited },
  'lyrics.removeEdited': { channel: WIN.remove_lyric_edited },
  'lyrics.clearEdited': { channel: WIN.clear_lyric_edited },
  'lyrics.editedCount': { channel: WIN.get_lyric_edited_count },
  // v2：save / saveEdited 都收完整 LyricInfo，老通道收 { id, lyrics } —— 一一对应
  'lyrics.save': {
    channel: WIN.save_lyric_raw,
    pack: (args) => ({ id: args[0], lyrics: args[1] }),
  },
  'lyrics.saveEdited': {
    channel: WIN.save_lyric_edited,
    pack: (args) => ({ id: args[0], lyrics: args[1] }),
  },

  // ── 下载 ──────────────────────────────────────────────────────────────────
  'download.list': { channel: WIN.download_list_get },
  // v2 的第二参就是桌面要的 addMusicLocationType（插列表内还是末尾）
  'download.create': {
    channel: WIN.download_list_add,
    pack: (args) => ({ list: args[0], addMusicLocationType: args[1] }),
  },
  // 整表替换。桌面 handler 只 await 不返回（渲染层自己也忽略返回值），故原样透传 undefined。
  'download.replace': { channel: WIN.download_list_update },
  'download.remove': { channel: WIN.download_list_remove },
  'download.clear': { channel: WIN.download_list_clear },

  // ── 同步 ──────────────────────────────────────────────────────────────────
  'sync.sendAction': { channel: WIN.sync_action },
  'sync.devices': { channel: WIN.sync_get_server_devices },
  'sync.removeDevice': { channel: WIN.sync_remove_server_device },

  // ── 系统能力 ──────────────────────────────────────────────────────────────
  'shell.readClipboard': { channel: CMMON.read_clipboard_text },
  'shell.writeClipboard': { channel: CMMON.write_clipboard_text },
  'shell.getSystemFonts': { channel: CMMON.get_system_fonts },
  'shell.pickFile': {
    channel: WIN.show_select_dialog,
    // 契约要 {title, extensions}，Electron 要 OpenDialogOptions；顺带把返回值收敛成「路径或 null」
    pack: (args) => {
      const opts = args[0] as { title?: string, extensions?: string[] } | undefined
      const filters = Array.isArray(opts?.extensions) && opts.extensions.length > 0
        ? [{ name: '文件', extensions: opts.extensions }]
        : undefined
      return { title: opts?.title, properties: ['openFile'], filters }
    },
    unpack: (v) => {
      const r = v as { canceled?: boolean, filePaths?: string[] } | null
      if (r == null || r.canceled === true) return null
      return r.filePaths?.[0] ?? null
    },
  },
  'shell.saveFile': {
    channel: WIN.show_save_dialog,
    // 契约 {title, defaultName, extensions} → Electron SaveDialogOptions。
    // `defaultName` 落成 `defaultPath`：Electron 允许只给文件名（相对当前目录），
    // 这里不拼绝对路径 —— 下载目录是宿主自己的设置，适配器猜了就会在用户没改过的
    // 情况下把文件写到别处。
    pack: (args) => {
      const opts = args[0] as { title?: string, defaultName?: string, extensions?: string[] } | undefined
      const filters = Array.isArray(opts?.extensions) && opts.extensions.length > 0
        ? [{ name: '文件', extensions: opts.extensions }]
        : undefined
      return { title: opts?.title, defaultPath: opts?.defaultName, filters }
    },
    // {canceled, filePath} → string | null。取消与空路径都收敛成 null：
    // 调用方只要判 `=== null` 就知道「没选」，不必区分两种没选。
    unpack: (v) => {
      const r = v as { canceled?: boolean, filePath?: string } | null
      if (r == null || r.canceled === true) return null
      return r.filePath != null && r.filePath.length > 0 ? r.filePath : null
    },
  },
  // 桌面走 common/utils/electron.ts 的 shell.openExternal（不是 IPC），
  // 但 Electron 桥要能服务同一个端口方法，所以新开一条通道，把渲染层的调用搬进主进程。
  // 这个改变是**纯增量**：没有任何既有调用方，桌面行为不变。
  'shell.openUrl': { channel: WIN.open_external },
  'shell.cacheSize': { channel: WIN.get_cache_size },
  'shell.clearCache': { channel: WIN.clear_cache },

  // ── 应用 ──────────────────────────────────────────────────────────────────
  'app.getEnvParams': { channel: CMMON.get_env_params },
}

// ─────────────────────────────────────────────────────────────────────────────
// send：单向通知（调用方不等回执）
// ─────────────────────────────────────────────────────────────────────────────
export const SEND_ROUTES: Record<string, SendRoute> = {
  'playback.reportStatus': { channel: WIN.player_status },

  'dsp.saveEqPresets': {
    channel: WIN.save_sound_effect_eq_preset,
    pack: (args) => (Array.isArray(args[0]) ? args[0].map(fromPreset) : args[0]),
  },
  'dsp.saveConvolutionPresets': {
    channel: WIN.save_sound_effect_convolution_preset,
    pack: (args) => (Array.isArray(args[0]) ? args[0].map(fromPreset) : args[0]),
  },

  'settings.saveLastStartInfo': dataSave(DATA_KEYS.lastStartInfo),
  'settings.savePlayInfo': dataSave(DATA_KEYS.playInfo),
  'settings.saveSearchHistoryList': dataSave(DATA_KEYS.searchHistoryList),
  'settings.saveListPositionInfo': dataSave(DATA_KEYS.listScrollPosition),
  'settings.saveListPrevSelectId': dataSave(DATA_KEYS.listPrevSelectId),
  'settings.saveListUpdateInfo': dataSave(DATA_KEYS.listUpdateInfo),
  'settings.saveLeaderboardSetting': dataSave(DATA_KEYS.leaderboardSetting),
  'settings.saveSongListSetting': dataSave(DATA_KEYS.songListSetting),
  'settings.saveSearchSetting': dataSave(DATA_KEYS.searchSetting),
  'settings.saveViewPrevState': dataSave(DATA_KEYS.viewPrevState),

  'shell.openDir': { channel: WIN.open_dir_in_explorer },

  'app.reportInited': { channel: WIN.inited },
  'app.clearDeeplinkParams': { channel: CMMON.clear_env_params_deeplink },
}

// ─────────────────────────────────────────────────────────────────────────────
// event：宿主 → 渲染层的推送（老通道 → evt:* 信封）
// ─────────────────────────────────────────────────────────────────────────────
export const EVENT_ROUTES: Record<string, EventRoute> = {
  // 通知栏/蓝牙/线控按钮：老载荷是 {action, data}，契约是两个位置参数
  [WIN.player_action_on_button_click]: {
    method: 'playback.onAction',
    event: EVENT.action,
    toArgs: (p) => {
      const v = p as { action?: unknown, data?: unknown } | null
      return [v?.action, v?.data]
    },
  },
  [WIN.user_api_status]: { method: 'source.onStatus', event: EVENT.sourceStatus },
  [WIN.user_api_show_update_alert]: { method: 'source.onUpdateAlert', event: EVENT.sourceUpdateAlert },
  [WIN.on_config_change]: { method: 'settings.onChanged', event: EVENT.settingChanged },
  [CMMON.deeplink]: { method: 'app.onDeeplink', event: EVENT.deeplink },
  // 老载荷是 {shouldUseDarkColors, theme}，契约只要一个 boolean
  [CMMON.theme_change]: {
    method: 'app.onSystemThemeChange',
    event: EVENT.systemTheme,
    toArgs: (p) => [(p as { shouldUseDarkColors?: unknown } | null)?.shouldUseDarkColors === true],
  },
  [WIN.sync_action]: { method: 'sync.onAction', event: EVENT.syncAction },
}

// ─────────────────────────────────────────────────────────────────────────────
// 排除：明确不接的方法，每条都要能说出为什么
// ─────────────────────────────────────────────────────────────────────────────
export const DESKTOP_EXCLUDED: Record<string, Exclusion> = {
  // 桌面在渲染进程的 <audio> 里播，播放控制与状态流本来就不该过 IPC。
  // 硬把 PlaybackPort 接到主进程，等于让桌面的播放多绕一次进程间通信 —— 更慢、更脆、没收益。
  'playback.load': { reason: 'desktop-local', note: '桌面由渲染层 <audio> 播放，无宿主侧播放内核' },
  'playback.play': { reason: 'desktop-local', note: '<audio>.play() 就在渲染层，过 IPC 只会多一次往返' },
  'playback.pause': { reason: 'desktop-local', note: '<audio>.pause() 在渲染层，且暂停要立刻生效' },
  'playback.seek': { reason: 'desktop-local', note: '改 currentTime 是渲染层的事，绕主进程会听到可感的延迟' },
  'playback.setVolume': { reason: 'desktop-local', note: 'volume 是 <audio> 的属性，主进程改不了' },
  'playback.setMute': { reason: 'desktop-local', note: 'muted 是 <audio> 的属性，主进程改不了' },
  'playback.onProgress': { reason: 'desktop-local', note: '渲染层自己就有 timeupdate，不需要宿主推' },
  'playback.onLevel': { reason: 'desktop-local', note: '电平来自渲染层 Web Audio 的 AnalyserNode' },
  'playback.onError': { reason: 'desktop-local', note: '<audio> 的 error 事件就在渲染层' },
  // 渲染层确实在 send 这个通道，但主进程从来没注册处理函数（历史死代码，见 ipc.ts:509）
  'playback.setControlButtons': {
    reason: 'no-handler',
    note: 'winMain_player_action_set_buttons 无主进程 handler，且渲染层无人调用 setPlayerAction；接上去就是死链',
  },

  // 桌面 DSP 完全在渲染层 Web Audio 里算（P36 的音效链），主进程不持有参数
  'dsp.applyScene': { reason: 'desktop-local', note: '音效链在渲染层 Web Audio，主进程无参数' },
  'dsp.applyRecipe': { reason: 'desktop-local', note: '配方要落成 Web Audio 节点参数，只有渲染层能做' },
  'dsp.setManual': { reason: 'desktop-local', note: '手动参数直接改渲染层的 AudioParam，没有宿主侧状态' },
  'dsp.getLatency': { reason: 'desktop-local', note: '延迟由渲染层 AudioContext 实测，主进程测不了' },

  // v2 之后这里已经没有 contract-mismatch 了（最后一条 shell.saveFile 在 ShellPort 落地时接上）。
  // 之前挂在这儿的 source.invoke / clearUrl / saveOther / settings.getThemes / lyrics.clearRaw /
  // lyrics.save / lyrics.saveEdited / download.create / download.update / shell.saveFile
  // 都是「契约写错导致接不上」，契约修好后已全部改成真路由 —— 契约的错不该用排除项遮住。
}

export interface RouteTable {
  invoke: Record<string, InvokeRoute>
  send: Record<string, SendRoute>
  event: Record<string, EventRoute>
  excluded: Record<string, Exclusion>
}

export const ROUTES: RouteTable = {
  invoke: INVOKE_ROUTES,
  send: SEND_ROUTES,
  event: EVENT_ROUTES,
  excluded: DESKTOP_EXCLUDED,
}

export { first as packFirst }
