// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分
/**
 * 黑胶链（P45 重做的版本，原样迁出）。
 */
import { clamp01, rampParam, type VinylChain } from './core'
import { makeVinylCurve } from './curves'

/**
 * 生成 3 秒立体声黑胶底噪：常数嘶声 + 稀疏爆点。
 *
 * 全部代码算，不占安装包。用固定种子的线性同余，保证每次重建都是同一份波形 ——
 * 否则探针每次测到的噪声底都不一样，判据就没有意义。
 *
 * 幅度定得比「听起来刚好」小一档：最终还有 noiseGain 和音量推子两道。
 */
const makeVinylNoise = (ctx: BaseAudioContext) => {
  const rate = ctx.sampleRate
  const len = Math.round(rate * 3)
  const buf = ctx.createBuffer(2, len, rate)
  let seed = 0x2f6b1a
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) data[i] = (rnd() * 2 - 1) * 0.02
    // 爆点单独一遍：如果和嘶声挤在同一个循环里，先写入的爆点会被后面的嘶声覆盖
    for (let i = 0; i < len; i++) {
      if (rnd() >= 0.0007) continue
      const amp = (rnd() * 2 - 1) * 0.35
      for (let j = 0; j < 64 && i + j < len; j++) data[i + j] += amp * Math.exp(-j / 9)
    }
  }
  return buf
}

/**
 * 黑胶链（P45 重做）。
 *
 * 旧实现（P36–P44）的三处硬伤，都是由「湿声 100% 顶掉干声」这一个决定连锁产生的：
 *
 *   ① 高频全丢 —— 湿声要经过 6kHz 低通，而 amount>0 时 wet=1、bypass=0，
 *      于是整首歌的 6kHz 以上直接消失。听起来「闷、糊、像隔了层被子」，
 *      这不是"黑胶味"，这是把文件降采样到 12k。
 *   ② 抖动量级失控 —— wow 深度 0.0032·a²（a=1 时 3.2ms）在 0.7Hz 上换算成
 *      音高偏差约 ±24 音分，真实唱机是 3–10 音分。听起来是"走音的磁带"。
 *
 * 新结构（干声永不消失）：
 *
 *   input ─┬──────────────────────────→ dry(1−a) ────────┐
 *          └→ hp45 → lp11k → drive → wet(a) ──────────┴→ sum → wowDelay → output
 *   noise(loop) → bandpass(2.6k) → noiseGain ───────────────────────┘
 *
 * 两个关键决定：
 *
 * · 低通放 11kHz 而不是 6kHz：黑胶的"暖"主要来自中低频的轻微压缩与偶次谐波，
 *   6k 以上只是唱针沙沙声（已经由底噪负责）。放到 11k 保住齿音与空气感。
 *
 * · wow/flutter 的延迟线放在**并联混合之后**、串在总线里，不放在湿声支路。
 *   这不是随手一摆 —— 干声与「延迟若干毫秒的湿声」相加必然产生梳状滤波
 *   （谷点按 1/延迟 的间隔排布），P45 第一版就是这么踩的：实测 120Hz 掉 11dB、
 *   1kHz 掉 2.8dB、整体电平掉 4.1dB，中低频像被啃掉一块。
 *   串在总线上则整段一起抖，没有相干叠加，也就没有梳状滤波；
 *   真实唱机本来就是整张唱片一起抖的。基延迟取 3a 毫秒，a=0 时归零 → 仍是精确直通。
 *
 * amount=0 时 wet=0、dry=1、wowDelay 延迟为 0，整条与没插这个节点逐样本一致。
 */
export const createVinyl = (ctx: BaseAudioContext, initialAmount = 0): VinylChain => {
  const input = ctx.createGain()
  const output = ctx.createGain()
  // 干湿汇合点。放在延迟线之前：延迟吃的是混合后的整段信号，见上面第二个决定。
  const sum = ctx.createGain()

  const dry = ctx.createGain()
  const wet = ctx.createGain()
  dry.gain.value = 1
  wet.gain.value = 0

  const highpass = ctx.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 45
  highpass.Q.value = 0.7

  const lowpass = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.frequency.value = 11000
  lowpass.Q.value = 0.5

  // 抖动：延迟时间由「基值 + 两个 LFO」共同决定。
  // 0.9Hz 是唱片转速的低频起伏（wow），6.8Hz 是唱针/压盘的细颤（flutter）。
  // 深度系数比旧版小一个量级：见上面 ②。
  const wowDelay = ctx.createDelay(0.05)
  wowDelay.delayTime.value = 0
  const wowDepth = ctx.createGain()
  const flutterDepth = ctx.createGain()
  wowDepth.gain.value = 0
  flutterDepth.gain.value = 0
  const wowLfo = ctx.createOscillator()
  wowLfo.frequency.value = 0.9
  const flutterLfo = ctx.createOscillator()
  flutterLfo.frequency.value = 6.8
  wowLfo.connect(wowDepth)
  flutterLfo.connect(flutterDepth)
  wowDepth.connect(wowDelay.delayTime)
  flutterDepth.connect(wowDelay.delayTime)
  wowLfo.start()
  flutterLfo.start()

  const noise = ctx.createBufferSource()
  noise.buffer = makeVinylNoise(ctx)
  noise.loop = true
  const noiseBand = ctx.createBiquadFilter()
  noiseBand.type = 'bandpass'
  noiseBand.frequency.value = 2600
  noiseBand.Q.value = 0.5
  const noiseGain = ctx.createGain()
  noiseGain.gain.value = 0
  noise.connect(noiseBand)
  noiseBand.connect(noiseGain)
  // 底噪接在延迟之后：唱片底噪不该跟着音高一起抖，而且它必须绕开梳状滤波那一段
  noiseGain.connect(output)
  noise.start()

  input.connect(dry)
  dry.connect(sum)
  input.connect(highpass)
  highpass.connect(lowpass)

  // 饱和只作用于湿声支路。曲线斜率归一到 1，所以干湿相加时电平是稳的，
  // 不需要旧版那个事后补偿 gain。
  //
  // oversample 必须是 'none'：实测 Chrome 的 2x 过采样会给 WaveShaper 带来
  // **128 个采样**的固有延迟（4x 是 192），而这条支路要和零延迟的干声相加 ——
  // 128 采样 = 2.7ms，等于在干湿之间插了一级梳状滤波（实测第一个谷点落在 8kHz，
  // 掉 15dB，整体电平掉 3.6dB）。前置低通已把 11kHz 以上滤掉大半，
  // 这里不做过采样带来的混叠产物落在 15kHz 一带且电平极低，听不出来。
  const drive = ctx.createWaveShaper()
  drive.oversample = 'none'
  drive.curve = makeVinylCurve(0)
  lowpass.connect(drive)
  drive.connect(wet)
  wet.connect(sum)
  sum.connect(wowDelay)
  wowDelay.connect(output)

  let amount = clamp01(initialAmount)

  const dryLevel = (a: number) => 1 - a
  const apply = (a: number) => {
    const on = a > 0.001
    rampParam(ctx, dry.gain, dryLevel(a), 0.12)
    rampParam(ctx, wet.gain, on ? a : 0, 0.12)
    // 平方映射：小档位几乎不抖，大档位才明显。
    // 0.0011s（a=1）在 0.9Hz 上约 ±10 音分，落在真唱机的量级里。
    rampParam(ctx, wowDepth.gain, 0.0011 * a * a, 0.2)
    rampParam(ctx, flutterDepth.gain, 0.00004 * a * a, 0.2)
    rampParam(ctx, wowDelay.delayTime, 0.003 * a, 0.2)
    rampParam(ctx, noiseGain.gain, on ? 0.5 * Math.pow(a, 1.4) : 0, 0.2)
    drive.curve = makeVinylCurve(a)
  }

  // 建图时直接落位，理由同宽度矩阵：探针要在 t=0 拿到确定值
  const on0 = amount > 0.001
  dry.gain.value = dryLevel(amount)
  wet.gain.value = on0 ? amount : 0
  wowDepth.gain.value = 0.0011 * amount * amount
  flutterDepth.gain.value = 0.00004 * amount * amount
  wowDelay.delayTime.value = 0.003 * amount
  noiseGain.gain.value = on0 ? 0.5 * Math.pow(amount, 1.4) : 0
  drive.curve = makeVinylCurve(amount)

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
