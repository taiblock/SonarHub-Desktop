// Electron 宿主桥 · 把 ipcRenderer 适配成 HostBridge
//
// 这一层只做三件事：套信封、解信封、把事件扇出。业务语义一概不碰 ——
// 主进程侧那个 sonar:platform:invoke 的 dispatcher 是另一件事（还没写，见交付说明）。
//
// 为什么单独抽 createElectronTransport，而不直接把 ipcRenderer 当 transport 用：
// 项目里 `rendererOn` 把 listener 包了一层再 ipcRenderer.on，而 `rendererOff` 要的是
// **原始 listener** —— 两者对不上，注册过的监听永远摘不掉（M0 时就吃过这个亏）。
// 这里自己做「用户 listener ↔ 原始 listener」的映射表，摘除时才拿得到同一份引用。

import type { HostBridge } from './bridge'
import {
  BRIDGE_CHANNEL,
  createEventFanout,
  decodeReply,
  defaultDiagnostics,
  toBridgeError,
  type BridgeCallPayload,
  type BridgeDiagnostics,
} from './protocol'

/**
 * 只描述我们用到的那几个方法，结构与 Electron 的 `ipcRenderer` 一致，
 * 所以真实对象可以直接传进来；测试时传假对象即可。
 */
export interface IpcRendererLike {
  invoke: (channel: string, payload?: unknown) => Promise<unknown>
  send: (channel: string, payload?: unknown) => void
  on: (channel: string, listener: (event: unknown, payload?: unknown) => void) => void
  removeListener: (channel: string, listener: (event: unknown, payload?: unknown) => void) => void
}

/** 把 ipcRenderer 的事件签名 `(event, payload)` 收敛成 `(payload)`，并记住映射以便正确摘除。 */
export interface ElectronTransport {
  invoke: (channel: string, payload: unknown) => Promise<unknown>
  send: (channel: string, payload: unknown) => void
  on: (channel: string, listener: (payload: unknown) => void) => void
  off: (channel: string, listener: (payload: unknown) => void) => void
}

export const createElectronTransport = (ipc: IpcRendererLike): ElectronTransport => {
  if (typeof ipc?.invoke !== 'function' || typeof ipc.on !== 'function') {
    throw new TypeError('createElectronTransport 需要一个 ipcRenderer 形状的对象（invoke/send/on/removeListener）')
  }

  // channel → (用户 listener → 真正注册给 ipcRenderer 的包装)
  const wrappers = new Map<string, Map<(payload: unknown) => void, (event: unknown, payload?: unknown) => void>>()

  return {
    invoke: async(channel, payload) => await ipc.invoke(channel, payload),
    send: (channel, payload) => { ipc.send(channel, payload) },
    on: (channel, listener) => {
      let perChannel = wrappers.get(channel)
      if (perChannel == null) {
        perChannel = new Map()
        wrappers.set(channel, perChannel)
      }
      // 同一个 listener 重复 on：Electron 会真的注册两次（同一事件回调两遍）。
      // 先摘掉旧的，保证「一次订阅 = 一次回调」。
      const previous = perChannel.get(listener)
      if (previous != null) ipc.removeListener(channel, previous)
      const wrapper = (_event: unknown, payload?: unknown) => { listener(payload) }
      perChannel.set(listener, wrapper)
      ipc.on(channel, wrapper)
    },
    off: (channel, listener) => {
      const perChannel = wrappers.get(channel)
      const wrapper = perChannel?.get(listener)
      // 没注册过就什么都不做：退订必须幂等，否则 dispose 会抛
      if (perChannel == null || wrapper == null) return
      ipc.removeListener(channel, wrapper)
      perChannel.delete(listener)
    },
  }
}

export interface ElectronBridgeOptions extends BridgeDiagnostics {
  /** 默认用 createElectronTransport；自测时可注入现成 transport。 */
  transport?: ElectronTransport
}

export const createElectronBridge = (ipc: IpcRendererLike, opts: ElectronBridgeOptions = {}): HostBridge => {
  const diag = defaultDiagnostics(opts)
  const transport = opts.transport ?? createElectronTransport(ipc)
  const fanout = createEventFanout(
    (onRaw) => {
      transport.on(BRIDGE_CHANNEL.event, onRaw)
      return () => { transport.off(BRIDGE_CHANNEL.event, onRaw) }
    },
    diag,
  )

  return {
    invoke: async(method, args) => {
      const payload: BridgeCallPayload = { method, args }
      let raw: unknown
      try {
        raw = await transport.invoke(BRIDGE_CHANNEL.invoke, payload)
      } catch (err) {
        // 主进程没注册 handler / 进程已退出，都从这里冒出来
        throw toBridgeError(err, method)
      }
      return decodeReply(method, raw)
    },
    send: (method, args) => {
      const payload: BridgeCallPayload = { method, args }
      try {
        transport.send(BRIDGE_CHANNEL.send, payload)
      } catch (err) {
        throw toBridgeError(err, method)
      }
    },
    listen: (event, cb) => fanout.listen(event, (args) => { cb(args) }),
  }
}
