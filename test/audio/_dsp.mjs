/**
 * DSP 测试用的测量原语（不是产品代码）。
 *
 * 为什么不用第三方断言库/音频库：
 * 这里要测的是「曲线作用到信号上产生了什么谐波」这种物理量，
 * 断言目标是几个明确的数字（斜率、谐波比、电平差），
 * 自己算比引入一个陌生实现更可信 —— 引入的库算错了，测试反而会替它背书。
 */

/** 曲线采样点定义域 [−1, 1]，与 WaveShaper 的约定一致 */
export const domain = (i, len) => (i / (len - 1)) * 2 - 1

/**
 * 按 WaveShaper 的方式查表：输入夹到 [−1,1]，表内线性插值。
 *
 * 必须模拟插值而不是直接取整索引 —— 我们关心的是「连续信号经过这颗节点」
 * 的真实结果，取整会额外引入量化噪声，把谐波测量结果污染掉。
 */
export const lookup = (curve, x) => {
  const n = curve.length
  if (!Number.isFinite(x)) return 0
  const c = Math.min(1, Math.max(-1, x))
  const pos = ((c + 1) / 2) * (n - 1)
  const i0 = Math.floor(pos)
  const frac = pos - i0
  if (i0 >= n - 1) return curve[n - 1]
  return curve[i0] + (curve[i0 + 1] - curve[i0]) * frac
}

/** 单调性：波形整形曲线不该在局部往回走，否则输入增大而输出减小 = 折叠失真 */
export const isMonotonic = (curve) => {
  for (let i = 1; i < curve.length; i++) {
    if (curve[i] < curve[i - 1] - 1e-9) return false
  }
  return true
}

/** 中心差分求曲线在 x 处的斜率，用于验证「小信号增益是否为 1」 */
export const slopeAt = (curve, x, h = 1e-4) => (lookup(curve, x + h) - lookup(curve, x - h)) / (2 * h)

/**
 * 把曲线作用到单位正弦上，返回各次谐波的幅值（相对基频的比值）。
 *
 * f0 固定为 1 个周期 / N 点，所以第 k 次谐波正好落在 DFT 的第 k 个 bin 上，
 * 不需要窗函数。
 *
 * 返回 {基频幅值, harmonics: [2 次, 3 次, ...]} —— 用比值而不是绝对值，
 * 因为曲线的整体增益会随 amount 变化，绝对值无法跨档位比较。
 */
export const harmonicsOf = (curve, { n = 4096, count = 6 } = {}) => {
  const y = new Float64Array(n)
  for (let i = 0; i < n; i++) y[i] = lookup(curve, Math.sin((2 * Math.PI * i) / n))

  const mag = (k) => {
    let re = 0
    let im = 0
    for (let i = 0; i < n; i++) {
      const ang = (2 * Math.PI * k * i) / n
      re += y[i] * Math.cos(ang)
      im -= y[i] * Math.sin(ang)
    }
    return (2 * Math.sqrt(re * re + im * im)) / n
  }

  const fundamental = mag(1)
  const harmonics = []
  for (let k = 2; k <= count + 1; k++) harmonics.push(mag(k) / fundamental)
  return { fundamental, harmonics }
}

/** dB 换算，判据里写 dB 比写线性倍数好读 */
export const toDb = (ratio) => 20 * Math.log10(ratio)

/**
 * 造一个满足 AudioParam 接口的最小假件。
 *
 * 只实现被测代码真正用到的方法：value getter/setter、cancelScheduledValues、
 * setValueAtTime、setTargetAtTime。同时记录调用顺序 —— 顺序正是要测的东西。
 */
export const fakeParam = (initial = 0) => {
  const calls = []
  const state = { value: initial }
  return {
    calls,
    get value() { return state.value },
    // 直切只改值、不记录：被测代码不该用它
    set value(v) { state.value = v },
    cancelScheduledValues(t) { calls.push(['cancel', t]) },
    setValueAtTime(v, t) { calls.push(['set', v, t]); state.value = v },
    setTargetAtTime(v, t, tau) { calls.push(['target', v, t, tau]); state.value = v },
  }
}

/** 一个够用的假 AudioContext：只提供被测代码读取的 currentTime / sampleRate */
export const fakeCtx = (currentTime = 1, sampleRate = 48000) => ({ currentTime, sampleRate })
