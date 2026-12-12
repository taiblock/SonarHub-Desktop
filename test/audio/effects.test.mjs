import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  CALIB_HINTS,
  CONVOLUTION_IR,
  EFFECT_RECIPES,
  EFFECT_SCENES,
  EQ_FREQS,
  EQ_GAIN_LIMIT,
  FLAT_CURVE,
  PRESET_CURVES,
  eqSettingKey,
  eqSettingOfCurve,
  findCurveByEq,
  isEffectActive,
  settingOfEffect,
  stateFromEffect,
  stateFromSetting,
  stateKey,
} from '../../src/renderer/utils/audio/effects.ts'

/*
 * 这一套测的不是 DSP，是「同一份数据只有一个写法」这件事能不能守住。
 *
 * 改造前曲线在 plugins/player（hz31 形状）、场景在 SettingAudio（eq 数组形状）、
 * 机型推荐档位在两处（0–20 与 0–1 两种刻度）—— 任何一处改了忘了另一处，
 * 表现都是「用户点了某个预设，听起来不对」，而不是报错。
 * 所以判据集中在：形状统一、档位不撞、写入与判定互逆、跨模块只有一个数源。
 */

describe('频点与量程', () => {
  test('十段，首尾 + 中间八段', () => {
    assert.equal(EQ_FREQS.length, 10)
    assert.equal(EQ_FREQS[0], 31)
    assert.equal(EQ_FREQS[EQ_FREQS.length - 1], 16000)
  })

  test('设置键的拼法与历史存档一致', () => {
    // 改这个拼法等于所有用户的老存档失效，必须有判据钉住
    assert.equal(eqSettingKey(31), 'player.soundEffect.biquadFilter.hz31')
    assert.equal(eqSettingKey(16000), 'player.soundEffect.biquadFilter.hz16000')
  })

  test('幅值上限是 15dB', () => {
    assert.equal(EQ_GAIN_LIMIT, 15)
  })
})

describe('十二条 EQ 曲线', () => {
  test('条数与名字唯一', () => {
    assert.equal(PRESET_CURVES.length, 12)
    assert.equal(new Set(PRESET_CURVES.map(c => c.name)).size, 12)
  })

  test('每条都是十段，且不超幅值', () => {
    for (const curve of PRESET_CURVES) {
      assert.equal(curve.eq.length, 10, `${curve.name} 段数不对`)
      for (const gain of curve.eq) {
        assert.ok(Math.abs(gain) <= EQ_GAIN_LIMIT, `${curve.name} 有 ${gain}dB 超幅`)
      }
    }
  })

  test('没有两条曲线一模一样', () => {
    // 一模一样的两条 → 用户点哪个都行，等于白占一个按钮位
    const seen = new Map()
    for (const curve of PRESET_CURVES) {
      const key = curve.eq.join(',')
      assert.equal(seen.has(key), false, `${curve.name} 与 ${seen.get(key)} 曲线相同`)
      seen.set(key, curve.name)
    }
  })

  test('平地曲线是十段全零，且能被反查', () => {
    assert.deepEqual(FLAT_CURVE.eq, EQ_FREQS.map(() => 0))
    assert.equal(findCurveByEq(EQ_FREQS.map(() => 0)), null) // 平地不是「预设曲线」，界面上单独叫「平直」
    assert.equal(findCurveByEq(PRESET_CURVES[0].eq)?.name, PRESET_CURVES[0].name)
  })
})

describe('场景与配方：不撞名、不撞指纹', () => {
  test('场景 12 档、配方 6 档', () => {
    // 场景从 13 减到 12：删掉的那档「耳机空间」与配方「耳机」参数高度重合
    assert.equal(EFFECT_SCENES.length, 12)
    assert.equal(EFFECT_RECIPES.length, 6)
  })

  test('id 在「场景 + 配方」合起来的范围内唯一', () => {
    // 这条是去重的守卫：改造前场景有 headphone、配方也有 headphone，
    // 同一个界面里两个「耳机」，参数几乎一样，用户分不出该点哪个。
    const ids = [...EFFECT_SCENES, ...EFFECT_RECIPES].map(e => e.id)
    assert.equal(new Set(ids).size, ids.length, `重复 id：${ids.filter((id, i) => ids.indexOf(id) !== i)}`)
  })

  test('任意两档的状态指纹都不相同', () => {
    // 指纹相同 = 点了没反应，或者点了切不到该档
    const all = [...EFFECT_SCENES, ...EFFECT_RECIPES]
    const seen = new Map()
    for (const effect of all) {
      const key = stateKey(stateFromEffect(effect))
      assert.equal(seen.has(key), false, `${effect.id} 与 ${seen.get(key)} 指纹相同`)
      seen.set(key, effect.id)
    }
  })

  test('每档都是十段', () => {
    for (const effect of [...EFFECT_SCENES, ...EFFECT_RECIPES]) {
      assert.equal(effect.eq.length, 10, `${effect.id} 段数不对`)
    }
  })

  test('配方一律不带空间效果', () => {
    // 配方回答「这套设备该怎么补偿」，一旦叠混响就成了「给设备再加一个房间」
    for (const recipe of EFFECT_RECIPES) {
      assert.equal(recipe.convolution, undefined, `${recipe.id} 带了混响`)
      assert.equal(recipe.panner, undefined, `${recipe.id} 带了环绕`)
      assert.equal(recipe.vinyl, undefined, `${recipe.id} 带了黑胶`)
    }
  })
})

describe('写入与判定互逆', () => {
  const fakeRead = values => key => values[key]

  test('每档写进设置再读回来，指纹不变', () => {
    // 核心判据：settingOfEffect 与 stateFromSetting 是同一个「维度表」的两面。
    // 任一侧漏一个维度，这里立刻红 —— 表现为「点完预设，卡头的当前档位不更新」。
    for (const effect of [...EFFECT_SCENES, ...EFFECT_RECIPES]) {
      const setting = settingOfEffect(effect)
      const read = stateFromSetting(fakeRead(setting))
      assert.equal(stateKey(read), stateKey(stateFromEffect(effect)), `${effect.id} 写入后读回不一致`)
    }
  })

  test('「原声」把空间类全部清零', () => {
    // 切回原声时如果还挂着上一档的混响 / 底噪，用户会以为音效关不掉
    const flat = EFFECT_SCENES.find(e => e.id === 'flat')
    const setting = settingOfEffect(flat)
    assert.equal(setting['player.soundEffect.convolution.fileName'], '')
    assert.equal(setting['player.soundEffect.panner.enable'], false)
    assert.equal(setting['player.soundEffect.width.enable'], false)
    assert.equal(setting['player.soundEffect.vinyl.amount'], 0)
    assert.equal(setting['player.soundEffect.warmth.amount'], 0)
    assert.equal(setting['player.soundEffect.bass.amount'], 0)
    assert.equal(setting['player.soundEffect.crossfeed.amount'], 0)
  })

  test('关掉环绕时不覆盖用户拧过的半径与转速', () => {
    // 这两项是「再拧细一点」的旋钮，切档时被顺手改掉的话，下次开回来位置就丢了
    const flat = EFFECT_SCENES.find(e => e.id === 'flat')
    const setting = settingOfEffect(flat)
    assert.equal('player.soundEffect.panner.soundR' in setting, false)
    assert.equal('player.soundEffect.panner.speed' in setting, false)
  })

  test('声场宽度关掉时指纹记 0，不记残留的 value', () => {
    // 上一档把 width.value 留在 14、关掉后宽度不生效；此时若指纹记 14，
    // 「原声」就永远判不中 —— 用户看到的是「点了原声但当前档位还写着别的名字」
    const withResidue = {
      'player.soundEffect.width.enable': false,
      'player.soundEffect.width.value': 14,
    }
    const state = stateFromSetting(fakeRead(withResidue))
    assert.equal(state.width, 0)
  })

  test('环绕关掉时指纹不区分半径与转速', () => {
    const a = { 'player.soundEffect.panner.enable': false, 'player.soundEffect.panner.soundR': 5 }
    const b = { 'player.soundEffect.panner.enable': false, 'player.soundEffect.panner.soundR': 30 }
    assert.equal(
      stateKey(stateFromSetting(fakeRead(a))),
      stateKey(stateFromSetting(fakeRead(b))),
    )
  })

  test('isEffectActive 只在完全命中时返回 true', () => {
    const hall = EFFECT_SCENES.find(e => e.id === 'hall')
    const exact = stateKey(stateFromSetting(fakeRead(settingOfEffect(hall))))
    assert.equal(isEffectActive(hall, exact), true)
    // 少一个维度（混响关掉）就不算
    const partial = stateKey(stateFromSetting(fakeRead({ ...settingOfEffect(hall), 'player.soundEffect.convolution.fileName': '' })))
    assert.equal(isEffectActive(hall, partial), false)
  })

  test('曲线写入只动十段，不碰空间维度', () => {
    // 「点 EQ 曲线」不该把正在放的教堂混响关掉
    const setting = eqSettingOfCurve(PRESET_CURVES[0])
    assert.equal(Object.keys(setting).length, 10)
    for (const hz of EQ_FREQS) assert.equal(typeof setting[eqSettingKey(hz)], 'number')
    assert.equal('player.soundEffect.convolution.fileName' in setting, false)
  })

  test('重置（null 曲线）等价于十段全零', () => {
    assert.deepEqual(eqSettingOfCurve(null), eqSettingOfCurve(FLAT_CURVE))
  })

  test('用户自建预设的 hz31…hz16000 平铺结构也能应用', () => {
    // 回归：AddEQPresetBtn 保存的是平铺对象，而应用函数原来只读 curve.eq，
    // 导致点击自建预设时 curve.eq[i] 抛 TypeError，十段一个都没写入。
    const preset = {
      id: 'u1',
      name: '我的曲线',
      hz31: 1,
      hz62: 2,
      hz125: 3,
      hz250: 4,
      hz500: 5,
      hz1000: 6,
      hz2000: 7,
      hz4000: 8,
      hz8000: 9,
      hz16000: 10,
    }
    const setting = eqSettingOfCurve(preset)
    EQ_FREQS.forEach((hz, i) => {
      assert.equal(setting[eqSettingKey(hz)], i + 1, `hz${hz} 没映射正确`)
    })
  })

  test('应用曲线时可显式启用 EQ，避免「选了预设但旁路还关着」', () => {
    const setting = eqSettingOfCurve(PRESET_CURVES[0], true)
    assert.equal(setting['player.soundEffect.biquadFilter.enable'], true)
  })

  test('EQ 总开关参与当前档位判定，关闭后不再冒充场景仍命中', () => {
    const hall = EFFECT_SCENES.find(e => e.id === 'hall')
    const enabled = settingOfEffect(hall)
    const current = stateFromSetting(fakeRead(enabled))
    assert.equal(current.eqEnabled, true)
    assert.equal(isEffectActive(hall, stateKey(current)), true)
    const bypassed = { ...enabled, 'player.soundEffect.biquadFilter.enable': false }
    assert.equal(isEffectActive(hall, stateKey(stateFromSetting(fakeRead(bypassed)))), false)
  })
})

describe('跨模块只有一个数源', () => {
  test('机型推荐档位与 DSP 档案一一对应', async() => {
    // 改造前 SettingAudio 一份 0–20 整数、tone.ts 一份 0–1 小数，
    // 注释写着「同源」但没有机制保证 —— 这条就是那个机制。
    const { TONE_PROFILES } = await import('../../src/renderer/utils/audio/tone.ts')
    const ids = Object.keys(TONE_PROFILES).sort()
    assert.deepEqual(ids, Object.keys(CALIB_HINTS).sort())
    for (const id of ids) {
      assert.equal(TONE_PROFILES[id].bassHint, CALIB_HINTS[id].bass / 20, `${id} 低频补偿档位漂了`)
      assert.equal(TONE_PROFILES[id].crossfeedHint, CALIB_HINTS[id].crossfeed / 20, `${id} 串扰档位漂了`)
    }
  })

  test('场景引用的脉冲文件都在这份清单里', () => {
    // 手写文件名最容易拼错，而拼错的表现是「选了这档没混响」，不报错
    const sources = new Set(CONVOLUTION_IR.map(ir => ir.source))
    for (const effect of EFFECT_SCENES) {
      if (!effect.convolution) continue
      assert.equal(sources.has(effect.convolution.file), true, `${effect.id} 引用了不存在的脉冲 ${effect.convolution.file}`)
    }
  })
})
