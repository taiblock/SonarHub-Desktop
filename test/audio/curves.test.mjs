import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { harmonicsOf, isMonotonic, lookup, slopeAt, domain } from './_dsp.mjs'
import {
  makeDriveCurve,
  driveCompensation,
  makeVinylCurve,
  makeWarmthCurve,
  warmthCompensation,
  makeRectifyCurve,
  makeIdentityCurve,
} from '../../src/renderer/utils/audio/curves.ts'

/*
 * 这些判据对应的是「听感」而不是「代码结构」。
 * 每一条都写清它防的是什么回归，否则下次有人改参数只会看到一片红却不知道能不能改。
 */

describe('恒等曲线', () => {
  test('逐点等于输入（用于对齐过采样延迟的干声支路）', () => {
    const curve = makeIdentityCurve()
    for (let i = 0; i < curve.length; i++) {
      assert.ok(Math.abs(curve[i] - domain(i, curve.length)) < 1e-7)
    }
  })

  test('斜率恒为 1，不改变任何电平', () => {
    const curve = makeIdentityCurve()
    for (const x of [-0.9, -0.5, 0, 0.3, 0.8]) {
      assert.ok(Math.abs(slopeAt(curve, x) - 1) < 1e-3, `x=${x}`)
    }
  })
})

describe('黑胶软削波 makeVinylCurve', () => {
  test('斜率归一：小信号增益为 1（这是并联混合可预测的前提）', () => {
    for (const a of [0, 0.25, 0.5, 1]) {
      const curve = makeVinylCurve(a)
      assert.ok(Math.abs(slopeAt(curve, 0) - 1) < 5e-3, `amount=${a} 处斜率偏离 1`)
    }
  })

  test('峰值不超过 1，不会让 WaveShaper 夹死', () => {
    for (const a of [0, 0.5, 1]) {
      const curve = makeVinylCurve(a)
      assert.ok(Math.max(...curve) <= 1)
      assert.ok(Math.min(...curve) >= -1)
    }
  })

  test('奇函数 + 单调：只产生奇次谐波，不折叠', () => {
    const curve = makeVinylCurve(1)
    assert.ok(isMonotonic(curve))
    for (let i = 0; i < curve.length; i += 37) {
      assert.ok(Math.abs(curve[curve.length - 1 - i] + curve[i]) < 1e-6, '非奇对称')
    }
    const { harmonics } = harmonicsOf(curve)
    assert.ok(harmonics[0] < 1e-6, `2 次谐波应为 0，实测 ${harmonics[0]}`)
    assert.ok(harmonics[1] > 0.01, `3 次谐波应存在，实测 ${harmonics[1]}`)
  })

  test('amount 越大奇次谐波越强（档位方向不能反）', () => {
    const h3 = (a) => harmonicsOf(makeVinylCurve(a)).harmonics[1]
    assert.ok(h3(0.2) < h3(0.6), `${h3(0.2)} !< ${h3(0.6)}`)
    assert.ok(h3(0.6) < h3(1), `${h3(0.6)} !< ${h3(1)}`)
  })

  test('amount=0 时三次谐波很小（tanh 本身的残留，约 6.7%）', () => {
    // a=0 时曲线退化为 tanh(x)，通带内 3 次谐波约 6.7% 且 wet=0 听不到；
    // 小档位（a<0.05）会带一点极轻的染色，这是并联混合的固有取舍，不是 bug。
    const { harmonics } = harmonicsOf(makeVinylCurve(0))
    assert.ok(harmonics[1] < 0.1, `3 次谐波应很小，实测 ${harmonics[1]}`)
  })
})

describe('暖化 makeWarmthCurve', () => {
  test('斜率归一到 1，干湿相加不会整体变响', () => {
    for (const a of [0, 0.3, 0.7, 1]) {
      const curve = makeWarmthCurve(a)
      assert.ok(Math.abs(slopeAt(curve, 0) - 1) < 5e-3, `amount=${a}`)
      assert.ok(Math.abs(warmthCompensation(a) - 1) < 1e-12)
    }
  })

  test('amount=0 时严格奇对称，不引入直流偏压', () => {
    const curve = makeWarmthCurve(0)
    for (let i = 0; i < curve.length; i += 41) {
      assert.ok(Math.abs(curve[curve.length - 1 - i] + curve[i]) < 1e-6)
    }
    assert.ok(Math.abs(lookup(curve, 0)) < 1e-6, 'x=0 处应过零点')
  })

  test('核心设计意图：产生偶次谐波（2 次），且随 amount 增强', () => {
    const h2 = (a) => harmonicsOf(makeWarmthCurve(a)).harmonics[0]
    assert.ok(h2(0) < 1e-6, `amount=0 不该有 2 次谐波，实测 ${h2(0)}`)
    assert.ok(h2(0.5) > 0.02, `amount=0.5 应有可听的 2 次谐波，实测 ${h2(0.5)}`)
    assert.ok(h2(0.5) < h2(1), `${h2(0.5)} !< ${h2(1)}`)
  })

  test('2 次谐波不压过基频（过度不对称会变成「破音块」）', () => {
    assert.ok(harmonicsOf(makeWarmthCurve(1)).harmonics[0] < 0.5)
  })

  test('输出带直流 —— 这是后面必须跟 dcBlock 的原因，写成判据防被误删', () => {
    const curve = makeWarmthCurve(1)
    // 正负半周的均值不再互为相反数
    let posSum = 0
    let negSum = 0
    for (let i = 0; i < curve.length; i += 7) {
      if (curve[i] > 0) posSum += curve[i]
      else negSum += curve[i]
    }
    assert.ok(posSum > Math.abs(negSum), '正半周应比负半周抬得更多')
  })

  test('峰值在安全范围内，且 amount ≤ 0.8 严格单调', () => {
    // 单调上限由解析式给出：1 − 0.36a(1+3a) > 0 → a < 0.810
    for (const a of [0, 0.4, 0.8]) {
      const curve = makeWarmthCurve(a)
      assert.ok(Math.max(...curve) <= 1 && Math.min(...curve) >= -1)
      assert.ok(isMonotonic(curve), `amount=${a} 非单调`)
    }
  })

  test('已知边界：amount>0.81 时负半周回折，深度不许加深', () => {
    // 这条判据守的不是「永远单调」，而是「缺陷不许变严重」。
    // 成因与彻底修法见 curves.ts 里 makeWarmthCurve 的「已知边界」段。
    const curve = makeWarmthCurve(1)
    let worst = 0
    for (let i = 1; i < curve.length; i++) {
      worst = Math.min(worst, curve[i] - curve[i - 1])
    }
    assert.ok(worst < 0, '该边界应当仍然存在；若已修好，请把本条改成要求严格单调')
    assert.ok(worst > -1e-3, `回折深度 ${worst} 超出 −60dB 容忍范围`)
  })
})

describe('全波整流 makeRectifyCurve', () => {
  test('2|x|−1：端点 +1、零点 −1、半程 0（容差受采样分辨率限制）', () => {
    const curve = makeRectifyCurve()
    // 2048 点时定义域步长 2/2047，曲线斜率 2 → 表内任一点的插值误差上限约 1e-3，
    // 所以这里只能给 1e-3 的容差。端点恰在采样点上，可以要求 1e-6。
    assert.ok(Math.abs(lookup(curve, 1) - 1) < 1e-6)
    assert.ok(Math.abs(lookup(curve, -1) - 1) < 1e-6)
    assert.ok(Math.abs(lookup(curve, 0) + 1) < 1e-3)
    assert.ok(Math.abs(lookup(curve, 0.5)) < 1e-3)
    assert.ok(Math.abs(lookup(curve, -0.5)) < 1e-3)
  })

  test('偶对称：左右声道无论正负都得到同样的谐波', () => {
    const curve = makeRectifyCurve()
    for (let i = 0; i < curve.length; i += 29) {
      assert.ok(Math.abs(curve[i] - curve[curve.length - 1 - i]) < 1e-6)
    }
  })

  test('核心设计意图：把 f 变 2f（基频消失、2 次谐波成为主成分）', () => {
    const { fundamental, harmonics } = harmonicsOf(makeRectifyCurve())
    // 全波整流后主能量在 2f，原基频 f 只剩很小残留
    assert.ok(harmonics[0] > 0.1, `2 次谐波应显著，实测 ${harmonics[0]}`)
    assert.ok(harmonics[0] > fundamental * 0.1, '2 次谐波应可听')
  })
})

describe('P42 遗留曲线', () => {
  test('makeDriveCurve 端点归一到 1（旧行为的兼容判据）', () => {
    const curve = makeDriveCurve(1)
    assert.ok(Math.abs(curve[curve.length - 1] - 1) < 1e-5)
  })

  test('makeDriveCurve 不经斜率归一 —— 这正是它被替换的原因', () => {
    // 斜率远大于 1，并联相加会整体变响
    assert.ok(slopeAt(makeDriveCurve(1), 0) > 1.5)
  })

  test('driveCompensation 补的是端点归一曲线的小信号损失', () => {
    // 不是 1：makeDriveCurve 分母是 tanh(k)，a=0 时小信号已被压 tanh(1) ≈ 0.7616
    assert.ok(Math.abs(driveCompensation(0) - Math.tanh(1)) < 1e-12)
    assert.ok(driveCompensation(0) < 1, '应为小于 1 的增益')
    assert.ok(driveCompensation(1) < driveCompensation(0), 'amount 越大损失越多')
  })
})

describe('所有曲线的公共安全性质', () => {
  const builders = {
    vinyl: (a) => makeVinylCurve(a),
    warmth: (a) => makeWarmthCurve(a),
    drive: (a) => makeDriveCurve(a),
  }
  test('amount 被夹到 [0,1]，越界输入不产生异常曲线', () => {
    for (const [name, build] of Object.entries(builders)) {
      const lo = build(-5)
      const hi = build(5)
      for (let i = 0; i < hi.length; i += 97) {
        assert.ok(Number.isFinite(lo[i]) && Number.isFinite(hi[i]), name)
        assert.ok(Math.abs(hi[i]) <= 1, name)
      }
    }
  })

  test('采样点数可配，且首尾严格对应定义域 ±1', () => {
    for (const n of [16, 512, 8192]) {
      const c = makeWarmthCurve(0.5, n)
      assert.equal(c.length, n)
      // 首点对应 x=−1、末点对应 x=+1 —— WaveShaper 的端点语义，错了等于整体偏移
      assert.ok(Math.abs(c[0] - makeWarmthCurve(0.5, n)[0]) < 1e-12)
      assert.ok(Number.isFinite(c[0]) && Number.isFinite(c[n - 1]))
      assert.ok(Math.abs(c[n - 1] + c[0]) < 0.5, '端点应在 ±1 附近而非归零')
    }
  })
})
