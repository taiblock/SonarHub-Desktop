import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { TONE_PROFILES, detectToneProfile } from '../../src/renderer/utils/audio/tone.ts'
import { clampWidth, widthDirectCross } from '../../src/renderer/utils/audio/width.ts'

/*
 * 校准档案的两个风险点：
 *   ① 参数超出滤波器合理范围 → 调不出声/自激
 *   ② 设备名识别顺序错 → 用户点了「自动识别」音色被改错，且他不知道怎么退回去
 * 前者用范围判据守，后者用「具体优先于宽泛」的顺序判据守。
 */

describe('机型档案完整性', () => {
  const entries = Object.entries(TONE_PROFILES)

  test('每个档案的 id 与键名一致（防止改名时漏掉一半）', () => {
    for (const [key, p] of entries) assert.equal(p.id, key)
  })

  test('off 档案必须是全平：不校准就等于不改音色', () => {
    const off = TONE_PROFILES.off
    assert.equal(off.lowShelf.gain, 0)
    assert.equal(off.mid.gain, 0)
    assert.equal(off.highShelf.gain, 0)
    assert.equal(off.bassHint, 0)
    assert.equal(off.crossfeedHint, 0)
    // 高通留在 10Hz：不是 0，因为 0 会让 Biquad 变成不稳定滤波器
    assert.ok(off.highpass >= 5)
  })

  test('所有频点在可听范围内且高通是「切掉」而不是「切进」', () => {
    for (const [key, p] of entries) {
      assert.ok(p.highpass >= 5 && p.highpass <= 120, `${key} highpass=${p.highpass}`)
      for (const f of [p.lowShelf.freq, p.mid.freq, p.highShelf.freq]) {
        assert.ok(f >= 20 && f <= 20000, `${key} 频点 ${f} 越界`)
      }
      assert.ok(p.mid.q > 0.1 && p.mid.q <= 10, `${key} Q=${p.mid.q} 越界`)
    }
  })

  test('校正常量不超过 ±6dB（再多就是换了个音色，不是补偿设备）', () => {
    for (const [key, p] of entries) {
      for (const g of [p.lowShelf.gain, p.mid.gain, p.highShelf.gain]) {
        assert.ok(Math.abs(g) <= 6, `${key} 增益 ${g} 过大`)
      }
    }
  })

  test('推荐档位都在 0–1', () => {
    for (const [key, p] of entries) {
      assert.ok(p.bassHint >= 0 && p.bassHint <= 1, key)
      assert.ok(p.crossfeedHint >= 0 && p.crossfeedHint <= 1, key)
    }
  })

  test('耳机才推荐串扰，扬声器/电视必须为 0（音箱本来就有串音）', () => {
    assert.ok(TONE_PROFILES.headphones.crossfeedHint > 0)
    for (const k of ['speakers', 'tv', 'external']) {
      assert.equal(TONE_PROFILES[k].crossfeedHint, 0, k)
    }
  })
})

describe('设备名识别', () => {
  const cases = [
    ['扬声器 (Realtek(R) Audio)', 'speakers'],
    ['Speakers (Realtek High Definition Audio)', 'speakers'],
    ['耳机 (Realtek(R) Audio)', 'headphones'],
    ['Headphones (2- USB Audio Device)', 'headphones'],
    ['Bluetooth 耳机', 'headphones'],
    ['WH-1000XM5 (Bluetooth)', 'bluetooth'],
    ['NVIDIA High Definition Audio (HDMI)', 'tv'],
    ['USB DAC', 'external'],
    ['', 'off'],
    ['Some Unknown Device', 'off'],
  ]

  for (const [label, expect] of cases) {
    test(`${JSON.stringify(label)} → ${expect}`, () => {
      assert.equal(detectToneProfile(label), expect)
    })
  }

  test('顺序判据：Windows 英文标准名不能被判成外接音箱', () => {
    // P47 修掉的真实 bug：speaker 曾经属于 external 规则，
    // 于是英文版系统的 "Speakers (Realtek High Definition Audio)" 被认成外接 DAC，
    // 笔记本 2W 单元永远拿不到 55Hz 高通与 3.2k 补偿。
    assert.equal(detectToneProfile('Speakers (Realtek High Definition Audio)'), 'speakers')
    assert.equal(detectToneProfile('Speakers (High Definition Audio Device)'), 'speakers')
  })

  test('顺序判据：真的外接设备仍然归到 external', () => {
    assert.equal(detectToneProfile('USB Speaker'), 'external')
    assert.equal(detectToneProfile('有源音箱'), 'external')
  })

  test('顺序判据：耳机优先于扬声器（否则「耳机 (Realtek)」会被认成扬声器）', () => {
    // 这一条如果不成立，笔记本插耳机后校准会把 55Hz 高通和 +2.5dB@3.2k 打在耳机上，
    // 表现为「戴耳机后低音没了一大截」。
    assert.equal(detectToneProfile('Realtek 耳机'), 'headphones')
  })

  test('顺序判据：蓝牙耳机当前归到耳机档案（低频补偿 0 / 不压高架）', () => {
    // 已知取舍：蓝牙档案压 9kHz 是给 SBC/AAC 编解码留的，但设备名里同时有
    // 「蓝牙」和「耳机」时先命中耳机。若要改成 bluetooth 优先，这里会红。
    assert.equal(detectToneProfile('蓝牙耳机'), 'headphones')
  })

  test('大小写与空值都稳定', () => {
    assert.equal(detectToneProfile('HEADPHONE'), 'headphones')
    assert.equal(detectToneProfile(null), 'off')
    assert.equal(detectToneProfile(undefined), 'off')
  })
})

describe('声场宽度系数', () => {
  test('w=0 完全单声道，w=1 原样，w=2 侧信号加倍', () => {
    assert.deepEqual(widthDirectCross(0), { direct: 0.5, cross: 0.5 })
    assert.deepEqual(widthDirectCross(1), { direct: 1, cross: 0 })
    assert.deepEqual(widthDirectCross(2), { direct: 1.5, cross: -0.5 })
  })

  test('w=1 时 cross 恰为 0 —— 这是「零染色」的数学保证', () => {
    assert.equal(widthDirectCross(1).cross, 0)
  })

  test('越界输入被夹到 [0,2]', () => {
    assert.equal(clampWidth(-5), 0)
    assert.equal(clampWidth(0), 0)
    assert.equal(clampWidth(1.4), 1.4)
    assert.equal(clampWidth(2), 2)
    assert.equal(clampWidth(9), 2)
    assert.deepEqual(widthDirectCross(9), widthDirectCross(2))
  })

  test('direct − cross 恒为 w，反推设置值时不会漂', () => {
    for (const w of [0, 0.3, 1, 1.7, 2]) {
      const { direct, cross } = widthDirectCross(w)
      assert.ok(Math.abs((direct - cross) - w) < 1e-12)
    }
  })
})
