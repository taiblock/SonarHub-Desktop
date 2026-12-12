// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分
/**
 * 声场宽度矩阵：中侧（M/S）加宽。
 *
 * 这个节点有一个必须靠调用方配合的约束：单声道源会被压到左声道，
 * 所以 w=1 时调用方要走旁路，不要让它进矩阵。
 */
import { rampParam } from './core'

/** 声场宽度矩阵的取值范围。设置里存 0–20 的整数，除 10 得到 0–2。 */
export const clampWidth = (w: number) => Math.min(2, Math.max(0, w))

/**
 * 中侧（M/S）加宽的系数，纯数学参考系。
 *
 * L' = direct·L + cross·R，R' = cross·L + direct·R
 * w=0 → 0.5 / 0.5，左右完全一样（单声道）
 * w=1 → 1 / 0，原样
 * w=2 → 1.5 / −0.5，侧信号加倍
 *
 * 实时链不用这两个系数（它走的是 M±w·S 的节点结构，少 2 个乘法器），
 * 但探针要用它算期望值再跟实测输出比对。
 */
export const widthDirectCross = (w: number) => {
  const width = clampWidth(w)
  return { direct: (1 + width) / 2, cross: (1 - width) / 2 }
}

export interface WidthMatrix {
  input: ChannelSplitterNode
  output: ChannelMergerNode
  /** 设置侧信号权重。0 = 单声道，1 = 原样，2 = 加倍 */
  setWidth: (w: number) => void
  /** 当前侧信号权重，便于探针读回 */
  getWidth: () => number
}

/**
 * 中侧加宽矩阵：
 *
 *   splitter ──(L·.5)──┐
 *              (R·.5)──┴→ mid  ─────────────→ merger[0]、merger[1]
 *              (L·.5)──┐
 *              (R·−.5)─┴→ side·w ─┬──────────→ merger[0]
 *                                  └→ ×(−1) ──→ merger[1]
 *
 * 展开就是 L' = (L+R)/2 + w(L−R)/2、R' = (L+R)/2 − w(L−R)/2，
 * w=1 时精确还原 L、R（立体声源逐样本等于输入）。
 *
 * 已知限制：源是单声道时 splitter 的 1 号口没有信号，w≠1 会把声音压到左声道。
 * 因此调用方在 w=1 时走旁路（见 player/index.ts 的 widthBypassGain），
 * 只有用户主动开宽度才进这个矩阵；音乐文件里单声道素材极少，不为此加 upmix 分支。
 */
export const createWidthMatrix = (ctx: BaseAudioContext, initialWidth = 1): WidthMatrix => {
  const splitter = ctx.createChannelSplitter(2)
  const merger = ctx.createChannelMerger(2)

  const toMidL = ctx.createGain()
  const toMidR = ctx.createGain()
  const toSideL = ctx.createGain()
  const toSideR = ctx.createGain()
  toMidL.gain.value = 0.5
  toMidR.gain.value = 0.5
  toSideL.gain.value = 0.5
  toSideR.gain.value = -0.5

  const mid = ctx.createGain()
  const side = ctx.createGain()
  const sideInvert = ctx.createGain()
  sideInvert.gain.value = -1

  splitter.connect(toMidL, 0)
  splitter.connect(toMidR, 1)
  splitter.connect(toSideL, 0)
  splitter.connect(toSideR, 1)
  toMidL.connect(mid)
  toMidR.connect(mid)
  toSideL.connect(side)
  toSideR.connect(side)

  // merger 的同一个 input 接多条线会自动求和 —— 这里靠的就是这个行为把 M 与 w·S 加起来
  mid.connect(merger, 0, 0)
  side.connect(merger, 0, 0)
  mid.connect(merger, 0, 1)
  side.connect(sideInvert)
  sideInvert.connect(merger, 0, 1)

  let width = clampWidth(initialWidth)
  // 建图时直接落位，不走包络：离线探针要在 t=0 就拿到确定权重，
  // 而 80ms 的 setTargetAtTime 会让前 80ms 的样本永远对不上理论值。
  side.gain.value = width
  return {
    input: splitter,
    output: merger,
    setWidth(w: number) {
      width = clampWidth(w)
      rampParam(ctx, side.gain, width, 0.08)
    },
    getWidth: () => width,
  }
}
