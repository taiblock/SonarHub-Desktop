// 平台桥 · Electron 侧的装配（AT-015）
//
// 唯一碰 electron 的文件。把 dispatcher（纯逻辑）接到两个真实通道上，并做三件启动期的事：
//   1. 校验路由表：指向没注册的通道 → 打一条聚合日志（**不是**逐条静默失败）
//   2. 校验覆盖率：契约里的方法必须落在 invoke / send / excluded 三者之一
//   3. 装上事件旁路：sendEvent 出口 → `evt:*` 信封
//
// 为什么启动期只 log 不 throw：路由表写错不该让整个 App 起不来（用户会以为程序坏了）。
// 但也不能静默 —— 一次打全，带方法名和通道名，让日志能直接定位。
// 探针（a014）会把这些问题当成断言，所以「log 掉」不会变成「忘掉」。

import { ipcMain } from 'electron'
import { BRIDGE_CHANNEL } from '../../common/platform/protocol'
import { PORT_METHODS } from '../../common/platform/portMethods'
import { getMainInvokeHandler, getMainSendHandlers } from '../../common/mainIpc'
import { createDispatcher } from './dispatcher'
import { ROUTES } from './routes'
import { setPlatformEventSink } from './emit'

/** 契约里的全部方法名（`端口.方法`），直接来自生成物，不手抄。 */
export const contractMethods = (): string[] => {
  const list: string[] = []
  for (const [port, methods] of Object.entries(PORT_METHODS)) {
    for (const method of methods) list.push(`${port}.${method}`)
  }
  return list
}

let registered = false

export interface RegisterOptions {
  /** 往渲染层推一个通道（winMain 的 sendEvent）。 */
  push: (channel: string, payload: unknown) => void
}

/**
 * 安装平台桥。必须在所有 mainHandle / mainOn 注册**之后**调用，
 * 否则校验看到的是一张空登记簿，会把每条路由都报成死链。
 */
export const registerPlatformBridge = (opts: RegisterOptions): void => {
  if (registered) return
  registered = true

  const dispatcher = createDispatcher({
    routes: ROUTES,
    lookup: {
      invoke: getMainInvokeHandler,
      send: getMainSendHandlers,
    },
  })

  const problems = dispatcher.validate(contractMethods())
  const deadRoutes = problems.missingInvoke.length + problems.missingSend.length
  if (deadRoutes > 0 || problems.duplicated.length > 0 || problems.unclassified.length > 0) {
    console.error(
      '[platform] 路由表校验未通过：',
      JSON.stringify({
        死链invoke: problems.missingInvoke,
        死链send: problems.missingSend,
        重复归类: problems.duplicated,
        未归类: problems.unclassified,
      }, null, 2),
    )
  }

  ipcMain.handle(BRIDGE_CHANNEL.invoke, async(event, payload: unknown) => await dispatcher.handleInvoke(payload, event))
  ipcMain.on(BRIDGE_CHANNEL.send, (event, payload: unknown) => {
    dispatcher.handleSend(payload, event)
  })

  setPlatformEventSink((channel, payload) => {
    const envelope = dispatcher.createEventEnvelope(channel, payload)
    if (envelope != null) opts.push(BRIDGE_CHANNEL.event, envelope)
  })

  // 供真机/桌面自查：`window.__sonarBridgeReport` 之类的排查手段以后从这里取
  ;(globalThis as { __sonarPlatformReport?: unknown }).__sonarPlatformReport = problems
}

/** 热重载与测试用。生产代码里不要调 —— 解绑后适配器会拿到 No handler registered。 */
export const resetPlatformBridge = (): void => {
  if (!registered) return
  registered = false
  ipcMain.removeHandler(BRIDGE_CHANNEL.invoke)
  ipcMain.removeAllListeners(BRIDGE_CHANNEL.send)
  setPlatformEventSink(null)
}

export { createDispatcher } from './dispatcher'
export { ROUTES } from './routes'
export type { RouteTable } from './routes'
export type { PlatformDispatcher, DispatchReport } from './dispatcher'
