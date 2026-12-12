// 平台桥 · 主进程 dispatcher（AT-015）
//
// 职责只有四件，且都不含业务逻辑：
//   1. 校验信封：方法名/参数不合法就回 PROTOCOL，不猜、不兜底
//   2. 查表：端口方法 → 老通道 + 参数整形（routes.ts）
//   3. 调既有处理函数（mainIpc 登记簿里的同一个函数对象）
//   4. 把结果/异常收敛成 `{ok:true,value}` / `{ok:false,code,message}`
//
// 为什么本文件不 import electron：dispatcher 的行为（错误码、信封、表分区）
// 必须能在 Node 里一条命令跑完。凡是需要 Electron 的部分都留在 index.ts。

import type { BridgeEventEnvelope, BridgeReply } from '../../common/platform/protocol'
import type { RouteTable } from './routes'

/** 与 common/mainIpc.ts 的 RawIpcArgs 结构一致（不直接 import，避免把 electron 拖进来）。 */
export interface RawIpcArgsLike {
  event: unknown
  params: unknown
}

export type InvokeHandler = (args: RawIpcArgsLike) => unknown
export type SendHandler = (args: RawIpcArgsLike) => void

export interface DispatcherLookup {
  invoke: (channel: string) => InvokeHandler | undefined
  send: (channel: string) => SendHandler[]
}

export interface DispatcherDeps {
  routes: RouteTable
  lookup: DispatcherLookup
  /** 传输层异常（send 处理函数抛错、通道没注册）去哪。默认 console.error —— 不静默。 */
  onError?: (err: unknown, where: string) => void
}

export interface DispatchReport {
  /** 路由指向了主进程没注册的 invoke 通道 */
  missingInvoke: string[]
  /** 路由指向了主进程没注册的 send 通道 */
  missingSend: string[]
  /** 同一方法既在 invoke 又在 send（会让人猜不到该用哪个） */
  duplicated: string[]
  /** 既不在 invoke、也不在 send、也不在 excluded */
  unclassified: string[]
}

const isObject = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object'

const describe = (raw: unknown): string => {
  if (raw === undefined) return 'undefined'
  if (raw === null) return 'null'
  if (Array.isArray(raw)) return `数组(${raw.length})`
  if (typeof raw === 'object') return `对象{${Object.keys(raw).slice(0, 5).join(',')}}`
  return `${typeof raw}:${String(raw).slice(0, 40)}`
}

/** 异常 → 协议码。业务自己带了 code 就原样透传，否则一律 BRIDGE_ERROR。 */
const errorCode = (err: unknown): string => {
  if (isObject(err) && typeof err.code === 'string' && err.code.length > 0) return err.code
  return 'BRIDGE_ERROR'
}

const errorMessage = (err: unknown): string => {
  if (isObject(err) && typeof err.message === 'string') return err.message
  if (typeof err === 'string') return err
  return String(err)
}

interface ParsedCall {
  method: string
  args: unknown[]
}

export interface PlatformDispatcher {
  handleInvoke: (payload: unknown, event?: unknown) => Promise<BridgeReply>
  handleSend: (payload: unknown, event?: unknown) => void
  createEventEnvelope: (channel: string, payload: unknown) => BridgeEventEnvelope | null
  validate: (contractMethods?: string[]) => DispatchReport
}

export const createDispatcher = (deps: DispatcherDeps): PlatformDispatcher => {
  const { routes } = deps
  const reportError = deps.onError ?? ((err: unknown, where: string) => {
    console.error(`[platform] ${where}`, err)
  })

  const parse = (payload: unknown): { call: ParsedCall } | { reply: BridgeReply } => {
    if (!isObject(payload)) {
      return { reply: { ok: false, code: 'PROTOCOL', message: `调用载荷必须是对象，收到 ${describe(payload)}` } }
    }
    const { method, args } = payload
    if (typeof method !== 'string' || method.length === 0) {
      return { reply: { ok: false, code: 'PROTOCOL', message: `调用缺少 method（${describe(payload)}）` } }
    }
    if (!Array.isArray(args)) {
      return { reply: { ok: false, code: 'PROTOCOL', message: `调用 ${method} 的 args 必须是数组，收到 ${describe(args)}` } }
    }
    return { call: { method, args } }
  }

  const unsupported = (method: string): BridgeReply | null => {
    const ex = routes.excluded[method]
    if (ex == null) return null
    return { ok: false, code: 'UNSUPPORTED', message: `${method} 在桌面不由平台桥提供（${ex.reason}）：${ex.note}` }
  }

  const runInvoke = async(method: string, args: unknown[], event: unknown): Promise<BridgeReply> => {
    const route = routes.invoke[method]
    if (route == null) {
      const un = unsupported(method)
      if (un != null) return un
      // 用 invoke 形状调一个 send 方法：语义等价，照做。
      // 桥不该因为「调用方多要了一个回执」就拒绝 —— 那会让两个宿主的宽容度不同。
      const sendRoute = routes.send[method]
      if (sendRoute != null) {
        runSend(method, sendRoute.channel, args, event)
        return { ok: true, value: undefined }
      }
      return { ok: false, code: 'UNKNOWN_METHOD', message: `未知的端口方法：${method}` }
    }
    const handler = deps.lookup.invoke(route.channel)
    if (handler == null) {
      return { ok: false, code: 'UNSUPPORTED', message: `通道未注册：${route.channel}（方法 ${method}）` }
    }
    const params = route.pack == null ? args[0] : route.pack(args)
    try {
      const value = await handler({ event, params })
      return { ok: true, value: route.unpack == null ? value : route.unpack(value) }
    } catch (err) {
      return { ok: false, code: errorCode(err), message: errorMessage(err) }
    }
  }

  const runSend = (method: string, channel: string, args: unknown[], event: unknown): void => {
    const route = routes.send[method]
    const handlers = deps.lookup.send(channel)
    if (handlers.length === 0) {
      reportError(new Error(`通道未注册：${channel}（方法 ${method}）`), 'send')
      return
    }
    const params = route?.pack == null ? args[0] : route.pack(args)
    for (const handler of handlers) {
      // 单向通知里抛错不能往上冒：ipcMain.on 的监听抛错会打断同一通道的其余监听，
      // 而且调用方按协议不等回执，抛了也没人接。
      try {
        handler({ event, params })
      } catch (err) {
        reportError(err, `send:${method}`)
      }
    }
  }

  return {
    handleInvoke: async(payload, event) => {
      const parsed = parse(payload)
      if ('reply' in parsed) return parsed.reply
      return await runInvoke(parsed.call.method, parsed.call.args, event)
    },

    handleSend: (payload, event) => {
      const parsed = parse(payload)
      if ('reply' in parsed) {
        const msg = 'message' in parsed.reply && typeof parsed.reply.message === 'string'
          ? parsed.reply.message
          : 'PROTOCOL'
        reportError(new Error(msg), 'send:protocol')
        return
      }
      const route = routes.send[parsed.call.method]
      if (route == null) {
        const ex = routes.excluded[parsed.call.method]
        reportError(
          new Error(ex == null ? `未知的端口方法：${parsed.call.method}` : `不支持的方法：${parsed.call.method}（${ex.reason}）`),
          'send:unknown',
        )
        return
      }
      runSend(parsed.call.method, route.channel, parsed.call.args, event)
    },

    createEventEnvelope: (channel, payload) => {
      const route = routes.event[channel]
      if (route == null) return null
      const args = route.toArgs == null ? [payload] : route.toArgs(payload)
      return { event: route.event, args }
    },

    validate: (contractMethods) => {
      const missingInvoke: string[] = []
      const missingSend: string[] = []
      const duplicated: string[] = []
      const unclassified: string[] = []

      for (const [method, route] of Object.entries(routes.invoke)) {
        if (deps.lookup.invoke(route.channel) == null) missingInvoke.push(`${method} → ${route.channel}`)
        if (routes.send[method] != null) duplicated.push(method)
      }
      for (const [method, route] of Object.entries(routes.send)) {
        if (deps.lookup.send(route.channel).length === 0) missingSend.push(`${method} → ${route.channel}`)
      }
      if (contractMethods != null) {
        const eventMethods = new Set(Object.values(routes.event).map(r => r.method))
        for (const method of contractMethods) {
          if (routes.invoke[method] == null && routes.send[method] == null &&
            routes.excluded[method] == null && !eventMethods.has(method)) {
            unclassified.push(method)
          }
        }
      }
      return { missingInvoke, missingSend, duplicated, unclassified }
    },
  }
}
