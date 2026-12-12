// 平台适配器 · 渲染层唯一的宿主接缝（M1 / AT-011）
//
// 分工：
//   ports.ts       说「需要什么能力」（契约 v2，9 端口 / 96 方法）
//   bridge.ts      说「调用怎么送到宿主」（Electron / Capacitor 各实现一份）
//   本文件          说「把能力映射到调用，并保证没实现的东西会显式报错」
//
// 三条设计决定，都是被 M0 的教训逼出来的：
//
// 1) **没实现的方法必须抛，不能返回 undefined。**
//    `undefined.then is not a function` 会在调用点炸，栈里看不到是哪个端口漏了；
//    更糟的是同步方法（reportStatus）返回 undefined 看起来「成功了」，通知栏静默不更新，
//    这种假绿在真机上要花半天才能定位。所以未实现统一抛 NotImplementedError(method)。
//
// 2) **事件惰性订阅 + 引用计数。**
//    Android 上每个宿主监听都会让 WebView 醒着。渲染层在页面切换时反复 on/off，
//    如果每次都直接 listen，原生侧会累积出重复推送（同一进度回调两次 → 歌词抖动）。
//    这里保证：0 个订阅者时一个 listen 都不发；第 1 个订阅者挂载；最后一个退订即解绑。
//
// 3) **端口方法集从生成的清单来，不从手写列表来。**
//    portMethods.ts 是 gen-manifest.mjs 从契约生成的。契约新增方法而适配器没跟上时，
//    a011 探针直接判红；适配器写了契约里没有的方法时，构造即抛（多了也算错）。

import { EVENT, callName, type HostBridge } from './bridge'
import { DisposedError, NotImplementedError, toPlatformError } from './errors'
import { PORT_METHODS, PORT_TOTAL, type PortKey } from './portMethods'
import type {
  AddMusicLocationType,
  AppPort,
  DownloadPort,
  DownloadTask,
  DspParams,
  DspPort,
  LevelInfo,
  LyricInfo,
  LyricsPort,
  PlatformAdapter,
  PlaybackPort,
  Preset,
  ProgressInfo,
  Quality,
  SaveFileOptions,
  SettingsPort,
  ShellPort,
  SourceMeta,
  SourcePort,
  SyncPort,
  Theme,
  Track,
  Unsubscribe,
  UserApiStatus,
} from './ports'

/** 事件载荷统一是参数数组，这里只做一次解包。 */
type Args = unknown[]
type Handler = (...args: never[]) => unknown

/**
 * 单向通知（不等回执）。判据：调用方**不需要**知道结果，且失败重试没有意义 ——
 * 状态回灌、按钮集合声明、10 个 KV 落盘都属于这类。其余一律走 invoke，宁可多一次往返，
 * 也不要让「没生效」变成无声的。
 *
 * 那 10 个 `saveXxx` 不是「图省事」：它们在桌面侧本来就是 `rendererSend`（只写 store、不返回），
 * 契约里返回类型也写着 void。改成 invoke 会凭空多出一个没人 await 的 Promise，
 * 而写盘失败本来就没有上层能处理。
 *
 * 这份清单是给探针比对用的：声明为通知的，实际必须走 bridge.send；
 * 不在这份清单里的，实际必须走 bridge.invoke。两边对不上就判红。
 */
export const FIRE_AND_FORGET_METHODS = [
  'playback.reportStatus',
  'playback.setControlButtons',
  'settings.saveLastStartInfo',
  'settings.savePlayInfo',
  'settings.saveSearchHistoryList',
  'settings.saveListPositionInfo',
  'settings.saveListPrevSelectId',
  'settings.saveListUpdateInfo',
  'settings.saveLeaderboardSetting',
  'settings.saveSongListSetting',
  'settings.saveSearchSetting',
  'settings.saveViewPrevState',
  // 音效预设的两份落盘同理：桌面 `save_sound_effect_*_preset` 是 mainOn（渲染层一直是
  // rendererSend），宿主写完 store 就结束，没有第二个结果可回。
  'dsp.saveEqPresets',
  'dsp.saveConvolutionPresets',
  // AppPort 的两个通知：桌面 `inited` 与 `clear_env_params_deeplink` 都是 mainOn。
  // 后者在 v2.1 之前声明成 Promise，只能靠「invoke 打到 send 通道」的宽容规则兜着 ——
  // 那是宿主宽容，不是契约正确；签名改对之后这里就是普通的通知。
  'app.reportInited',
  'app.clearDeeplinkParams',
  // 唯一一个「返回 Promise 却仍然走 send」的例外：契约为了签名统一写成 Promise<void>，
  // 但宿主侧 `open_dir_in_explorer` 是 mainOn（桌面渲染层一直用 ipcRenderer.send 发它，
  // 改成 handle 会让「在文件夹中显示」静默失效）。打包成 async 只为满足类型，
  // 实际下发是同步的 —— 没人能对「文件管理器没弹出来」做任何处理。
  'shell.openDir',
] as const

/** 事件订阅槽：一个原事件 → N 个渲染层回调，底层只 listen 一次。 */
class EventSlot {
  private readonly handlers = new Map<Handler, (payload: unknown) => void>()
  private detach: (() => void) | null = null

  // 不用构造函数参数属性（`constructor(private readonly x)`）：
  // Node 的 --experimental-strip-types 只做类型擦除，不支持参数属性，
  // 而 a011 探针正是靠它在 Node 里直接跑这份源码。手写赋值三行，换来「源码即被测物」。
  private readonly bridge: HostBridge
  private readonly event: string
  private readonly onListenerError: (err: unknown, event: string) => void

  constructor(bridge: HostBridge, event: string, onListenerError: (err: unknown, event: string) => void) {
    this.bridge = bridge
    this.event = event
    this.onListenerError = onListenerError
  }

  get size(): number {
    return this.handlers.size
  }

  get attached(): boolean {
    return this.detach != null
  }

  add(cb: Handler): Unsubscribe {
    if (this.handlers.has(cb)) return () => { this.remove(cb) }

    this.handlers.set(cb, (payload: unknown) => {
      // 宿主不守约定（发对象不发数组）时不要炸：当成单参包一层。
      const args = Array.isArray(payload) ? payload : [payload]
      try {
        cb(...(args as never[]))
      } catch (err) {
        // 一个订阅者抛错不能拖垮其它订阅者 —— 歌词渲染挂了不该让进度上报也停。
        this.onListenerError(err, this.event)
      }
    })

    if (this.detach == null) {
      this.detach = this.bridge.listen(this.event, (payload) => {
        // 快照遍历：回调里退订自己（很常见）不能打断本轮派发
        for (const handler of [...this.handlers.values()]) handler(payload)
      })
    }

    return () => { this.remove(cb) }
  }

  private remove(cb: Handler): void {
    if (!this.handlers.delete(cb)) return
    if (this.handlers.size > 0) return
    this.detach?.()
    this.detach = null
  }

  dispose(): void {
    this.handlers.clear()
    this.detach?.()
    this.detach = null
  }
}

export interface AdapterOptions {
  /** 注入用。安卓壳传 'android'，桌面传 'electron'。 */
  platform?: 'android' | 'electron'
  /** 订阅者回调抛错时去哪。默认 console.error —— 不静默吞掉，否则线上查不到。 */
  onListenerError?: (err: unknown, event: string) => void
}

export interface SonarPlatformAdapter extends PlatformAdapter {
  /** 已实现方法数 / 契约总数，用来在设置页显示「能力进度」而不是靠猜。 */
  readonly implemented: { done: number, total: number }
  /** 解绑所有事件、拒绝后续调用。页面卸载时调用。 */
  dispose: () => void
}

interface Context {
  bridge: HostBridge
  disposed: () => boolean
  onListenerError: (err: unknown, event: string) => void
  implemented: Set<string>
}

const assertBridge = (bridge: HostBridge): void => {
  for (const fn of ['invoke', 'send', 'listen'] as const) {
    if (typeof bridge?.[fn] !== 'function') {
      throw new TypeError(`HostBridge 缺少 ${fn}()，无法构造适配器`)
    }
  }
}

/**
 * 按契约清单装配一个端口：实现有的用它，没有的补成 NotImplementedError。
 * 「多了」也当场抛 —— 说明实现跑在契约前面，或方法名拼错了，两种都必须立刻停。
 *
 * 为什么单独导出、而不是写成 createPlatformAdapter 内部的闭包：
 * 占位分支只在「少了实现」时才走到，而 96 个方法现在**全都有实现** —— 也就是说这条兜底
 * 在正常构造路径上一次都不会执行。用 grep 源码证明它还在，只能证明那行字没被删，
 * 证明不了它还会不会按方法名抛、会不会把异步方法变成 rejection。所以 a011 拿**空实现表**
 * 把 9 个端口各装一遍，逐个方法真调一次，兜底才算被测过（见探针第 6 节）。
 */
export function buildPortSurface<T extends object>(
  key: PortKey,
  impl: object,
  onImplemented?: (full: string) => void,
): T {
  const contract = PORT_METHODS[key] as readonly string[]
  const extra = Object.keys(impl).filter(m => !contract.includes(m))
  if (extra.length > 0) {
    throw new RangeError(`${key} 端口实现了契约外的方法：${extra.join(', ')}`)
  }
  // 形参取 object 而不是 Record<string, Handler>：端口实现可以带着自己的接口类型传进来
  // （`const impl: PlaybackPort = {...}` 这样能保留「漏方法 / 签名漂移」的编译期检查），
  // 这里再按契约清单逐个取。类型在这一层擦掉，行为由下面两条分支兜住。
  const table = impl as Record<string, unknown>
  const port: Record<string, Handler> = {}
  for (const method of contract) {
    const name = callName(key, method)
    const fn = table[method]
    if (typeof fn === 'function') {
      onImplemented?.(name)
      port[method] = fn as Handler
    } else {
      // 同步抛，就算契约声明的是 Promise 也不改成 rejection：栈直接指到调用点，
      // 「哪个端口漏了」一眼可见；改成 reject 只会把它推迟到某个微任务里变成未处理拒绝。
      port[method] = () => { throw new NotImplementedError(name) }
    }
  }
  return port as unknown as T
}

export function createPlatformAdapter(bridge: HostBridge, opts: AdapterOptions = {}): SonarPlatformAdapter {
  assertBridge(bridge)

  let disposed = false
  const onListenerError = opts.onListenerError ?? ((err, event) => {
    console.error(`[platform] ${event} 订阅者抛错`, err)
  })

  const slots: EventSlot[] = []
  const slot = (event: string): EventSlot => {
    const s = new EventSlot(bridge, event, onListenerError)
    slots.push(s)
    return s
  }

  const ctx: Context = {
    bridge,
    disposed: () => disposed,
    onListenerError,
    implemented: new Set(),
  }

  /**
   * 请求-响应。错误一律收敛成 PlatformError；超时重试不在这里做
   * （取链要重试、播放控制不该重试，重试属于各 Port 的语义）。
   */
  const call = async <R>(name: string, args: Args): Promise<R> => {
    if (disposed) throw new DisposedError(name)
    try {
      return await bridge.invoke(name, args) as R
    } catch (err) {
      throw toPlatformError(err, name)
    }
  }

  /**
   * 单向通知。**同步执行**，通道异常同步抛出 —— 声明成 async 会把异常变成
   * 一个没人 await 的 rejection，既没人处理也看不到（真正的静默失败）。
   * 契约里这些方法的返回类型就是 void，这里必须保持一致。
   */
  const notify = (name: string, args: Args): void => {
    if (disposed) throw new DisposedError(name)
    try {
      bridge.send(name, args)
    } catch (err) {
      throw toPlatformError(err, name)
    }
  }

  /**
   * 「发了就不管」的请求：调用点不 await，但失败也不能变成未处理拒绝。
   *
   * 做法是在**同一个 promise** 上挂一条终端 catch —— 它把 rejection 标成「有人管过」，
   * 不 await 的调用就不会冒成 unhandledRejection（WebView 里是整页红字，线上还定位不到
   * 是谁发的）；而返回的仍是原 promise，想 await 的调用方照样拿到 rejection，
   * 语义没有被吞成成功。
   *
   * ⚠️ 调用点不能再包一层 `async`：`async () => callUnawaited(...)` 会派生出一个新 promise，
   * 没被 await 时**新** promise 照样是未处理的 rejection，兜底等于白做。a011 专门测这条。
   *
   * 只给「失败不影响正确性」的调用用。目前唯一一处是 `source.cancel`：它的调用点
   * `canceleFn()` 在渲染层就是同步 void（`useInitUserApi.ts`），而取消失败只意味着宿主里
   * 那次请求会自己跑完 —— 记一条日志足够，不该让界面炸。
   */
  // eslint-disable-next-line @typescript-eslint/promise-function-async -- 这里"不许 async"是需求：见上
  const callUnawaited = <R>(name: string, args: Args): Promise<R> => {
    const pending = call<R>(name, args)
    void pending.catch((err: unknown) => {
      // 不是「吞掉」：await 的调用方还能拿到 rejection。这条只保证没人接的时候有人喊一声。
      console.warn(`[platform] ${name} 失败（调用点未处理，已兜住）`, err)
    })
    return pending
  }

  /**
   * 端口一律经 buildPortSurface 装配（不另写内联版）：实现走给定的，缺的补成占位，
   * 顺带把「哪些方法真有实现」记进 ctx.implemented —— 这份集合是 a011 的第二个口径。
   */
  const buildPort = <T extends object>(key: PortKey, impl: object): T =>
    buildPortSurface<T>(key, impl, full => ctx.implemented.add(full))

  // ── 已实现：PlaybackPort 13/13 ────────────────────────────────────────
  // 选它先做，是因为它一秒钟能被调上百次（进度/电平），也是唯一会走「渲染层 ← 宿主推送」
  // 双向的端口 —— 事件订阅的坑只在这里能暴露。
  //
  // 它原来不走 buildPort，而是在对象字面量之后补一段「多了/少了都抛」的自检，再按契约清单
  // 整批写进 ctx.implemented。两处都要跟着契约改，而且缺方法时是**构造期抛**（整个适配器装不起来），
  // 而不是像其余 8 个端口那样「缺哪个就哪个调用点抛带全名的错」。统一走 buildPort 之后：
  // 装配路径只有一条，implemented 由「真有函数」算出（不是照清单声明），契约加方法时降级成占位。
  // 对象先按契约接口写全（`const playbackImpl: PlaybackPort`），再交给 buildPort 装配 ——
  // 两道关卡各管一件事：接口注解管「漏方法 / 签名漂移」的编译期报错（其余端口靠 a011 的
  // 行为断言兜，只有这个端口值得多一道），buildPort 管「契约外键当场抛、缺的补占位」。
  const progress = slot(EVENT.progress)
  const level = slot(EVENT.level)
  const error = slot(EVENT.error)
  const action = slot(EVENT.action)

  const playbackImpl: PlaybackPort = {
    load: async(track: Track, quality: Quality) => call('playback.load', [track, quality]),
    play: async() => call('playback.play', []),
    pause: async() => call('playback.pause', []),
    seek: async(ms: number) => {
      // 只挡明显的脏值（NaN / 负数）。是否超出时长交给宿主判断 —— 宿主知道真实 duration。
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError(`seek 需要非负有限毫秒数，收到 ${String(ms)}`)
      await call('playback.seek', [ms])
    },
    setVolume: async(v: number) => {
      if (!Number.isFinite(v) || v < 0 || v > 1) throw new RangeError(`setVolume 需要 0..1，收到 ${String(v)}`)
      await call('playback.setVolume', [v])
    },
    setMute: async(mute: boolean) => call('playback.setMute', [mute]),

    onProgress: (cb: (p: ProgressInfo) => void) => progress.add((p: ProgressInfo) => { cb(p) }),
    onLevel: (cb: (p: LevelInfo) => void) => level.add((p: LevelInfo) => { cb(p) }),
    onError: (cb: (e: { code: string, message: string }) => void) => error.add((e: { code: string, message: string }) => { cb(e) }),

    reportStatus: (patch: Partial<ProgressInfo>) => { notify('playback.reportStatus', [patch]) },
    dispatchOpenApi: async(a: string) => call('playback.dispatchOpenApi', [a]),
    onAction: (cb: (a: string, data?: unknown) => void) => action.add((a: string, data?: unknown) => { cb(a, data) }),
    setControlButtons: (flags: Record<string, boolean>) => { notify('playback.setControlButtons', [flags]) },
  }

  const playback = buildPort<PlaybackPort>('playback', playbackImpl)

  // ── 已实现：SourcePort 16/16 ─────────────────────────────────────────
  // 选它第二，因为它是「内容从哪来」：搜索、换源、取链缓存全在这，音源脚本跑不起来
  // 其余端口做得再齐也没用。三件事在这里定死，都是 v1 契约的教训：
  //   1) `invoke` 的 requestKey 由**调用方**生成（与 cancel 同一把钥匙），
  //      适配器只负责「没有就立刻拒绝」，不让宿主去造一个谁也取消不掉的请求。
  //   2) `clearUrl` / `clearOther` 是全清。签名里没有 musicId，是故意的 ——
  //      桌面宿主只有全清；写成按条清会静默清空整个缓存。
  //   3) `cancel` 是唯一「调用点不 await」的请求（`canceleFn()` 同步 void），
  //      所以它走 callUnawaited：失败留日志，但不留未处理拒绝。
  const sourceStatus = slot(EVENT.sourceStatus)
  const sourceUpdateAlert = slot(EVENT.sourceUpdateAlert)

  const source = buildPort<SourcePort>('source', {
    install: async(script: string) => call('source.install', [script]),
    update: async(id: string, script: string) => call('source.update', [id, script]),
    setActive: async(id: string) => call('source.setActive', [id]),
    remove: async(ids: string[]) => call('source.remove', [ids]),
    list: async() => call('source.list', []),

    invoke: async(sourceId: string, action: string, info: unknown, requestKey: string) => {
      if (typeof requestKey !== 'string' || requestKey.length === 0) {
        throw new RangeError(`source.invoke 需要调用方生成的 requestKey（与 cancel 成对），收到 ${String(requestKey)}`)
      }
      return await call('source.invoke', [sourceId, action, info, requestKey])
    },
    // 不加 `async`：见 callUnawaited 的注释 —— 包一层就把它派生出的新 promise 变成未处理拒绝。
    // eslint-disable-next-line @typescript-eslint/promise-function-async -- 同上，故意不是 async
    cancel: (requestKey: string) => callUnawaited('source.cancel', [requestKey]),

    onStatus: (cb: (s: UserApiStatus) => void) => sourceStatus.add((s: UserApiStatus) => { cb(s) }),
    onUpdateAlert: (cb: (m: SourceMeta) => void) => sourceUpdateAlert.add((m: SourceMeta) => { cb(m) }),
    setAllowUpdateAlert: async(id: string, allow: boolean) => call('source.setAllowUpdateAlert', [id, allow]),

    getCachedUrl: async(musicId: string, quality: Quality) => call('source.getCachedUrl', [musicId, quality]),
    saveUrl: async(musicId: string, quality: Quality, url: string) => call('source.saveUrl', [musicId, quality, url]),
    clearUrl: async() => call('source.clearUrl', []),
    urlCacheCount: async() => call('source.urlCacheCount', []),
    clearOther: async() => call('source.clearOther', []),
    otherCount: async() => call('source.otherCount', []),
  })

  // ── 已实现：SettingsPort 26/26 ───────────────────────────────────────
  // 26 个方法里有 20 个是「10 对 KV 存取」，名字除了 get/save 之外完全对称。
  // 逐条手写只会抄错一个字母，而抄错的那条在启动时表现为「设置读出来是 undefined」——
  // 首屏空白、主题丢失这类最难查的现象。所以这 10 对用表驱动生成，
  // buildPort 的「契约外方法」自检会兜住拼错的后缀。
  const settingChanged = slot(EVENT.settingChanged)

  const SETTINGS_KV_SUFFIXES = [
    'LastStartInfo',
    'PlayInfo',
    'SearchHistoryList',
    'ListPositionInfo',
    'ListPrevSelectId',
    'ListUpdateInfo',
    'LeaderboardSetting',
    'SongListSetting',
    'SearchSetting',
    'ViewPrevState',
  ] as const

  const settingsKv: Record<string, Handler> = {}
  for (const suffix of SETTINGS_KV_SUFFIXES) {
    settingsKv[`get${suffix}`] = async() => call(`settings.get${suffix}`, [])
    // 返回 void、桌面侧本来就是 send：写盘失败没有上层能处理，多一个 Promise 只是噪音。
    settingsKv[`save${suffix}`] = (value: unknown) => { notify(`settings.save${suffix}`, [value]) }
  }

  const settings = buildPort<SettingsPort>('settings', {
    get: async() => call('settings.get', []),
    update: async(patch: Record<string, unknown>) => {
      // 空 patch 是「什么都没改」，null 会让宿主把整个设置写成 null（= 恢复出厂）。
      // 一个不该传的值和一个灾难性的结果是同一行代码的距离。
      if (patch == null || typeof patch !== 'object' || Array.isArray(patch)) {
        throw new TypeError(`settings.update 需要设置对象，收到 ${patch === null ? 'null' : typeof patch}`)
      }
      await call('settings.update', [patch])
    },
    onChanged: (cb: (patch: Record<string, unknown>) => void) => settingChanged.add((patch: Record<string, unknown>) => { cb(patch) }),

    getThemes: async() => call('settings.getThemes', []),
    saveTheme: async(theme: Theme) => {
      // 无 id 的主题能写进去、但删不掉（removeTheme 按 id 找），会变成主题列表里的僵尸项。
      if (theme == null || typeof theme.id !== 'string' || theme.id.length === 0) {
        throw new TypeError(`settings.saveTheme 需要带 id 的主题，收到 ${String(theme?.id)}`)
      }
      await call('settings.saveTheme', [theme])
    },
    removeTheme: async(id: string) => {
      if (typeof id !== 'string' || id.length === 0) throw new RangeError(`settings.removeTheme 需要主题 id，收到 ${String(id)}`)
      await call('settings.removeTheme', [id])
    },

    ...settingsKv,
  })

  // ── 已实现：LyricsPort 10/10 ────────────────────────────────────────
  // 这一批看着最无害（纯读写），实际上有两个「不报错但丢数据」的坑，都在 v2 评审里定过性：
  //
  //   1) 参数形状：v1 是 `save(musicId, lrc 字符串)`，v2 收整个 `LyricInfo`。
  //      老调用点若还在传字符串，宿主会把它原样存进 DB；下次 `rawlrcInfo.lyric` 取到
  //      undefined —— 表现是「歌词窗口空白」，而保存动作返回成功。所以入口必须拦。
  //   2) `save` 不再复合。桌面 `saveLyric` 收 `LX.Player.LyricInfo` 时会拆成
  //      「写 raw + 若改过再写 edited」两次写；v2 把这个分支交给调用方（渲染层手上
  //      本来就有两份数据）。适配器只做单通道映射 —— 谁想恢复复合行为，应该改契约，
  //      而不是在这里偷偷加一次写，否则 a011 的「一个方法一个通道」对账会失效。
  const assertLyricWrite = (musicId: string, lyric: LyricInfo, method: string): void => {
    // 空 id 会写出一条只有「全清」能删掉的孤儿记录（removeEdited 按 id 找，找不到它）。
    if (typeof musicId !== 'string' || musicId.length === 0) {
      throw new RangeError(`${method} 需要 musicId，收到 ${String(musicId)}`)
    }
    if (lyric == null || typeof lyric !== 'object' || typeof lyric.lyric !== 'string') {
      throw new TypeError(
        `${method} 需要 LyricInfo（含 lyric 字符串），收到 ${lyric === null ? 'null' : typeof lyric}` +
        ' —— v2 不再接受裸 LRC 字符串，只传字符串会丢翻译/罗马音/逐字',
      )
    }
  }

  const lyrics = buildPort<LyricsPort>('lyrics', {
    getForPlayer: async(musicId: string) => call('lyrics.getForPlayer', [musicId]),
    getRaw: async(musicId: string) => call('lyrics.getRaw', [musicId]),
    clearRaw: async() => call('lyrics.clearRaw', []),
    rawCount: async() => call('lyrics.rawCount', []),
    getEdited: async(musicId: string) => call('lyrics.getEdited', [musicId]),
    saveEdited: async(musicId: string, lyric: LyricInfo) => {
      assertLyricWrite(musicId, lyric, 'lyrics.saveEdited')
      await call('lyrics.saveEdited', [musicId, lyric])
    },
    removeEdited: async(musicId: string) => call('lyrics.removeEdited', [musicId]),
    clearEdited: async() => call('lyrics.clearEdited', []),
    editedCount: async() => call('lyrics.editedCount', []),
    save: async(musicId: string, lyric: LyricInfo) => {
      assertLyricWrite(musicId, lyric, 'lyrics.save')
      await call('lyrics.save', [musicId, lyric])
    },
  })

  // ── 已实现：ShellPort 9/9 ───────────────────────────────────────────
  // 9 个方法里有 3 类要区别对待：
  //
  //   1) **`openUrl` 必须自己校验 scheme。** 桌面 `common/utils/electron.ts` 的 openUrl
  //      用 `/^https?:\/\//` 挡了一次，但它挡在「渲染层直接调 electron」这条路上，安卓没这条路。
  //      音源脚本给的「主页 / 更新日志」是第三方内容：安卓侧如果直接把 `intent://`、`market://`、
  //      `file://` 递给系统，等于把「打开任意界面」的能力交给一份可被远程更新的 JS。
  //      桌面那边是**静默 return**，这里改成抛错 —— 「点了没反应」比「明确拒绝」更难查。
  //
  //   2) **`openDir` 只能走 send。** 宿主 `open_dir_in_explorer` 是 mainOn 注册的，
  //      桌面渲染层也一直用 ipcRenderer.send 发它。改成 invoke 会让老调用点被静默丢弃
  //      （send 打到 handle-only 通道 = 无回执、无 handler）。契约为了签名统一写成
  //      Promise<void>，实现里包一层 async 只为满足类型，下发仍是同步的。
  //
  //   3) **`saveFile` 的收敛发生在路由层，不在这里。** 契约 `string | null`，
  //      桌面 `{canceled, filePath}`，翻译写在 routes 的 pack/unpack（和 pickFile 同一套写法）。
  //      适配器再收一次就是「两层各翻译一半」，谁也不知道最终形状。
  const shell = buildPort<ShellPort>('shell', {
    readClipboard: async() => call('shell.readClipboard', []),
    writeClipboard: async(text: string) => {
      // 剪贴板是「写进去就再没人检查」的地方：传个对象进去会变成字符串 "[object Object]"，
      // 用户粘贴出来才发现。入口把非字符串挡住。
      if (typeof text !== 'string') throw new TypeError(`shell.writeClipboard 需要字符串，收到 ${typeof text}`)
      await call('shell.writeClipboard', [text])
    },
    getSystemFonts: async() => call('shell.getSystemFonts', []),
    pickFile: async(opts: { title?: string, extensions?: string[] }) => call('shell.pickFile', [opts]),
    saveFile: async(opts: SaveFileOptions) => call('shell.saveFile', [opts]),
    openDir: async(path: string) => { notify('shell.openDir', [path]) },
    openUrl: async(url: string) => {
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
        throw new RangeError(`shell.openUrl 只放行 http(s)，收到 ${String(url)} —— 音源脚本给的是第三方内容`)
      }
      await call('shell.openUrl', [url])
    },
    cacheSize: async() => call('shell.cacheSize', []),
    clearCache: async() => call('shell.clearCache', []),
  })

  // ── 入参守卫（最后四个端口共用）─────────────────────────────────────────
  // 只挡「不抛错、但会把事情做错」的输入。每一条都对应一次真实的静默失败：
  // 空 id 写出的记录删不掉、NaN 进 AudioParam 让整条链静音、缺 addMusicLocationType
  // 让「插入到顶部」静默失效、未知同步指令被 switch 的 default 吞掉。
  const isPlainObject = (v: unknown): v is Record<string, unknown> =>
    v != null && typeof v === 'object' && !Array.isArray(v)

  const assertNonEmptyId = (value: unknown, method: string): void => {
    if (typeof value !== 'string' || value.length === 0) {
      throw new RangeError(`${method} 需要非空字符串，收到 ${String(value)}`)
    }
  }

  const DSP_NUMERIC_KEYS = ['vinyl', 'width', 'warmth', 'drive', 'limiter'] as const
  const assertDspPatch = (p: unknown, method: string): void => {
    if (!isPlainObject(p)) {
      throw new TypeError(`${method} 需要 DspParams 对象，收到 ${p === null ? 'null' : typeof p}`)
    }
    const bad = DSP_NUMERIC_KEYS.filter(k => k in p && !Number.isFinite(p[k] as number))
    if (bad.length > 0) {
      throw new RangeError(`${method} 的这些参数不是有限数值：${bad.join(', ')} —— NaN 进 AudioParam 是整条链静音，不是抛错`)
    }
    if ('eq' in p) {
      const eq = p.eq
      if (!Array.isArray(eq) || eq.some(v => !Number.isFinite(v))) {
        throw new RangeError(`${method} 的 eq 需要有限数值数组（逐段增益），收到 ${String(eq)}`)
      }
    }
  }

  const assertPresetList = (list: unknown, method: string): void => {
    if (!Array.isArray(list)) {
      throw new TypeError(`${method} 需要 Preset 数组，收到 ${list === null ? 'null' : typeof list}`)
    }
    const bad = list.findIndex(p => !isPlainObject(p) || typeof p.id !== 'string' || p.id.length === 0)
    if (bad >= 0) {
      throw new TypeError(`${method} 第 ${bad} 项缺 id —— 没有 id 的预设写进 store 后既选不中也删不掉`)
    }
  }

  const assertTaskList = (list: unknown, method: string): void => {
    if (!Array.isArray(list)) {
      throw new TypeError(`${method} 需要 DownloadTask 数组，收到 ${list === null ? 'null' : typeof list}`)
    }
    const bad = list.findIndex(t => !isPlainObject(t) || typeof t.id !== 'string' || t.id.length === 0)
    if (bad >= 0) {
      throw new TypeError(`${method} 第 ${bad} 项缺 id —— 队列靠 id 更新/删除，缺了就是一条谁也动不了的任务`)
    }
  }

  const assertAddLocation = (value: unknown, method: string): void => {
    // v2 专门为它加了第二个参数，就是为了不让宿主「猜」位置。
    if (value !== 'top' && value !== 'bottom') {
      throw new RangeError(
        `${method} 的 addMusicLocationType 只能是 'top' | 'bottom'，收到 ${String(value)}` +
        ' —— 缺了宿主会走默认分支，用户选的插入位置静默失效',
      )
    }
  }

  const assertIdList = (list: unknown, method: string): void => {
    if (!Array.isArray(list)) {
      throw new TypeError(`${method} 需要 id 数组，收到 ${list === null ? 'null' : typeof list}`)
    }
    const bad = list.findIndex(id => typeof id !== 'string' || id.length === 0)
    if (bad >= 0) {
      throw new TypeError(`${method} 第 ${bad} 项不是非空 id —— 空 id 会让整批删除在宿主侧变成「删了个不存在的东西」`)
    }
  }

  const assertSyncAction = (action: unknown): void => {
    // 桌面的 switch 没有「未知动作」分支，default 直接 break —— 少了这个守卫，
    // M3 拼错 action 名字的表现是「点了同步，什么都没发生，也没有报错」。
    if (!isPlainObject(action) || typeof action.action !== 'string' || action.action.length === 0) {
      throw new TypeError(
        `sync.sendAction 需要 { action: string } 指令，收到 ${action === null ? 'null' : typeof action}` +
        ' —— 桌面 switch 对未知指令只有 default: break',
      )
    }
  }

  // ── 已实现：DspPort 8/8 ──────────────────────────────────────────────
  // 桌面的音效链整个在渲染层 Web Audio 里（P36），主进程只存两份预设（EQ / 卷积）。所以这 8 个
  // 方法在 Electron 上分成两半：4 个预设方法落到真通道，4 个参数方法落在 DESKTOP_EXCLUDED，
  // dispatcher 回 UNSUPPORTED(desktop-local) —— 明确失败，而不是假装成功。
  //
  // 适配器**不因此少实现这 4 个**。契约描述「宿主应当提供什么」，桌面缺哪半由路由表回答；
  // 如果这里按平台裁剪，同一个渲染层文件就要写两套调用分支，接缝就白抽了。
  const dsp = buildPort<DspPort>('dsp', {
    applyScene: async(id: string) => {
      assertNonEmptyId(id, 'dsp.applyScene')
      await call('dsp.applyScene', [id])
    },
    applyRecipe: async(id: string) => {
      assertNonEmptyId(id, 'dsp.applyRecipe')
      await call('dsp.applyRecipe', [id])
    },
    setManual: async(p: Partial<DspParams>) => {
      assertDspPatch(p, 'dsp.setManual')
      await call('dsp.setManual', [p])
    },
    getLatency: async() => call('dsp.getLatency', []),

    getEqPresets: async() => call('dsp.getEqPresets', []),
    saveEqPresets: async(list: Preset[]) => {
      assertPresetList(list, 'dsp.saveEqPresets')
      // 宿主是 mainOn：写 store 失败没有上层能处理，多一个没人 await 的 Promise 只是噪音。
      notify('dsp.saveEqPresets', [list])
    },
    getConvolutionPresets: async() => call('dsp.getConvolutionPresets', []),
    saveConvolutionPresets: async(list: Preset[]) => {
      assertPresetList(list, 'dsp.saveConvolutionPresets')
      notify('dsp.saveConvolutionPresets', [list])
    },
  })

  // ── 已实现：DownloadPort 5/5 ─────────────────────────────────────────
  // 桌面把下载队列的状态机放在渲染层，宿主只做持久化 —— 所以这 5 个方法全是「整表读写」，
  // 没有一条按条改。`create` 的第二个参数是 v2 加的：不给它，宿主只能猜「插哪」。
  const download = buildPort<DownloadPort>('download', {
    list: async() => call('download.list', []),
    create: async(tasks: DownloadTask[], addMusicLocationType: AddMusicLocationType) => {
      assertTaskList(tasks, 'download.create')
      assertAddLocation(addMusicLocationType, 'download.create')
      await call('download.create', [tasks, addMusicLocationType])
    },
    replace: async(list: DownloadTask[]) => {
      assertTaskList(list, 'download.replace')
      const result = await call<DownloadTask[] | undefined>('download.replace', [list])
      // 桌面 handler 只 await 不返回（渲染层自己也忽略返回值），契约却声明返回整表。
      // 回落成**入参**而不是 []：空数组会被读成「队列被清空了」，而实际写进去的是这一份。
      return Array.isArray(result) ? result : list
    },
    remove: async(taskIds: string[]) => {
      assertIdList(taskIds, 'download.remove')
      await call('download.remove', [taskIds])
    },
    clear: async() => call('download.clear', []),
  })

  // ── 已实现：SyncPort 4/4 ────────────────────────────────────────────
  // 注意 `sync_action` 这一条通道身兼两职：渲染层 invoke 它是「发指令」，主进程也用它
  // 往渲染层推状态（client_status / server_status）。所以这里既有一个 invoke，也有一个
  // 事件槽 —— 订阅方收到的是推送，调用方拿到的是指令的执行结果，两者不能合并。
  // v2.1 把 sendAction 的返回类型从 void 改成 Promise<unknown>：查状态类指令就靠返回值。
  const syncAction = slot(EVENT.syncAction)
  const sync = buildPort<SyncPort>('sync', {
    onAction: (cb: (action: unknown) => void) => syncAction.add((action: unknown) => { cb(action) }),
    sendAction: async(action: unknown) => {
      assertSyncAction(action)
      return await call('sync.sendAction', [action])
    },
    devices: async() => call('sync.devices', []),
    removeDevice: async(clientId: string) => {
      assertNonEmptyId(clientId, 'sync.removeDevice')
      await call('sync.removeDevice', [clientId])
    },
  })

  // ── 已实现：AppPort 5/5 ─────────────────────────────────────────────
  // 两个通知（inited / clearDeeplinkParams）+ 一个查询（envParams）+ 两个订阅（深链 / 系统主题）。
  // 桌面这两条通道都是 mainOn，v2.1 之前 clearDeeplinkParams 声明成 Promise，
  // 只能靠 dispatcher 的「invoke 打 send 通道也照做」宽容着 —— 宽容不能当契约用。
  const deeplink = slot(EVENT.deeplink)
  const systemTheme = slot(EVENT.systemTheme)
  const app = buildPort<AppPort>('app', {
    reportInited: () => { notify('app.reportInited', []) },
    getEnvParams: async() => call('app.getEnvParams', []),
    clearDeeplinkParams: () => { notify('app.clearDeeplinkParams', []) },
    // 老载荷就是裸字符串；订阅方只关心 URL，信封的数组解包已由 EventSlot 做过。
    onDeeplink: (cb: (url: string) => void) => deeplink.add((url: string) => { cb(url) }),
    onSystemThemeChange: (cb: (useDark: boolean) => void) => systemTheme.add((useDark: boolean) => { cb(useDark) }),
  })

  const adapter: SonarPlatformAdapter = {
    platform: opts.platform ?? 'android',
    playback,
    source,
    settings,
    lyrics,
    shell,
    dsp,
    download,
    sync,
    app,
    implemented: { done: 0, total: PORT_TOTAL },
    dispose: () => {
      disposed = true
      for (const s of slots) s.dispose()
    },
  }

  // 9 个端口全部经 buildPort 装配，「多了当场抛 / 少了补占位」只在 buildPortSurface 里判一次。
  // （这里原本还有一段 playback 专用的「多了/少了都抛」自检 —— 那个端口是唯一手工装配的。
  //  统一装配路径之后它没有存在意义：同一套判据写两遍，改一处忘一处就是新一类的假绿。）

  Object.defineProperty(adapter, 'implemented', {
    get: () => ({ done: ctx.implemented.size, total: PORT_TOTAL }),
    enumerable: true,
  })

  return adapter
}
