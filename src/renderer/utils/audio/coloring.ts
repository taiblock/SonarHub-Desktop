// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分
/**
 * 音色修饰三件套：暖化 / 低频补偿 / 耳机串扰。
 *
 * 三者放在一起不是因为它们相似，而是因为它们**都是并联结构**，
 * 都踩过同一个坑：带延迟或带过采样的支路与干声相加会产生梳状滤波。
 * 写在一处，这个约束就不会在某次改动里被忘掉一半。
 */
import { clamp01, rampParam, type AmountChain } from './core'
import { makeIdentityCurve, makeRectifyCurve, makeWarmthCurve } from './curves'

/**
 * 暖化（磁带 / 电子管式并联饱和）。
 *
 *   input ─┬→ clean(恒等曲线，4x) ──────────────────────→ dry(1−0.72a) ─┐
 *          └→ shaper(暖化曲线) → dcBlock → tilt → wet(a) ────────────────┴→ output
 *
 * 四个细节各自有理由：
 *   · 并联而不是串联：串联要把整首歌推进非线性区才听得出谐波，而那样峰值会被压掉
 *     十几 dB；并联只往原信号上"叠"一层谐波，基频还完整地留在干声里，清晰度不受影响。
 *   · 干声也串一个**恒等曲线的 WaveShaper**：实测 Chrome 的 4x 过采样给这颗节点
 *     带来 192 个采样的固定延迟，干声若不补同样的延迟，两路相加就是梳状滤波
 *     （黑胶链第一版就栽在这上面）。串一颗恒等 shaper 让两路延迟严格对齐，
 *     比"按采样数补偿一个 DelayNode"可靠 —— 后者依赖浏览器实现细节。
 *   · dcBlock（12Hz 高通）：非对称曲线必然带直流，不滤会在后面每一级累加偏压。
 *   · tilt（8.5kHz 高架轻微下压）：谐波生成会把能量往上推，不压一点会显得"亮得刺"。
 */
export const createWarmth = (ctx: BaseAudioContext, initialAmount = 0): AmountChain => {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  dry.gain.value = 1
  wet.gain.value = 0

  // 与 shaper 同规格的恒等支路，只为了对齐延迟（见上）
  const clean = ctx.createWaveShaper()
  clean.oversample = '4x'
  clean.curve = makeIdentityCurve()

  const shaper = ctx.createWaveShaper()
  // 4x 过采样：暖化常和黑胶、低频补偿叠用，4x 的混叠残留更低，
  // 代价只是这一颗节点的 CPU，以及上面那次延迟对齐。
  shaper.oversample = '4x'
  shaper.curve = makeWarmthCurve(0)

  const dcBlock = ctx.createBiquadFilter()
  dcBlock.type = 'highpass'
  dcBlock.frequency.value = 12
  dcBlock.Q.value = 0.7

  const tilt = ctx.createBiquadFilter()
  tilt.type = 'highshelf'
  tilt.frequency.value = 8500
  tilt.gain.value = 0

  input.connect(clean)
  clean.connect(dry)
  dry.connect(output)
  input.connect(shaper)
  shaper.connect(dcBlock)
  dcBlock.connect(tilt)
  tilt.connect(wet)
  wet.connect(output)

  let amount = clamp01(initialAmount)
  const apply = (a: number) => {
    rampParam(ctx, dry.gain, 1 - 0.72 * a, 0.1)
    rampParam(ctx, wet.gain, a, 0.1)
    rampParam(ctx, tilt.gain, -1.2 * a, 0.1)
    shaper.curve = makeWarmthCurve(a)
  }
  dry.gain.value = 1 - 0.72 * amount
  wet.gain.value = amount
  tilt.gain.value = -1.2 * amount
  shaper.curve = makeWarmthCurve(amount)

  return {
    input,
    output,
    setAmount(a: number) {
      amount = clamp01(a)
      apply(amount)
    },
    getAmount: () => amount,
  }
}

/**
 * 低频补偿（给小喇叭补出"听得见的低音"）。
 *
 *   input ─┬──────────────────────────────────────────→ dry(1) ─┐
 *          └→ lp(140) → 整流 → hp(55) → lp(320) → wet(m) ──────┴→ output
 *
 * 原理见 makeRectifyCurve：不是把 60Hz 抬高（小喇叭抬也抬不出来，只会多耗功放余量、
 * 让中频互调失真变重），而是造出 60Hz 的 2 次谐波 120Hz —— 喇叭推得动，耳朵听成低音。
 *
 * 频段选择有讲究：整流后的谐波一路延伸到很高，如果只滤到 800Hz 就会把男声
 * 整整一段都复制一遍，听起来像"合唱团"。320Hz 上限保住了 40–160Hz 基频的谐波，
 * 又不碰人声主体。
 */
export const createBassEnhancer = (ctx: BaseAudioContext, initialAmount = 0): AmountChain => {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const dry = ctx.createGain()
  const wet = ctx.createGain()
  dry.gain.value = 1
  wet.gain.value = 0

  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 140
  lp.Q.value = 0.7

  const rectify = ctx.createWaveShaper()
  rectify.curve = makeRectifyCurve()
  // 整流支路与干声并联，理由同黑胶 drive：过采样会带 128/192 采样的延迟，
  // 并联相加就变成梳状滤波。输入已被 140Hz 低通掐到只剩低频，不需要过采样。
  rectify.oversample = 'none'

  const dcBlock = ctx.createBiquadFilter()
  dcBlock.type = 'highpass'
  dcBlock.frequency.value = 55
  dcBlock.Q.value = 0.7

  const bandLimit = ctx.createBiquadFilter()
  bandLimit.type = 'lowpass'
  bandLimit.frequency.value = 320
  bandLimit.Q.value = 0.7

  input.connect(dry)
  dry.connect(output)
  input.connect(lp)
  lp.connect(rectify)
  rectify.connect(dcBlock)
  dcBlock.connect(bandLimit)
  bandLimit.connect(wet)
  wet.connect(output)

  let amount = clamp01(initialAmount)
  const apply = (a: number) => { rampParam(ctx, wet.gain, a * 0.55, 0.12) }
  wet.gain.value = amount * 0.55

  return {
    input,
    output,
    setAmount(a: number) {
      amount = clamp01(a)
      apply(amount)
    },
    getAmount: () => amount,
  }
}

/**
 * 耳机串扰（crossfeed）。
 *
 * 耳机把左右声道完全隔离，这跟真人听音箱时「左耳也能听到右喇叭」的物理事实不符，
 * 长时间听会有两个后果：声场卡在颅内、两耳各自疲劳。经典解法（Bauer）是给对侧
 * 送一路「延迟 0.2–0.3ms + 低频为主」的串音：
 *
 *   L ─┬───────────────────────→ out L
 *      └→ delay(0.28ms) → lp(700) → ×m ─→ out R
 *   R ─┬───────────────────────→ out R
 *      └→ delay(0.28ms) → lp(700) → ×m ─→ out L
 *
 * 延迟是为了对齐双耳时间差（ITD）；700Hz 低通是因为人耳定位主要靠低频相位差，
 * 高频串扰会直接把声场"糊成一团"（这也是最简单的"交叉馈送"听起来闷的原因）。
 *
 * 只对耳机有意义，接音箱时这一档必须关：音箱本来就有串音，再叠一层会过分缩窄声场。
 */
export const createCrossfeed = (ctx: BaseAudioContext, initialAmount = 0): AmountChain => {
  const input = ctx.createGain()
  const output = ctx.createGain()
  // 旁路门：矩阵会把多声道源塌成立体声（splitter 只有两个口）。
  // 关着的时候必须整条绕过，否则 5.1 / HDMI 多声道输出的后环绕会被静默丢掉 ——
  // 这跟 widthMatrix 在 w=1 时走旁路是同一个理由。
  const bypass = ctx.createGain()
  const wet = ctx.createGain()
  bypass.gain.value = 1
  wet.gain.value = 0

  const splitter = ctx.createChannelSplitter(2)
  const merger = ctx.createChannelMerger(2)

  const toOutL = ctx.createGain()
  const toOutR = ctx.createGain()
  toOutL.gain.value = 1
  toOutR.gain.value = 1

  const crossLR = ctx.createDelay(0.01)
  const crossRL = ctx.createDelay(0.01)
  crossLR.delayTime.value = 0.00028
  crossRL.delayTime.value = 0.00028
  const lpLR = ctx.createBiquadFilter()
  const lpRL = ctx.createBiquadFilter()
  for (const f of [lpLR, lpRL]) {
    f.type = 'lowpass'
    f.frequency.value = 700
    f.Q.value = 0.5
  }
  const gainLR = ctx.createGain()
  const gainRL = ctx.createGain()
  gainLR.gain.value = 0
  gainRL.gain.value = 0

  input.connect(bypass)
  bypass.connect(output)
  input.connect(splitter)
  splitter.connect(toOutL, 0)
  splitter.connect(toOutR, 1)
  splitter.connect(crossLR, 0)
  splitter.connect(crossRL, 1)
  crossLR.connect(lpLR)
  lpLR.connect(gainLR)
  gainLR.connect(merger, 0, 1)
  crossRL.connect(lpRL)
  lpRL.connect(gainRL)
  gainRL.connect(merger, 0, 0)
  toOutL.connect(merger, 0, 0)
  toOutR.connect(merger, 0, 1)
  merger.connect(wet)
  wet.connect(output)

  let amount = clamp01(initialAmount)
  // 0.32 是 Bauer 串扰的常用量级（约 −10dB）：再高声场会明显收窄成"收音机"，
  // 再低听不出区别。整体电平的变化由链路末端的限幅器兜住。
  const apply = (a: number) => {
    const on = a > 0.001
    rampParam(ctx, gainLR.gain, a * 0.32, 0.1)
    rampParam(ctx, gainRL.gain, a * 0.32, 0.1)
    rampParam(ctx, bypass.gain, on ? 0 : 1, 0.1)
    rampParam(ctx, wet.gain, on ? 1 : 0, 0.1)
  }
  const on0 = amount > 0.001
  gainLR.gain.value = amount * 0.32
  gainRL.gain.value = amount * 0.32
  bypass.gain.value = on0 ? 0 : 1
  wet.gain.value = on0 ? 1 : 0

  return {
    input,
    output,
    setAmount(a: number) {
      amount = clamp01(a)
      apply(amount)
    },
    getAmount: () => amount,
  }
}
