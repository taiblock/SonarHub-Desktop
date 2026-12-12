// Capacitor 宿主桥 · 把原生插件适配成 HostBridge
//
// 协议与 Electron 完全相同（见 protocol.ts），差别只在传输方式：
//   Electron  ipcRenderer.invoke(channel, payload) / .on(channel, cb)
//   Capacitor plugin.invoke(call) / plugin.addListener('event', cb) → Promise<Handle>
//
// 不 import @capacitor/core 是刻意的：桌面工程不该为一个只用结构定义的接口去装 Capacitor。
// 安卓壳启动时把 `Capacitor.Plugins.SonarBridge` 传进来即可，形状对得上就用得上。
//
// 两个 Capacitor 特有的坑，这里都处理了：
//   1) addListener 返回的是 **Promise<Handle>**，而 HostBridge.listen 必须同步返回退订函数。
//      如果在 handle 落地之前就退订，句柄回来后会变成没人持有的泄漏监听 ——
//      用一个 removed 标记 + 落地时检查解决（a012 探针里专门测这一条）。
//   2) plugin.send 可能返回 Promise。HostBridge.send 是同步语义，所以这里不能 await；
//      但也不能把 rejection 丢掉（那等于静默失败）—— 转给 onTransportError。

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

/** Capacitor 的 PluginListenerHandle 结构（`remove()` 可能是异步的）。 */
export interface PluginListenerHandleLike {
  remove: () => void | Promise<void>
}

/**
 * 原生插件需要实现的形状。Kotlin 侧对应 `@CapacitorPlugin(name = "SonarBridge")`，
 * 加 `@PluginMethod fun invoke(call)` / `fun send(call)`，事件用 `notifyListeners("event", envelope)`。
 */
export interface SonarBridgePluginLike {
  invoke: (call: BridgeCallPayload) => unknown
  send?: (call: BridgeCallPayload) => void | Promise<void>
  addListener: (
    event: string,
    cb: (payload: unknown) => void,
  ) => PluginListenerHandleLike | Promise<PluginListenerHandleLike>
}

export const createCapacitorBridge = (plugin: SonarBridgePluginLike, opts: BridgeDiagnostics = {}): HostBridge => {
  if (typeof plugin?.invoke !== 'function' || typeof plugin.addListener !== 'function') {
    throw new TypeError('createCapacitorBridge 需要一个 Capacitor 插件形状的对象（invoke / addListener）')
  }
  const diag = defaultDiagnostics(opts)

  const fanout = createEventFanout((onRaw) => {
    let removed = false
    let handle: PluginListenerHandleLike | null = null

    const settle = (h: PluginListenerHandleLike): void => {
      // 已经退订了才拿到句柄：立刻摘掉，否则这个监听会一直活着
      if (removed) {
        try {
          void Promise.resolve(h.remove()).catch((err) => { diag.onTransportError(err, 'remove') })
        } catch (err) {
          diag.onTransportError(err, 'remove')
        }
        return
      }
      handle = h
    }

    void Promise.resolve(plugin.addListener(BRIDGE_CHANNEL.event, onRaw)).then(settle, (err) => {
      diag.onTransportError(err, 'listen')
    })

    return () => {
      if (removed) return
      removed = true
      if (handle == null) return // 句柄还没落地，settle 会补上摘除
      try {
        void Promise.resolve(handle.remove()).catch((err) => { diag.onTransportError(err, 'remove') })
      } catch (err) {
        diag.onTransportError(err, 'remove')
      }
    }
  }, diag)

  return {
    invoke: async(method, args) => {
      const call: BridgeCallPayload = { method, args }
      let raw: unknown
      try {
        raw = await plugin.invoke(call)
      } catch (err) {
        throw toBridgeError(err, method)
      }
      return decodeReply(method, raw)
    },
    send: (method, args) => {
      const call: BridgeCallPayload = { method, args }
      const fail = (err: unknown): void => { diag.onTransportError(err, method) }
      try {
        // 插件没实现 send 通道就退回 invoke：多一次往返，但不会「通知丢了还不知道」
        const ret = plugin.send != null ? plugin.send(call) : plugin.invoke(call)
        if (ret != null && typeof (ret as PromiseLike<unknown>).then === 'function') {
          void (ret as Promise<unknown>).catch(fail)
        }
      } catch (err) {
        // 同步抛错就同步抛回去：HostBridge.send 的语义就是同步
        throw toBridgeError(err, method)
      }
    },
    listen: (event, cb) => fanout.listen(event, (args) => { cb(args) }),
  }
}
