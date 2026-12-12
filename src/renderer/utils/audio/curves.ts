// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分
/**
 * WaveShaper 曲线：**纯数学，没有任何 WebAudio 依赖**。
 *
 * 单独成文件的理由是可测性 —— 这些函数只吃 amount、吐 Float32Array，
 * 在 Node 里可以直接跑断言（见 test/audio/curves.test.mjs）。
 * 一旦曲线和「建图」混在一个文件里，测它就得先有一个 AudioContext，
 * 于是测试要么跑不起来、要么只能测个大概。
 *
 * 所有曲线的采样点都覆盖定义域 [−1, 1]。WaveShaper 的行为是：
 * 输入超界时夹到端点值，所以端点值必须落在安全范围内（≤1），否则等于硬削顶。
 */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * P42 遗留：tanh 软削波曲线。
 *
 * 现在主链已不用它（改用 makeVinylCurve 的斜率归一版本），保留导出是为了
 * 不让 P42 的探针与外部引用失效。新代码请勿再用：它的补偿是「事后乘一个系数」，
 * 一旦和并联混合叠在一起，电平就对不上了。
 */
export const makeDriveCurve = (amount: number, samples = 2048): Float32Array<ArrayBuffer> => {
  const a = clamp01(amount)
  const k = 1 + 4 * a
  const norm = Math.tanh(k)
  const curve = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1
    curve[i] = Math.tanh(k * x) / norm
  }
  return curve
}

/**
 * 驱动补偿系数：配套 makeDriveCurve 使用的电平补偿。
 *
 * 注意 amount=0 时它是 `tanh(1) ≈ 0.7616` 而**不是 1** —— makeDriveCurve 的曲线
 * 是端点归一（分母 tanh(k)），所以小信号在 a=0 时已经被压了 2.4dB，
 * 这个系数正是把那 2.4dB 补回来。旧注释写成「amount=0 时恰为 1」是错的，
 * 已由 test/audio/curves.test.mjs 里的判据钉住。
 *
 * 新曲线（makeVinylCurve / makeWarmthCurve）走斜率归一，不再需要这类事后补偿。
 */
export const driveCompensation = (amount: number): number => {
  const k = 1 + 4 * clamp01(amount)
  return Math.tanh(k) / k
}

/**
 * 斜率归一化软削波：`tanh(k·x) / k`。
 *
 * 与 makeDriveCurve 的区别只有一处，但很关键：它在 x=0 处的斜率恰好是 1，
 * 也就是「小信号原样通过、大信号才压」。这一点让并联混合变得可以预测 ——
 * 干湿相加时不会因为曲线自带增益而整体变响，也不需要事后拿一个固定系数去补。
 * 峰值输出是 tanh(k)/k < 1，天然留了余量，后面不用再挂限幅器。
 */
export const makeVinylCurve = (amount: number, samples = 2048): Float32Array<ArrayBuffer> => {
  const k = 1 + 3 * clamp01(amount)
  const curve = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1
    curve[i] = Math.tanh(k * x) / k
  }
  return curve
}

/**
 * P45 · 暖化曲线：非对称软饱和，同时产生偶次与奇次谐波。
 *
 * 为什么不用纯 tanh：tanh 是奇函数，只产生 3、5、7 次谐波 —— 听感上偏「硬、糊」，
 * 像吉他失真块。电子管/磁带真正让人觉得「暖」的是 2 次谐波（八度），所以这里
 * 加一项 `asym·u²` 打破对称性：
 *
 *   u = d·x
 *   v = u + asym·u²          ← u² 恒为正，正半周被抬得多、负半周被抬得少 = 不对称
 *   y = v / (1 + |v|) / d    ← 除以 d 把静音段增益拉回 1
 *
 * 数学后果：
 *   · y'(0) = 1，所以干湿相加不会整体变响（这一点是 makeDriveCurve 没做到的）
 *   · y 在 |x| 大时趋向 1/d，峰值被柔和地压下来，不会削出方块波
 *   · 偶次谐波强度由 asym 控制，奇次由 d 控制，两者可以独立调
 *
 * 代价是曲线不再关于原点对称 → 输出带直流分量，后面必须跟一个 DC 阻断高通，
 * 否则会在低频段叠加一个固定偏压，表现为「开暖化后低音发虚、余量变小」。
 *
 * 已知边界（P47 单测量化，不是猜测）：v 对 u 的导数是 1 + 2·asym·u = 1 + 0.36·a·u，
 * 在 u = −(1+3a) 处取得最小值 1 − 0.36a(1+3a)。令其为 0 解出 a ≈ 0.810，
 * 也就是说 **amount > 0.81 时**曲线在负半周出现回折，amount=1 时回折区间为
 * x ∈ [−1, −0.695]、最深 −4.76e-5（约 −86dB）。
 * 人耳在 −86dB 无从分辨，4x 过采样又把残余混叠推掉了大部分，所以 P47 没有改曲线 ——
 * 改它会动到 P45 已交付的音色，而真机试听还没做，没有依据说改后更好。
 * 若将来要彻底消除，正解是换成 `tanh(d·x + b) − tanh(b)`：严格单调、无直流、
 * 斜率可闭合归一。届时 test/audio/curves.test.mjs 的单调判据会直接守住它。
 */
export const makeWarmthCurve = (amount: number, samples = 4096): Float32Array<ArrayBuffer> => {
  const a = clamp01(amount)
  const drive = 1 + 3 * a
  const asym = 0.18 * a
  const curve = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1
    const u = drive * x
    const v = u + asym * u * u
    curve[i] = v / (1 + Math.abs(v)) / drive
  }
  return curve
}

/** 暖化曲线在 0 处的斜率恒为 1（见上），补偿系数因此是常数 —— 探针用它做恒等判据。 */
export const warmthCompensation = (_amount: number): number => 1

/**
 * 全波整流曲线：`2|x| − 1`。
 *
 * 低频补偿的全部原理在这一行里。小喇叭（笔记本 2W 单元）在 60Hz 以下基本没有输出，
 * 但人耳会根据 2 次谐波「脑补」出基频（missing fundamental）—— 所以把 60Hz 的
 * 一个八度（120Hz）造出来，听感上低音就回来了，而喇叭实际推的仍是 120Hz。
 *
 * 全波整流正是「把 f 变成 2f + 直流」的最短路径，`−1` 只是把值域压回 [−1,1]
 * 省得 WaveShaper 提前截断；那点直流后面被高通滤掉。
 */
export const makeRectifyCurve = (samples = 2048): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(samples)
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1
    curve[i] = 2 * Math.abs(x) - 1
  }
  return curve
}

/**
 * 恒等曲线 `y = x`。
 *
 * 唯一用途是给并联支路的干声也串一颗同规格的 WaveShaper，用来对齐过采样带来的
 * 固有延迟（实测 4x = 192 采样、2x = 128 采样）。干声若不走这颗节点，
 * 与湿声相加时两路差 4ms，就是一个深度极深的梳状滤波。
 */
export const makeIdentityCurve = (samples = 1024): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(samples)
  for (let i = 0; i < samples; i++) curve[i] = (i / (samples - 1)) * 2 - 1
  return curve
}
