// 桥接协议 · 两个宿主共用的线上格式
//
// 存在的理由：Electron 与 Capacitor 的传输方式完全不同（ipcRenderer vs 插件 postMessage），
// 但**线上说的话必须一模一样**，否则 Kotlin 侧和 Electron 主进程侧会各长出一套语义，
// 渲染层又得按宿主分支 —— 那就白抽象了。
//
// 协议只有三样东西：
//   invoke  请求-响应，必带信封（{ok:true,value} / {ok:false,code,message}）
//   send    单向通知，无回执
//   event   宿主推送，信封 {event, args}
//
// 为什么坚持「必须带信封」而不是「void 方法返回 undefined 就行」：
// 宿主 handler 忘了 return，会让所有 void 方法看起来都成功，而实际上什么都没发生。
// 严格到信封这一层，这类漏写会在第一次调用时就红，而不是等用户发现「设置没保存」。

import { PlatformError } from './errors'

/** 三个通道名。宿主侧（Electron 主进程 / Kotlin 插件）必须用同一份常量。 */
export const BRIDGE_CHANNEL = {
  invoke: 'sonar:platform:invoke',
  send: 'sonar:platform:send',
  event: 'sonar:platform:event',
} as const

export interface BridgeCallPayload {
  method: string
  args: unknown[]
}

export interface BridgeEventEnvelope {
  event: string
  args: unknown[]
}

export type BridgeReply =
  | { ok: true, value?: unknown }
  | { ok: false, code: string, message?: string }

const isObject = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object'

/** 把宿主回复解成返回值；不符合信封就抛 PROTOCOL —— 协议漂移必须当场可见。 */
export const decodeReply = (method: string, raw: unknown): unknown => {
  if (!isObject(raw) || typeof raw.ok !== 'boolean') {
    throw new PlatformError(
      'PROTOCOL',
      `宿主回复不符合信封：${method} 期望 {ok:true,value} 或 {ok:false,code}，收到 ${describe(raw)}`,
      method,
    )
  }
  if (raw.ok) return raw.value
  const code = typeof raw.code === 'string' && raw.code.length > 0 ? raw.code : 'BRIDGE_ERROR'
  const message = typeof raw.message === 'string' ? raw.message : code
  throw new PlatformError(code, message, method)
}

/** 解事件信封。不是合法信封返回 null（由调用方决定怎么上报，这里不擅自吞）。 */
export const decodeEvent = (raw: unknown): BridgeEventEnvelope | null => {
  if (!isObject(raw)) return null
  if (typeof raw.event !== 'string' || raw.event.length === 0) return null
  if (!Array.isArray(raw.args)) return null
  return { event: raw.event, args: raw.args }
}

const describe = (raw: unknown): string => {
  if (raw === undefined) return 'undefined'
  if (raw === null) return 'null'
  if (Array.isArray(raw)) return `数组(${raw.length})`
  if (typeof raw === 'object') return `对象{${Object.keys(raw).slice(0, 5).join(',')}}`
  return `${typeof raw}:${String(raw).slice(0, 40)}`
}

/** 传输层错误收敛：宿主没注册 handler、通道断了，都归到这里。 */
export const toBridgeError = (err: unknown, method: string): PlatformError => {
  if (err instanceof PlatformError) return err
  if (isObject(err) && typeof err.message === 'string') {
    return new PlatformError('BRIDGE_ERROR', err.message, method)
  }
  return new PlatformError('BRIDGE_ERROR', String(err), method)
}

export interface BridgeDiagnostics {
  /** 事件信封坏了 / 传输层异常时去哪。默认 console.error —— 不静默吞。 */
  onTransportError?: (err: unknown, where: string) => void
  /** 订阅者抛错时去哪。默认 console.error。 */
  onListenerError?: (err: unknown, event: string) => void
}

export const defaultDiagnostics = (opts: BridgeDiagnostics = {}): Required<BridgeDiagnostics> => ({
  onTransportError: opts.onTransportError ?? ((err, where) => {
    console.error(`[platform] ${where} 传输异常`, err)
  }),
  onListenerError: opts.onListenerError ?? ((err, event) => {
    console.error(`[platform] ${event} 订阅者抛错`, err)
  }),
})

/**
 * 事件扇出：一个原始订阅 → N 个事件处理器。
 *
 * 两个桥都需要「只在第一个订阅者出现时挂传输层监听，最后一个消失时解绑」，
 * 而 Capacitor 的 addListener 还是异步返回句柄 —— 这段逻辑放一处，两个桥才不会各错一遍。
 */
export interface EventFanout {
  listen: (event: string, cb: (args: unknown[]) => void) => () => void
  readonly size: number
  dispose: () => void
}

export const createEventFanout = (
  subscribe: (onRaw: (raw: unknown) => void) => () => void,
  diag: Required<BridgeDiagnostics>,
): EventFanout => {
  const handlers = new Map<string, Set<(args: unknown[]) => void>>()
  let detach: (() => void) | null = null

  const onRaw = (raw: unknown): void => {
    const env = decodeEvent(raw)
    if (env == null) {
      diag.onTransportError(new PlatformError('PROTOCOL', `事件信封不合法：${describe(raw)}`), 'event')
      return
    }
    const set = handlers.get(env.event)
    if (set == null) return
    // 快照遍历：回调里退订自己不能打断本轮派发
    for (const cb of [...set]) {
      try {
        cb(env.args)
      } catch (err) {
        diag.onListenerError(err, env.event)
      }
    }
  }

  const listen = (event: string, cb: (args: unknown[]) => void): (() => void) => {
    let set = handlers.get(event)
    if (set == null) {
      set = new Set()
      handlers.set(event, set)
    }
    if (set.has(cb)) return () => { remove(event, cb) }
    set.add(cb)
    if (detach == null) detach = subscribe(onRaw)
    return () => { remove(event, cb) }
  }

  const remove = (event: string, cb: (args: unknown[]) => void): void => {
    const set = handlers.get(event)
    if (set == null || !set.delete(cb)) return
    if (set.size === 0) handlers.delete(event)
    if (handlers.size === 0) {
      detach?.()
      detach = null
    }
  }

  return {
    listen,
    get size() { return handlers.size },
    dispose() {
      handlers.clear()
      detach?.()
      detach = null
    },
  }
}
