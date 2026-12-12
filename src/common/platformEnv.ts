/**
 * AT-013 · 平台环境注入点
 *
 * 为什么要有这个文件：
 * `defaultSetting.ts` 原来直接 `import path from 'node:path'`、`import os from 'node:os'`，
 * 并且读 `process.platform`。这三样在 Android WebView 里一个都不存在 —— 而默认设置是
 * 渲染层第一个被读的东西，它加载失败等于整个 UI 白屏。A-015 的逐文件审计把它列为
 * 11 个「真阻塞」之一，说的就是这条链。
 *
 * 做法：把平台相关的三个能力收到这里 —— platform / homedir / join。
 *  - 默认实现是纯 JS，只读 `globalThis.process`（有就用，没有给安全缺省），**不 import 任何 node: 模块**；
 *  - 需要精确控制时（Electron 主进程、安卓桥接、测试）用 `setPlatformEnv` 注入。
 *
 * 注入时机：`defaultSetting` 在模块求值时就读取本模块，所以要**在 import 它之前**注入。
 */

export interface PlatformEnv {
  /** Node 语义的平台名：'win32' | 'darwin' | 'linux' ……；取不到时为 'unknown' */
  platform: string
  /** 用户主目录；取不到时返回空串（调用方按「无主目录」处理，不要抛） */
  homedir: () => string
  /** 路径拼接。只覆盖本项目用到的「两段相对拼接」，不追求 path.join 的全部语义 */
  join: (...parts: string[]) => string
}

// 不要把 `process` 写进模块作用域之外的类型里：WebView 下它是 undefined，不是缺失的属性访问错误。
function getProcess(): any {
  return (globalThis as any).process
}

function detectPlatform(): string {
  const platform = getProcess()?.platform
  return typeof platform == 'string' ? platform : 'unknown'
}

// 与 node:os.homedir 的取值顺序保持一致：Windows 先 USERPROFILE，再 HOMEDRIVE + HOMEPATH；
// POSIX 用 HOME。这样桌面侧算出来的默认下载目录与改造前逐字节相同。
function detectHomedir(): string {
  const env = getProcess()?.env
  if (!env) return ''
  if (env.USERPROFILE) return env.USERPROFILE
  if (env.HOMEDRIVE && env.HOMEPATH) return env.HOMEDRIVE + env.HOMEPATH
  return env.HOME ?? ''
}

function createJoin(sep: string): PlatformEnv['join'] {
  return (...parts: string[]): string => {
    const kept: string[] = []
    for (const part of parts) {
      if (!part) continue
      // 避免主目录与子目录之间出现重复的路径分隔符。
      const trimmed = part.replace(/[\\/]+$/, '')
      if (trimmed) kept.push(trimmed)
    }
    return kept.join(sep)
  }
}

function createDefaultEnv(): PlatformEnv {
  const platform = detectPlatform()
  return {
    platform,
    homedir: detectHomedir,
    join: createJoin(platform == 'win32' ? '\\' : '/'),
  }
}

let injectedEnv: PlatformEnv | null = null

/** 注入平台实现；传 null 恢复默认探测。必须在 import defaultSetting 之前调用。 */
export function setPlatformEnv(env: PlatformEnv | null): void {
  injectedEnv = env
}

export function getPlatformEnv(): PlatformEnv {
  return injectedEnv ?? createDefaultEnv()
}
