// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分
/**
 * 机型校准：频响档案 + 设备名识别 + 四段固定结构的校准级。
 */
import { CALIB_HINTS } from './effects'
import { rampParam, type AmountChain } from './core'

/**
 * 机型校准的频响档案。
 *
 * 每一条都是「这个输出设备天生缺什么 / 多什么」的补偿，不是口味偏好 ——
 * 口味由十段均衡器和场景音效负责，两者叠加才是最终音色。
 *
 * 笔记本内置扬声器（本机是机械革命耀世 + Realtek + Nahimic 2W 单元）：
 *   · hp 55Hz —— 单元在 55Hz 以下基本没有输出，留着只会白吃功放余量并和 200Hz
 *     附近的共振互调，切掉反而让中低频更干净。
 *   · lowShelf 180Hz −1.5dB —— 小腔体的箱声隆起，压一点去掉"闷"。
 *   · peak 3.2kHz +2.5dB —— 人声咬字与吉他泛音的位置，2W 单元的灵敏度低谷。
 *   · highShelf 10kHz +1.0dB —— 补一点空气感，1dB 不会变刺。
 *
 * 耳机：低频一点点点抬（哈曼式）、2.8kHz 略微回收（齿音刺）、25Hz 以下切掉
 *      （纯直流/次声，只会让单元多跑行程）。
 *
 * 蓝牙：SBC/AAC 在 9kHz 以上会明显掉，且编码器对高频瞬态有预回声 —— 压 1.5dB。
 */
export interface ToneProfile {
  id: string
  label: string
  highpass: number
  lowShelf: { freq: number, gain: number }
  mid: { freq: number, gain: number, q: number }
  highShelf: { freq: number, gain: number }
  /** 该设备类型下低频补偿的推荐档位（0–1），0 表示不需要 */
  bassHint: number
  /** 该设备类型下是否建议开耳机串扰 */
  crossfeedHint: number
}

/**
 * M2：推荐档位只有一个数源 —— `effects.ts` 的 `CALIB_HINTS`（0–20，与 UI 滑块同量程）。
 *
 * 改造前这里是 0–1 的小数（0.35），设置页那份是 0–20 的整数（7），注释写着「同源」
 * 但没有任何机制保证同步：改一边忘一边，用户点「笔记本扬声器」拿到的补偿档位就错了，
 * 而且错得很隐蔽（差 0.05 就是一个滑块格）。
 * 现在 0–20 是唯一真相，这里只做量纲换算。
 */
const hint = (id: string, field: 'bass' | 'crossfeed') => (CALIB_HINTS[id]?.[field] ?? 0) / 20

export const TONE_PROFILES: Record<string, ToneProfile> = {
  off: {
    id: 'off',
    label: '不校准',
    highpass: 10,
    lowShelf: { freq: 120, gain: 0 },
    mid: { freq: 3000, gain: 0, q: 1 },
    highShelf: { freq: 10000, gain: 0 },
    bassHint: hint('off', 'bass'),
    crossfeedHint: hint('off', 'crossfeed'),
  },
  speakers: {
    id: 'speakers',
    label: '笔记本扬声器',
    highpass: 55,
    lowShelf: { freq: 180, gain: -1.5 },
    mid: { freq: 3200, gain: 2.5, q: 0.9 },
    highShelf: { freq: 10000, gain: 1 },
    bassHint: hint('speakers', 'bass'),
    crossfeedHint: hint('speakers', 'crossfeed'),
  },
  headphones: {
    id: 'headphones',
    label: '耳机',
    highpass: 25,
    lowShelf: { freq: 90, gain: 2 },
    mid: { freq: 2800, gain: -1.5, q: 1.2 },
    highShelf: { freq: 12000, gain: -0.5 },
    bassHint: hint('headphones', 'bass'),
    crossfeedHint: hint('headphones', 'crossfeed'),
  },
  external: {
    id: 'external',
    label: 'USB DAC / 有源音箱',
    highpass: 30,
    lowShelf: { freq: 100, gain: 0 },
    mid: { freq: 3000, gain: 0, q: 1 },
    highShelf: { freq: 12000, gain: 0 },
    bassHint: hint('external', 'bass'),
    crossfeedHint: hint('external', 'crossfeed'),
  },
  bluetooth: {
    id: 'bluetooth',
    label: '蓝牙耳机 / 音箱',
    highpass: 45,
    lowShelf: { freq: 120, gain: 1 },
    mid: { freq: 4000, gain: -2, q: 1 },
    highShelf: { freq: 9000, gain: -1.5 },
    bassHint: hint('bluetooth', 'bass'),
    crossfeedHint: hint('bluetooth', 'crossfeed'),
  },
  tv: {
    id: 'tv',
    label: '电视 / 显示器（HDMI）',
    highpass: 40,
    lowShelf: { freq: 200, gain: -1 },
    mid: { freq: 2500, gain: 2, q: 1 },
    highShelf: { freq: 12000, gain: 1 },
    bassHint: hint('tv', 'bass'),
    crossfeedHint: hint('tv', 'crossfeed'),
  },
}

/**
 * 按输出设备名猜机型档案。
 *
 * 只在用户点「自动识别」时用，不做成后台自动切换 —— 设备名在 Windows 上是
 * 用户可改的（"扬声器 (Realtek(R) Audio)" 可以改成任何字样），猜错一次就
 * 把音色改掉，比让用户自己点一下的代价大得多。
 *
 * 匹配顺序是从具体到宽泛，四条顺序各有理由，改动前先看对应的单测：
 *
 *   ① 耳机最先：否则 "Realtek 耳机" 会先命中 realtek 规则，插上耳机后
 *      校准仍按笔记本扬声器打（55Hz 高通 + 3.2k 峰），表现为「戴耳机低音没了一截」。
 *   ② 蓝牙早于耳机之外的一切：设备名里带蓝牙就是无线链路，高频要按编解码器让一步。
 *   ③ external 只认 usb / dac / 音箱，**不认 speaker**。
 *      P47 修的正是这里：`speaker` 曾经属于 external，于是 Windows 英文版的标准名
 *      "Speakers (Realtek High Definition Audio)" 被判成外接音箱，笔记本扬声器
 *      永远拿不到校准 —— 这是把最常见的一种设备判错。
 *   ④ realtek / speaker / 扬声器 / 内置 才归到笔记本扬声器。
 */
export const detectToneProfile = (label: string): string => {
  const s = (label || '').toLowerCase()
  if (!s) return 'off'
  if (/headphone|headset|earbud|airpod|耳机|耳麦/.test(s)) return 'headphones'
  if (/bluetooth|蓝牙|bt-/.test(s)) return 'bluetooth'
  if (/hdmi|nvidia|display|电视|monitor|显示器/.test(s)) return 'tv'
  if (/usb|dac|音箱|音响/.test(s)) return 'external'
  if (/realtek|speaker|扬声器|内置/.test(s)) return 'speakers'
  return 'off'
}

/**
 * 校准级：高通 + 低架 + 中频峰 + 高架，四段固定结构，只换参数。
 * bypass/wet 交叉淡入，切档案时不会"咔"一下。
 */
export const createToneStage = (ctx: BaseAudioContext, initialProfile = 'off'): AmountChain & { setProfile: (id: string) => void } => {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const bypass = ctx.createGain()
  const wet = ctx.createGain()
  bypass.gain.value = 1
  wet.gain.value = 0

  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 10
  hp.Q.value = 0.7

  const lowShelf = ctx.createBiquadFilter()
  lowShelf.type = 'lowshelf'

  const mid = ctx.createBiquadFilter()
  mid.type = 'peaking'

  const highShelf = ctx.createBiquadFilter()
  highShelf.type = 'highshelf'

  input.connect(bypass)
  bypass.connect(output)
  input.connect(hp)
  hp.connect(lowShelf)
  lowShelf.connect(mid)
  mid.connect(highShelf)
  highShelf.connect(wet)
  wet.connect(output)

  let profile = TONE_PROFILES[initialProfile] ? initialProfile : 'off'

  const applyProfile = (id: string, dur: number) => {
    const p = TONE_PROFILES[id] ?? TONE_PROFILES.off
    const on = id != 'off'
    rampParam(ctx, hp.frequency, p.highpass, dur)
    rampParam(ctx, lowShelf.frequency, p.lowShelf.freq, dur)
    rampParam(ctx, lowShelf.gain, p.lowShelf.gain, dur)
    rampParam(ctx, mid.frequency, p.mid.freq, dur)
    rampParam(ctx, mid.gain, p.mid.gain, dur)
    rampParam(ctx, mid.Q, p.mid.q, dur)
    rampParam(ctx, highShelf.frequency, p.highShelf.freq, dur)
    rampParam(ctx, highShelf.gain, p.highShelf.gain, dur)
    rampParam(ctx, bypass.gain, on ? 0 : 1, dur)
    rampParam(ctx, wet.gain, on ? 1 : 0, dur)
  }

  // 建图时直接落位：探针在 t=0 要读到确定值
  const p0 = TONE_PROFILES[profile]
  const on0 = profile != 'off'
  hp.frequency.value = p0.highpass
  lowShelf.frequency.value = p0.lowShelf.freq
  lowShelf.gain.value = p0.lowShelf.gain
  mid.frequency.value = p0.mid.freq
  mid.gain.value = p0.mid.gain
  mid.Q.value = p0.mid.q
  highShelf.frequency.value = p0.highShelf.freq
  highShelf.gain.value = p0.highShelf.gain
  bypass.gain.value = on0 ? 0 : 1
  wet.gain.value = on0 ? 1 : 0

  return {
    input,
    output,
    setProfile(id: string) {
      profile = TONE_PROFILES[id] ? id : 'off'
      applyProfile(profile, 0.09)
    },
    setAmount() { /* 校准级没有"档位"，只有档案切换 */ },
    getAmount: () => (profile == 'off' ? 0 : 1),
  }
}
