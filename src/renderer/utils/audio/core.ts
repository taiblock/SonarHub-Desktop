// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分（graph.ts → core / curves / vinyl / coloring / tone / limiter / width）
/**
 * 音效链的公共底座：参数平滑 + 档位链的公共形状。
 *
 * 这一层只依赖 BaseAudioContext 的 AudioParam，不碰任何具体效果，
 * 所以离线探针和实时链可以共用同一份时间常数逻辑。
 */

/**
 * 把 AudioParam 从当前值平滑推到目标值。
 *
 * 直切（`.value = x`）在增益和滤波器上都会产生爆音，卷积干湿直切尤其明显：
 * 波形在切点上是阶跃，宽带能量瞬间铺满 → 「啪」一声。
 *
 * setTargetAtTime 的第三个参数是时间常数 τ 而不是总时长，3τ 时到 95%，
 * 所以传 dur 要除以 3。先 cancelScheduledValues 再锁住当前值，
 * 否则连续快速改参数时新旧两条包络会互相插队，表现为「改完往回弹一下」。
 */
export const rampParam = (ctx: BaseAudioContext, param: AudioParam, value: number, dur = 0.03) => {
  if (!Number.isFinite(value)) return
  const now = ctx.currentTime
  // 先读当前值再 cancel：cancelScheduledValues 之后读 .value 在部分实现里会跳回旧设定
  const from = param.value
  param.cancelScheduledValues(now)
  param.setValueAtTime(from, now)
  param.setTargetAtTime(value, now, Math.max(dur, 0.001) / 3)
}

/** 档位归一：所有效果把用户档位 0–100 换算成 0–1 后都过这里。 */
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * 所有「可调档位」效果共用的形状：输入口、输出口、写档位、读档位。
 *
 * 统一形状的用处不只是省代码 —— 播放器的音效链路是按数组遍历接线的，
 * 探针也能用同一段循环逐个测「amount=0 是否逐样本直通」，
 * 各写一套的话每加一个效果就得同步改两处判据。
 */
export interface AmountChain {
  input: GainNode
  output: GainNode
  setAmount: (amount: number) => void
  getAmount: () => number
}

export type VinylChain = AmountChain
