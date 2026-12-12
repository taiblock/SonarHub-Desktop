// 平台桥 · 主进程侧事件出口
//
// 存在的理由：桌面主进程往渲染层推事件的地方有十几处，全都走 winMain/main.ts 的 sendEvent。
// 平台桥要把其中一部分（设置变更、音源状态、系统主题…）额外转成 `evt:*` 信封推给适配器。
//
// 用「可替换的 sink」而不是直接从 platform 里 import sendEvent：
//   1. 避免 main.ts ←→ platform 的循环依赖；
//   2. sendEvent 是桌面的老路径，**它不能因为桥出问题而变慢或变脆**。
//      所以这里自己吞掉异常并只打日志 —— 桥的 bug 不该让歌词或进度推送断掉。

export type PlatformEventSink = (legacyChannel: string, payload: unknown) => void

let sink: PlatformEventSink | null = null

/** 桥安装时注入；传 null 表示卸载（测试与热重载用）。 */
export const setPlatformEventSink = (fn: PlatformEventSink | null): void => {
  sink = fn
}

/**
 * 由 sendEvent 调用。**永不抛**：这是老路径上的旁路，出错只能记日志。
 *
 * 注意递归：桥自己的推送通道（sonar:platform:event）也走 sendEvent，
 * 那时 sink 内部查表查不到，自然返回 —— 这里不需要额外判断，但 routes 里不能登记该通道。
 */
export const emitPlatformEvent = (legacyChannel: string, payload?: unknown): void => {
  if (sink == null) return
  try {
    sink(legacyChannel, payload)
  } catch (err) {
    console.error('[platform] 事件旁路失败（桌面路径不受影响）', legacyChannel, err)
  }
}
