// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { ipcMain } from 'electron'

// ─────────────────────────────────────────────────────────────────────────────
// 通道登记簿（AT-015 平台桥 dispatcher 用）
//
// 为什么需要它：平台桥要把 `settings.get` 这类端口方法分派给**已有的**主进程处理函数，
// 而不是重写一遍业务逻辑。重写等于出现两份实现，改一处忘一处 —— 半年后没人知道哪份是真的。
//
// 所以 mainHandle / mainOn 在注册的同时，把**同一个函数对象**记进这张表；
// dispatcher 取出来的就是 ipcMain 正在用的那个函数，语义天然一致。
//
// 只增不改：注册簿是旁路，不影响原有 ipcMain 行为；没登记过的通道（直接调 ipcMain 的）
// 就是「dispatcher 不该碰的通道」，validate() 会据此判红。
// ─────────────────────────────────────────────────────────────────────────────

/** 传给处理函数的原始形状：Electron 给什么就是什么。 */
export interface RawIpcArgs {
  event: unknown
  params: unknown
}
export type RawInvokeHandler = (args: RawIpcArgs) => unknown
export type RawSendHandler = (args: RawIpcArgs) => void

const invokeRegistry = new Map<string, RawInvokeHandler>()
const sendRegistry = new Map<string, RawSendHandler[]>()

export const getMainInvokeHandler = (name: string): RawInvokeHandler | undefined => invokeRegistry.get(name)
export const getMainSendHandlers = (name: string): RawSendHandler[] => sendRegistry.get(name) ?? []
export const listMainInvokeChannels = (): string[] => [...invokeRegistry.keys()]
export const listMainSendChannels = (): string[] => [...sendRegistry.keys()]

const registerSend = (name: string, handler: RawSendHandler): void => {
  const list = sendRegistry.get(name)
  if (list == null) sendRegistry.set(name, [handler])
  else list.push(handler)
}

export function mainOn(name: string, listener: LX.IpcMainEventListener): void
export function mainOn<T>(name: string, listener: LX.IpcMainEventListenerParams<T>): void
export function mainOn<T>(name: string, listener: LX.IpcMainEventListenerParams<T>): void {
  const handler: RawSendHandler = ({ event, params }) => {
    listener({ event: event as Electron.IpcMainEvent, params: params as T })
  }
  registerSend(name, handler)
  ipcMain.on(name, (event, params) => {
    handler({ event, params })
  })
}

export function mainOnce(name: string, listener: LX.IpcMainEventListener): void
export function mainOnce<T>(name: string, listener: LX.IpcMainEventListenerParams<T>): void
export function mainOnce<T>(name: string, listener: LX.IpcMainEventListenerParams<T>): void {
  // once 不进登记簿：它只生效一次，被 dispatcher 复用会吃掉落地的语义。
  ipcMain.once(name, (event, params) => {
    listener({ event, params })
  })
}

export const mainOff = (name: string, listener: (...args: any[]) => void) => {
  ipcMain.removeListener(name, listener)
}

export const mainOffAll = (name: string) => {
  ipcMain.removeAllListeners(name)
  sendRegistry.delete(name)
}

export function mainHandle(name: string, listener: LX.IpcMainInvokeEventListener): void
export function mainHandle<T>(name: string, listener: LX.IpcMainInvokeEventListenerParams<T>): void
export function mainHandle<V>(name: string, listener: LX.IpcMainInvokeEventListenerValue<V>): void
export function mainHandle<T, V>(name: string, listener: LX.IpcMainInvokeEventListenerParamsValue<T, V>): void
export function mainHandle<T, V>(name: string, listener: LX.IpcMainInvokeEventListenerParamsValue<T, V>): void {
  const handler: RawInvokeHandler = async({ event, params }) => {
    return listener({ event: event as Electron.IpcMainInvokeEvent, params: params as T })
  }
  invokeRegistry.set(name, handler)
  ipcMain.handle(name, async(event, params) => {
    return await handler({ event, params })
  })
}

export function mainHandleOnce(name: string, listener: LX.IpcMainInvokeEventListener): void
export function mainHandleOnce<T>(name: string, listener: LX.IpcMainInvokeEventListenerParams<T>): void
export function mainHandleOnce<V>(name: string, listener: LX.IpcMainInvokeEventListenerValue<V>): void
export function mainHandleOnce<T, V>(name: string, listener: LX.IpcMainInvokeEventListenerParamsValue<T, V>): void
export function mainHandleOnce<T, V>(name: string, listener: LX.IpcMainInvokeEventListenerParamsValue<T, V>): void {
  ipcMain.handleOnce(name, async(event, params) => {
    return await listener({ event, params })
  })
}
export const mainHandleRemove = (name: string) => {
  ipcMain.removeHandler(name)
  invokeRegistry.delete(name)
}

export function mainSend(window: Electron.BrowserWindow, name: string): void
export function mainSend<T>(window: Electron.BrowserWindow, name: string, params: T): void
export function mainSend<T>(window: Electron.BrowserWindow, name: string, params?: T): void {
  window.webContents.send(name, params)
}
