import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { fakeParam, fakeCtx } from './_dsp.mjs'
import { rampParam, clamp01 } from '../../src/renderer/utils/audio/core.ts'

/*
 * rampParam 是整条链里唯一「所有效果都依赖」的函数，
 * 它出问题表现为「改设置后爆音」或「改完往回弹一下」——
 * 两种都难复现、难归因，所以用调用顺序把它钉死。
 */

describe('rampParam 调用顺序', () => {
  test('先读当前值，再 cancel，再锁值，最后给目标', () => {
    const p = fakeParam(0.4)
    rampParam(fakeCtx(2), p, 0.9, 0.12)
    assert.deepEqual(p.calls.map(c => c[0]), ['cancel', 'set', 'target'])
  })

  test('锁住的起点是「改之前的值」，不是 0 也不是目标值', () => {
    const p = fakeParam(0.4)
    rampParam(fakeCtx(2), p, 0.9, 0.12)
    const setCall = p.calls.find(c => c[0] === 'set')
    assert.equal(setCall[1], 0.4)
    assert.equal(setCall[2], 2)
  })

  test('setTargetAtTime 的时间常数是 dur/3，不是 dur', () => {
    // 3τ 才到 95%，把 dur 当 τ 传会让过渡只走完 63%，听感上「推不到位」
    const p = fakeParam(0)
    rampParam(fakeCtx(0), p, 1, 0.12)
    const target = p.calls.find(c => c[0] === 'target')
    assert.ok(Math.abs(target[3] - 0.04) < 1e-12)
  })

  test('dur 有 1ms 下限，避免 τ→0 触发浏览器的最短时间行为', () => {
    const p = fakeParam(0)
    rampParam(fakeCtx(0), p, 1, 0)
    const target = p.calls.find(c => c[0] === 'target')
    assert.ok(Math.abs(target[3] - 0.001 / 3) < 1e-12)
  })
})

describe('rampParam 防御', () => {
  test('NaN / Infinity 直接忽略，不污染参数', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      const p = fakeParam(0.5)
      rampParam(fakeCtx(0), p, bad, 0.1)
      assert.equal(p.calls.length, 0, `${bad} 不应产生任何调度`)
      assert.equal(p.value, 0.5)
    }
  })

  test('负数目标是合法值（滤波器增益、负向声像都要用）', () => {
    const p = fakeParam(0)
    rampParam(fakeCtx(0), p, -6, 0.1)
    assert.equal(p.calls.find(c => c[0] === 'target')[1], -6)
  })
})

describe('clamp01', () => {
  test('夹到 [0,1]', () => {
    assert.equal(clamp01(-3), 0)
    assert.equal(clamp01(0), 0)
    assert.equal(clamp01(0.37), 0.37)
    assert.equal(clamp01(1), 1)
    assert.equal(clamp01(9), 1)
  })
})
