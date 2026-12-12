// 宿主桥接传输层 · 与具体平台无关
//
// 定位：`ports.ts` 说的是「渲染层需要宿主提供什么能力」，本文件说的是
// 「这些调用怎么送到宿主」。两个平台各写一个 HostBridge 即可：
//   Electron → ipcRenderer.invoke / send / on
//   Android  → Capacitor 插件 postMessage（WebView ↔ Kotlin）
//
// 为什么把传输层单独抽出来：这样「端口有没有实现全」「事件订阅有没有泄漏」
// 这类问题可以在 Node 里用假 bridge 全部测完，不需要真机、不需要 Electron。
// M0 的教训是——只有能离开设备的判据才是能天天跑的判据。

/** 一次调用的元信息，宿主侧据此写日志 / 做超时。 */
export interface BridgeCall {
  method: string
  args: unknown[]
}

/**
 * 事件载荷约定：**永远是数组**。
 * 单参事件是 `[payload]`，双参事件（如播放器动作）是 `[action, data]`。
 * 定死这一条，是为了让 onProgress / onAction 这类签名不同的回调共用同一个解包逻辑，
 * 而不是每个事件各写一套「payload 到底是不是对象」的猜测。
 */
export type BridgeEventPayload = unknown[]

export interface HostBridge {
  /**
   * 请求-响应。宿主必须返回 Promise；失败时 reject 一个带 `code` 的错误。
   * 不做本地重试：重试策略属于各 Port 的语义（取链要重试、播放控制不该重试），
   * 塞在传输层会让「同一个接口有时执行两次」变得不可推理。
   */
  invoke: (method: string, args: unknown[]) => Promise<unknown>
  /** 单向通知（状态回灌、按钮集合声明），不等回执。 */
  send: (method: string, args: unknown[]) => void
  /**
   * 订阅宿主推送。返回解绑函数；解绑必须幂等。
   * 约定：同一个 event 多次 listen，宿主可以只发一份，也可以各发一份 ——
   * 适配器自己保证只 listen 一次（见 adapter.ts 的 EventSlot）。
   */
  listen: (event: string, cb: (payload: BridgeEventPayload) => void) => () => void
}

/** 事件名与调用名分属两个命名空间：事件一律 `evt:` 前缀，避免和 invoke 撞名。 */
export const EVENT = {
  progress: 'evt:playback.progress',
  level: 'evt:playback.level',
  error: 'evt:playback.error',
  action: 'evt:playback.action',
  sourceStatus: 'evt:source.status',
  sourceUpdateAlert: 'evt:source.updateAlert',
  settingChanged: 'evt:setting.changed',
  deeplink: 'evt:app.deeplink',
  systemTheme: 'evt:app.systemTheme',
  syncAction: 'evt:sync.action',
} as const

/** 方法名 = `端口.方法`，宿主按第一个点之前的部分路由，不必维护 98 条 if。 */
export const callName = (port: string, method: string): string => `${port}.${method}`

export { PlatformError } from './errors'
