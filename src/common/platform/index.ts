// 适配器装配点
//
// 桌面与安卓共用同一份渲染层代码，差别只在于「谁在启动时把 bridge 递进来」：
//   Electron  renderer 入口 → installPlatformAdapter(electronBridge)
//   Android   app.js 引导    → installPlatformAdapter(capacitorBridge, { platform: 'android' })
//
// 没安装就调用 = 编程错误（不是运行期可恢复状态），所以 getPlatformAdapter 直接抛。
// 反过来，如果这里返回一个「空适配器」让页面先渲染，白屏原因会被藏进几十个
// undefined 里 —— 这正是 M1 要避免的调试形态。

import { createPlatformAdapter, type AdapterOptions, type SonarPlatformAdapter } from './adapter'
import type { HostBridge } from './bridge'
import { createCapacitorBridge, type SonarBridgePluginLike } from './capacitorBridge'
import { createElectronBridge, type ElectronBridgeOptions, type IpcRendererLike } from './electronBridge'
import type { BridgeDiagnostics } from './protocol'

let current: SonarPlatformAdapter | null = null

export const installPlatformAdapter = (bridge: HostBridge, opts?: AdapterOptions): SonarPlatformAdapter => {
  current?.dispose()
  current = createPlatformAdapter(bridge, opts)
  return current
}

export const getPlatformAdapter = (): SonarPlatformAdapter => {
  if (current == null) {
    throw new Error('平台适配器未安装：宿主启动时必须先调用 installPlatformAdapter(bridge)')
  }
  return current
}

export const hasPlatformAdapter = (): boolean => current != null

/** 测试与热更新用：卸载当前适配器（会解绑所有事件）。 */
export const resetPlatformAdapter = (): void => {
  current?.dispose()
  current = null
}

/**
 * 桌面宿主：传 Electron 的 `ipcRenderer`（或同形状对象）。
 * 注意桌面侧的 PlaybackPort 不该走这里 —— 桌面在渲染进程里用 <audio> 自己播，
 * 契约里那几个方法本来就标了 [android-only]。桌面播放端口是渲染层本地实现（M3 做）。
 */
export const installElectronPlatform = (ipc: IpcRendererLike, opts: ElectronBridgeOptions = {}): SonarPlatformAdapter =>
  installPlatformAdapter(createElectronBridge(ipc, opts), { platform: 'electron', onListenerError: opts.onListenerError })

/** 安卓宿主：传 `Capacitor.Plugins.SonarBridge`（或同形状对象）。 */
export const installCapacitorPlatform = (plugin: SonarBridgePluginLike, opts: BridgeDiagnostics = {}): SonarPlatformAdapter =>
  installPlatformAdapter(createCapacitorBridge(plugin, opts), { platform: 'android', onListenerError: opts.onListenerError })

export * from './ports'
export * from './errors'
export { EVENT, callName, type HostBridge, type BridgeCall, type BridgeEventPayload } from './bridge'
export {
  BRIDGE_CHANNEL,
  decodeEvent,
  decodeReply,
  type BridgeCallPayload,
  type BridgeDiagnostics,
  type BridgeEventEnvelope,
  type BridgeReply,
} from './protocol'
export { createElectronBridge, createElectronTransport, type ElectronBridgeOptions, type ElectronTransport, type IpcRendererLike } from './electronBridge'
export { createCapacitorBridge, type PluginListenerHandleLike, type SonarBridgePluginLike } from './capacitorBridge'
export { PORT_METHODS, PORT_TOTAL, type PortKey } from './portMethods'
export { createPlatformAdapter, type AdapterOptions, type SonarPlatformAdapter } from './adapter'
