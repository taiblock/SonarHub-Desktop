// 适配器错误类型
//
// 为什么要自定义错误而不是直接抛 Error：渲染层要按错误种类决定行为，
// 而不是靠匹配 message 文本（文本会改，行为不该跟着改）。
//   NOT_IMPLEMENTED → 这是「还没做」，UI 应该隐藏入口或提示不支持；绝不能静默当成成功
//   DISPOSED        → 适配器已销毁（页面卸载后仍在飞的请求），安静丢掉即可
//   其它 code       → 宿主报的真错（403、解码失败、文件写不进），要露给用户

export type PlatformErrorCode = 'NOT_IMPLEMENTED' | 'DISPOSED' | 'BRIDGE_ERROR' | string

export class PlatformError extends Error {
  readonly code: PlatformErrorCode
  /** 出错的方法全名（`playback.load`），日志里直接能定位到端口。 */
  readonly method: string

  constructor(code: PlatformErrorCode, message: string, method = '') {
    super(message)
    this.name = 'PlatformError'
    this.code = code
    this.method = method
  }
}

export class NotImplementedError extends PlatformError {
  constructor(method: string) {
    super('NOT_IMPLEMENTED', `平台适配器方法未实现：${method}`, method)
    this.name = 'NotImplementedError'
  }
}

export class DisposedError extends PlatformError {
  constructor(method: string) {
    super('DISPOSED', `适配器已销毁，拒绝调用：${method}`, method)
    this.name = 'DisposedError'
  }
}

/** 把宿主侧 reject 的东西收敛成 PlatformError，保住 code。 */
export const toPlatformError = (err: unknown, method: string): PlatformError => {
  if (err instanceof PlatformError) return err
  if (err != null && typeof err === 'object') {
    const e = err as { code?: unknown, message?: unknown }
    if (typeof e.code === 'string') {
      return new PlatformError(e.code, typeof e.message === 'string' ? e.message : e.code, method)
    }
    if (typeof e.message === 'string') {
      return new PlatformError('BRIDGE_ERROR', e.message, method)
    }
  }
  return new PlatformError('BRIDGE_ERROR', String(err), method)
}
