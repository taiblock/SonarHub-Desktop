// Modified by 音枢 Sonar Hub on 2026-11-24
// P45 · 音效引擎重做（2026-11-26）
// P47 · 拆分为七个语义模块，本文件退化为统一出口
/**
 * 音效链的公共图元件（统一出口）。
 *
 * 为什么这些函数当初独立于 plugins/player/index.ts：
 * 播放器的图只能在真实 AudioContext 里跑一次，探针拿 OfflineAudioContext 没法复用，
 * 判据就只能「另写一份等价实现去测自己」——那是永远绿的假门禁（历史教训）。
 * 这里每个函数都是纯图构造 / 纯数学，实时链与离线探针跑的是同一份代码。
 *
 * 为什么又要在 P47 拆开：
 * 一个 883 行的文件里混着「纯数学（可单测）」和「建图（要 WebAudio）」两类代码，
 * 于是想给曲线写最便宜的那层断言，也得先把整个 WebAudio 环境搬起来 ——
 * 结果就是干脆不写。拆开之后 curves.ts 是零依赖纯函数，`node --test` 直接能跑；
 * 建图部分才是真正的集成测试，用 OfflineAudioContext 量。
 *
 * 文件对应关系：
 *   core.ts      参数平滑（rampParam）、clamp01、AmountChain 公共形状
 *   curves.ts    WaveShaper 曲线，**纯数学无 WebAudio 依赖**
 *   vinyl.ts     黑胶链（底噪生成 + 抖动 + 并联饱和）
 *   coloring.ts  暖化 / 低频补偿 / 耳机串扰（三个并联结构）
 *   tone.ts      机型校准档案、设备名识别、四段校准级
 *   limiter.ts   末端限幅器
 *   width.ts     声场宽度矩阵、宽度系数参考系
 *
 * 本文件只做 re-export：外部 import 路径与导出名一个字都没变。
 * 新增效果时请直接加在对应子模块，不要再往这里堆实现。
 */

export { rampParam, clamp01, type AmountChain, type VinylChain } from './core'

export {
  makeDriveCurve,
  driveCompensation,
  makeVinylCurve,
  makeWarmthCurve,
  warmthCompensation,
  makeRectifyCurve,
  makeIdentityCurve,
} from './curves'

export { createVinyl } from './vinyl'

export { createWarmth, createBassEnhancer, createCrossfeed } from './coloring'

export {
  type ToneProfile,
  TONE_PROFILES,
  detectToneProfile,
  createToneStage,
} from './tone'

export { createLimiter } from './limiter'

export { clampWidth, widthDirectCross, type WidthMatrix, createWidthMatrix } from './width'
