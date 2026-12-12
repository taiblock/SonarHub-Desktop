// Modified by 音枢 Sonar Hub on 2026-12-03
// M2 · 音效数据单一源
/**
 * 音效档位、曲线、脉冲、机型档案的唯一数据源。
 *
 * 之前这些数据散在三处，同一个量有两份就会漂：
 *
 *   1. 十二条 EQ 曲线 → `plugins/player/index.ts`，形状是 `{ name, hz31, hz62… }`
 *   2. 场景 / 配方 → `SettingAudio.vue`，形状是 `{ id, eq: [...] }`
 *      —— 同一件事两种表示法，加一段频点要改两套。
 *   3. 机型推荐档位 → `SettingAudio.vue` 的 `CALIB_HINTS`（0–20 整数）
 *      与 `tone.ts` 的 `TONE_PROFILES[].bassHint`（0–1 小数）
 *      —— 注释里写着「同源」，但没有任何机制保证它们同步，改一边忘一边。
 *
 * 本文件零依赖（不 import 任何 DSP 模块），所以设置页可以安全地引它，
 * 不会把 AudioWorklet / graph 那套打进设置页 chunk —— 原来复制一份数据就是为躲这个。
 * 方向反过来：`tone.ts` 从这里读，用它除以 20 得到 0–1 的 `bassHint`。
 */

/** 十段频点。首尾两段在 DSP 侧是 shelf，中间八段是 peaking，见 plugins/player。 */
export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const
export type EqFreq = (typeof EQ_FREQS)[number]

/** 十段增益的统一幅值上限（dB）。滑块、柱状图、单测都用它，不再各写 -15/15。 */
export const EQ_GAIN_LIMIT = 15

/** 某一段的设置键。字符串拼接只在这里出现一次。
 *  返回类型收窄到实际的键联合，否则 `appSetting[eqSettingKey(hz)]` 在 ts 下
 *  会被判成「用模板字符串索引具名对象」而报 TS7053。 */
export type EqSettingKey = `player.soundEffect.biquadFilter.hz${EqFreq}`
export const eqSettingKey = (hz: EqFreq): EqSettingKey => `player.soundEffect.biquadFilter.hz${hz}`

/** 机型档案下低频补偿 / 耳机串扰的推荐档位（0–20，UI 的滑块量程）。
 *  这是唯一一份，tone.ts 用它除以 20 得到 0–1。 */
export const CALIB_HINTS: Record<string, { bass: number, crossfeed: number }> = {
  off: { bass: 0, crossfeed: 0 },
  speakers: { bass: 7, crossfeed: 0 },
  headphones: { bass: 0, crossfeed: 9 },
  external: { bass: 0, crossfeed: 0 },
  bluetooth: { bass: 4, crossfeed: 4 },
  tv: { bass: 6, crossfeed: 0 },
}

/**
 * 十二条 EQ 曲线。只动频响，不碰混响 / 环绕 / 声场。
 * 顺序沿用历史（厂商录曲线的顺序），界面上按听感重新分组，见 PRESET_GROUPS。
 */
export interface EqCurve {
  name: string
  eq: number[]
}

export const PRESET_CURVES: EqCurve[] = [
  { name: 'pop', eq: [6, 5, -3, -2, 5, 4, -4, -3, 6, 4] },
  { name: 'dance', eq: [4, 3, -4, -6, 0, 0, 3, 4, 4, 5] },
  { name: 'rock', eq: [7, 6, 2, 1, -3, -4, 2, 1, 4, 5] },
  { name: 'classical', eq: [6, 7, 1, 2, -1, 1, -4, -6, -7, -8] },
  { name: 'vocal', eq: [-5, -6, -4, -3, 3, 4, 5, 4, -3, -3] },
  { name: 'slow', eq: [5, 4, 2, 0, -2, 0, 3, 6, 7, 8] },
  { name: 'electronic', eq: [6, 5, 0, -5, -4, 0, 6, 8, 8, 7] },
  { name: 'subwoofer', eq: [8, 7, 5, 4, 0, 0, 0, 0, 0, 0] },
  { name: 'soft', eq: [-5, -5, -4, -4, 3, 2, 4, 4, 0, 0] },
  // P32：补三档。原来九条曲线偏「器材厂预设」（流行/摇滚/古典），
  // 缺爵士、原声这类「少动低频、只提中高解析」的路子，也缺现场那种两端都抬的厅堂感。
  { name: 'jazz', eq: [4, 3, 1, 2, -1, -1, 1, 2, 3, 3] },
  { name: 'acoustic', eq: [-2, -2, 0, 1, 2, 2, 3, 2, 1, 0] },
  { name: 'live', eq: [5, 4, 1, -1, -2, 0, 2, 4, 5, 6] },
]

/**
 * 卷积混响的脉冲文件与默认干湿比。
 * mainGain / sendGain 存 0–50 的整数（写入设置时除以 10），与滑块量程一致。
 */
export interface ConvolutionIr {
  name: string
  mainGain: number
  sendGain: number
  source: string
}

export const CONVOLUTION_IR: ConvolutionIr[] = [
  { name: 'telephone', mainGain: 0.0, sendGain: 3.0, source: 'filter-telephone.wav' }, // 电话
  { name: 's2_r4_bd', mainGain: 1.8, sendGain: 0.9, source: 's2_r4_bd.wav' }, // 教堂
  { name: 'bright_hall', mainGain: 0.8, sendGain: 2.4, source: 'bright-hall.wav' },
  { name: 'cinema_diningroom', mainGain: 0.6, sendGain: 2.3, source: 'cinema-diningroom.wav' },
  { name: 'dining_living_true_stereo', mainGain: 0.6, sendGain: 1.8, source: 'dining-living-true-stereo.wav' },
  { name: 'living_bedroom_leveled', mainGain: 0.6, sendGain: 2.1, source: 'living-bedroom-leveled.wav' },
  { name: 'spreader50_65ms', mainGain: 1, sendGain: 2.5, source: 'spreader50-65ms.wav' },
  { name: 's3_r1_bd', mainGain: 1.8, sendGain: 0.8, source: 's3_r1_bd.wav' },
  { name: 'matrix_1', mainGain: 1.5, sendGain: 0.9, source: 'matrix-reverb1.wav' },
  { name: 'matrix_2', mainGain: 1.3, sendGain: 1, source: 'matrix-reverb2.wav' },
  { name: 'cardiod_35_10_spread', mainGain: 1.8, sendGain: 0.6, source: 'cardiod-35-10-spread.wav' },
  { name: 'tim_omni_35_10_magnetic', mainGain: 1, sendGain: 0.2, source: 'tim-omni-35-10-magnetic.wav' },
  { name: 'feedback_spring', mainGain: 1.8, sendGain: 0.8, source: 'feedback-spring.wav' },
]

/**
 * 场景音效与音质配方共用的档位形状。
 *
 * 两者只差「填了哪几个维度」：
 *   场景 = 频响 + 空间（混响 / 环绕 / 黑胶 / 宽度），偏娱乐；
 *   配方 = 频响 + 音色（暖化 / 低频补偿 / 串扰），只做设备与场合补偿，不带任何空间。
 * 所以同一个类型、同一条写入路径，没有第二套。
 */
export interface EffectPreset {
  id: string
  kind: 'scene' | 'recipe'
  /** 按 EQ_FREQS 顺序的十段增益（dB，±EQ_GAIN_LIMIT） */
  eq: number[]
  convolution?: { file: string, main: number, send: number }
  panner?: { soundR: number, speed: number }
  width?: { value: number }
  vinyl?: { amount: number }
  warmth?: number
  bass?: number
  crossfeed?: number
}

/**
 * 十二档场景音效。
 *
 * 与 P34 刚做那版相比少了一档 `headphone`：它的参数是「串扰 10 + 宽度 12、不动频响」，
 * 而配方里那档「耳机」是「串扰 12 + 宽度 12 + 收 3–8k + 暖化 4」——同一件事，
 * 配方的版本多做了频响修正，更接近「按设备补偿」的定位。
 * 两档并存在同一张设置页里，用户点哪个都行却分不出区别，删掉弱的那档。
 */
export const EFFECT_SCENES: EffectPreset[] = [
  // 原声必须是第一档：它是「全部关掉」的基准，也是用户怀疑音效在作怪时的退路
  { kind: 'scene', id: 'flat', eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // P36：环绕档加声场宽度。纯 auto-pan 只是「声音绕头转」，左右之间没有真正的
  // 侧信号，听起来还是「一坨在飘」；叠 M/S 1.4 倍之后才像「有宽度的空间里在动」。
  { kind: 'scene', id: 'surround', eq: [2, 2, 1, 0, -1, -1, 0, 1, 2, 3], panner: { soundR: 12, speed: 8 }, width: { value: 14 } },
  { kind: 'scene', id: 'hall', eq: [3, 3, 1, 0, -1, -1, 0, 1, 2, 2], convolution: { file: 'bright-hall.wav', main: 8, send: 16 } },
  { kind: 'scene', id: 'livehouse', eq: [5, 4, 1, -1, -2, 0, 2, 4, 5, 6], convolution: { file: 'matrix-reverb1.wav', main: 9, send: 13 } },
  { kind: 'scene', id: 'church', eq: [2, 1, -2, -3, 0, 1, 0, 2, 3, 4], convolution: { file: 's2_r4_bd.wav', main: 6, send: 20 } },
  { kind: 'scene', id: 'bathroom', eq: [-2, -1, 1, 2, 3, 2, 1, 0, -1, -2], convolution: { file: 'living-bedroom-leveled.wav', main: 9, send: 12 } },
  { kind: 'scene', id: 'bar', eq: [3, 3, 2, 1, 0, -1, 0, 1, 1, 0], convolution: { file: 'dining-living-true-stereo.wav', main: 8, send: 14 } },
  // 留声机把干声关到 0：只剩电话脉冲出来的窄带，两端再掐死 —— 老唱片/收音机的中频
  { kind: 'scene', id: 'gramophone', eq: [-15, -9, -3, 2, 5, 6, 4, 0, -7, -15], convolution: { file: 'filter-telephone.wav', main: 0, send: 28 } },
  // P36：黑胶。和留声机不是一回事 —— 留声机靠卷积做「窄带喇叭」，黑胶靠真实链做
  // 带宽 + wow/flutter + 唱片底噪。P45 把它从「整段换成带宽 6k 的湿声」改成
  // 干湿并联，16kHz 只掉 16dB（改造前掉 27dB），高频不再被吃掉。
  { kind: 'scene', id: 'vinyl', eq: [2, 2, 1, 0, 1, 2, 2, 1, -2, -8], vinyl: { amount: 13 } },
  // 少量房间感让人声不干，但不能听出混响
  { kind: 'scene', id: 'vocal', eq: [-2, -2, -1, 0, 2, 3, 3, 1, -1, -2], convolution: { file: 'living-bedroom-leveled.wav', main: 10, send: 5 } },
  // P45：低音增强改成「EQ 抬一点 + 低频谐波补偿」。原来是纯 EQ 把 31/62Hz 拉 +8/+7dB，
  // 笔记本扬声器根本推不出来，只是白吃功放余量、让中频互调变脏。
  // 谐波补偿造的是 80–160Hz 的 2 次谐波 —— 喇叭推得动，耳朵听成低音。
  { kind: 'scene', id: 'bass', eq: [3, 2, 1, 0, -1, 0, 0, 0, 0, 0], bass: 14 },
  // P45 新增：暖化。磁带/电子管式并联饱和，2 次谐波为主，配 8.5kHz 轻微下压。
  { kind: 'scene', id: 'warmth', eq: [1, 1, 0, 0, 0, 0, 0, 0, 1, 0], warmth: 12 },
]

/**
 * 六条「音质配方」。它和场景音效不是一类东西，边界要划清：
 *   场景回答「我想听成什么空间」—— 混响、环绕、黑胶，偏娱乐；
 *   配方回答「我这套设备、这个场合该怎么补偿才不难听」—— 只动频响与音色，不带任何空间类效果。
 * 所以配方一律把卷积混响、3D 环绕、黑胶清零。空间效果一旦叠上来，就不是在补偿设备了，
 * 而是在给设备再加一个房间 —— 那两件事互相抵消，用户也永远分不清是谁在起作用。
 *
 * 数值不是随手写的，每条都对应一个可解释的机制，见各条注释。
 */
export const EFFECT_RECIPES: EffectPreset[] = [
  // 笔记本 / 显示器内置单元：2W 功率、箱体只有几厘米，200Hz 以下基本没有输出。
  // 在 31/62Hz 加 EQ 是纯浪费 —— 单元推不动，只白吃功放余量、还让中频互调变脏。
  // 正确做法是造 80–160Hz 的 2 次谐波（bassEnhancer），耳朵会按基频把低音"补"回来。
  // 声场宽度保持关闭：两个单元相距不到 10cm，加宽只会让声像更糊而不是更宽。
  { kind: 'recipe', id: 'laptop', eq: [0, 1, 2, 1, 0, 0, 1, 2, 1, -1], bass: 12, warmth: 6 },
  // 耳机久听：串扰（crossfeed）是长期舒适度回报最高的一项 —— 它把对侧声道延迟 0.28ms
  // 后互喂一点，模拟头颅对声波的遮挡，专门解决「声音贴在脑门正中」的颅内定位。
  // 3–8kHz 收 1–2dB：这一段最容易听累，耳机又常在这一段有峰。
  { kind: 'recipe', id: 'headphone', eq: [0, 0, 0, 0, 0, 0, -1, -2, -1, 0], warmth: 4, crossfeed: 12, width: { value: 12 } },
  // 通勤 / 嘈杂：低频掩蔽掉环境噪声，3kHz 提 1dB 补回被噪声吃掉的存在感。
  // 幅度必须小 —— 用 EQ 对抗噪声，开大只会先把自己的耳朵听累，噪声一点没少。
  { kind: 'recipe', id: 'commute', eq: [2, 2, 1, 0, 0, 0, 1, 1, 0, 0], bass: 8, crossfeed: 8, width: { value: 10 } },
  // 人声 / 播客 / 有声书：语音能量集中在 200Hz–4kHz。砍 31/62/125 去掉手持与桌面隆隆，
  // 抬 1k/2k 让辅音咬字出来，16k 收 4dB 压齿音（s/sh 的嘶声就堆在这里）。
  // 暖化归零：饱和产生的谐波会糊住语音瞬态，反而更听不清。
  { kind: 'recipe', id: 'voice', eq: [-3, -3, -1, 1, 2, 3, 2, 1, -2, -4], crossfeed: 6 },
  // 夜间小音量：等响曲线（Fletcher–Munson）—— 音量降下来时，低频与高频的主观响度
  // 比中频掉得快。所以要在两端补，而不是把整体拉响。
  // 这条只在音量 40% 以下成立；音量拉满再叠它，两端会先顶到限幅器。
  { kind: 'recipe', id: 'night', eq: [3, 3, 2, 0, -1, -1, 0, 1, 2, 2], bass: 8, warmth: 4 },
  // 老录音 / 现场：磁带与老现场的 31/62 有隆隆声、4k/8k 有毛刺，两端各收一点；
  // 暖化开 8 档，用 2 次谐波遮住数字回放的硬边 —— 这就是"模拟味"的由来。
  { kind: 'recipe', id: 'legacy', eq: [-4, -2, 0, 1, 1, 1, 2, 2, 1, 0], warmth: 8, crossfeed: 4 },
]

/**
 * 音效状态的归一化形状。
 *
 * 这是「档位」与「当前设置」之间的共同语言：两边都先归一化成它，
 * 再比指纹。改造前是 `stateKey()` 与 `presetStateKey()` 两个函数，
 * 各自手拼十个字符串片段 —— 加一个维度必须同时改两处，漏一处就永远判不中。
 *
 * 归一化规则里有两个「故意丢掉的信息」，都有理由：
 *   · `panner` 只记开没开，不记半径与转速 —— 关掉环绕时不覆盖用户自己拧过的旋钮，
 *     所以「关着但半径是 12」和「从没开过」必须算同一个状态；
 *   · `width` 关掉时记 0 而不是记 value —— 同理，切到不带宽度的档位后
 *     不能因为残留的 14 就判不中「原声」。
 */
export interface SoundState {
  eqEnabled: boolean
  eq: number[]
  convolution: { file: string, main: number, send: number } | null
  panner: boolean
  width: number
  vinyl: number
  warmth: number
  bass: number
  crossfeed: number
}

const numOf = (value: unknown, fallback = 0) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/** 从设置读取当前音效状态。`get` 传 `key => appSetting[key]` 即可。 */
export const stateFromSetting = (get: (key: string) => unknown): SoundState => {
  const file = String(get('player.soundEffect.convolution.fileName') || '')
  return {
    eqEnabled: get('player.soundEffect.biquadFilter.enable') === true,
    eq: EQ_FREQS.map(hz => numOf(get(eqSettingKey(hz)))),
    convolution: file
      ? {
          file,
          main: numOf(get('player.soundEffect.convolution.mainGain')),
          send: numOf(get('player.soundEffect.convolution.sendGain')),
        }
      : null,
    panner: get('player.soundEffect.panner.enable') === true,
    width: get('player.soundEffect.width.enable') === true ? numOf(get('player.soundEffect.width.value')) : 0,
    vinyl: numOf(get('player.soundEffect.vinyl.amount')),
    warmth: numOf(get('player.soundEffect.warmth.amount')),
    bass: numOf(get('player.soundEffect.bass.amount')),
    crossfeed: numOf(get('player.soundEffect.crossfeed.amount')),
  }
}

/** 把一档场景 / 配方归一化成同一种形状。没填的维度一律归零。 */
export const stateFromEffect = (effect: EffectPreset): SoundState => ({
  // 场景/配方写入十段增益但不会单独写 enable；它们代表「EQ 参与发声」的状态。
  eqEnabled: true,
  eq: EQ_FREQS.map((_, i) => numOf(effect.eq[i])),
  convolution: effect.convolution
    ? { file: effect.convolution.file, main: effect.convolution.main, send: effect.convolution.send }
    : null,
  panner: !!effect.panner,
  width: effect.width ? effect.width.value : 0,
  vinyl: numOf(effect.vinyl?.amount),
  warmth: numOf(effect.warmth),
  bass: numOf(effect.bass),
  crossfeed: numOf(effect.crossfeed),
})

/** 状态指纹。键顺序由对象字面量固定，所以同一状态必然同一字符串。 */
export const stateKey = (state: SoundState) => JSON.stringify(state)

/** 判某一档是不是当前挂着的那一档。 */
export const isEffectActive = (effect: EffectPreset, currentKey: string) => stateKey(stateFromEffect(effect)) === currentKey

/**
 * 一档效果 → 需要写入的设置。这是「点一下换听感」的唯一写入口。
 *
 * 三条「不覆盖」的规矩都是从实际误用里来的：
 *   · 关掉环绕时不写半径与转速（用户拧过的那两个值要留着，下次开还是他调的位置）
 *   · 档位没定义宽度就回到 10 并关掉，不保留上一档的加宽
 *   · 黑胶 / 暖化 / 低频补偿 / 串扰没定义就归零，否则切到「原声」还挂着上一档的底噪与饱和
 */
export const settingOfEffect = (effect: EffectPreset): Partial<LX.AppSetting> => {
  const setting: Record<string, unknown> = {}
  setting['player.soundEffect.biquadFilter.enable'] = true
  for (const [i, hz] of EQ_FREQS.entries()) setting[eqSettingKey(hz)] = numOf(effect.eq[i])
  setting['player.soundEffect.convolution.fileName'] = effect.convolution?.file ?? ''
  setting['player.soundEffect.convolution.mainGain'] = effect.convolution?.main ?? 10
  setting['player.soundEffect.convolution.sendGain'] = effect.convolution?.send ?? 0
  setting['player.soundEffect.panner.enable'] = !!effect.panner
  if (effect.panner) {
    setting['player.soundEffect.panner.soundR'] = effect.panner.soundR
    setting['player.soundEffect.panner.speed'] = effect.panner.speed
  }
  setting['player.soundEffect.width.enable'] = !!effect.width
  setting['player.soundEffect.width.value'] = effect.width?.value ?? 10
  setting['player.soundEffect.vinyl.amount'] = effect.vinyl?.amount ?? 0
  setting['player.soundEffect.warmth.amount'] = effect.warmth ?? 0
  setting['player.soundEffect.bass.amount'] = effect.bass ?? 0
  setting['player.soundEffect.crossfeed.amount'] = effect.crossfeed ?? 0
  return setting as Partial<LX.AppSetting>
}

/** 一条 EQ 曲线 → 只写十段增益的设置。不动混响 / 环绕 / 声场 —— 那是场景与配方的事。
 *  自建预设是 hz31…hz16000 的平铺结构（LX.SoundEffect.EQPreset），与内置 eq[] 不同，
 *  这里统一兼容，否则点击用户预设会直接在 curve.eq[i] 上抛 TypeError。
 *  enable=true 仅用于「主动应用曲线」；重置/只读归一化不传，避免改变旁路状态。 */
export const eqSettingOfCurve = (curve: EqCurve | LX.SoundEffect.EQPreset | null, enable = false): Partial<LX.AppSetting> => {
  const setting: Record<string, unknown> = {}
  if (enable) setting['player.soundEffect.biquadFilter.enable'] = true
  for (const [i, hz] of EQ_FREQS.entries()) {
    const value = curve && ('eq' in curve ? curve.eq[i] : curve[`hz${hz}` as keyof LX.SoundEffect.EQPreset])
    setting[eqSettingKey(hz)] = numOf(value)
  }
  return setting as Partial<LX.AppSetting>
}

/** 全部十段归零的「平地」曲线，供重置与「当前是不是平」的判定共用。 */
export const FLAT_CURVE: EqCurve = { name: 'flat', eq: EQ_FREQS.map(() => 0) }

/** 按十段增益反查是哪条曲线；不是任何一条就返回 null。 */
export const findCurveByEq = (eq: number[]): EqCurve | null =>
  PRESET_CURVES.find(curve => EQ_FREQS.every((_, i) => numOf(curve.eq[i]) === numOf(eq[i]))) ?? null
