// Modified by Sonar Hub contributors, 2026-12-13. See NOTICE.
// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by 音枢 Sonar Hub on 2026-11-24
import {
  clampWidth,
  createBassEnhancer,
  createCrossfeed,
  createLimiter,
  createToneStage,
  createVinyl,
  createWarmth,
  createWidthMatrix,
  detectToneProfile,
  driveCompensation,
  makeDriveCurve,
  makeRectifyCurve,
  makeVinylCurve,
  makeWarmthCurve,
  rampParam,
  TONE_PROFILES,
  widthDirectCross,
  type AmountChain,
  type VinylChain,
  type WidthMatrix,
} from '@renderer/utils/audio/graph'
import {
  CONVOLUTION_IR,
  EQ_FREQS,
} from '@renderer/utils/audio/effects'
import { appSetting } from '@renderer/store/setting'

interface HTMLAudioElementChrome extends HTMLAudioElement {
  setSinkId: (id: string) => Promise<void>
}
let audio: HTMLAudioElementChrome | null = null
let pendingStart = false
let audioContext: AudioContext
let mediaSource: MediaElementAudioSourceNode
let analyser: AnalyserNode
// https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext
// https://benzleung.gitbooks.io/web-audio-api-mini-guide/content/chapter5-1.html
// M2：频点、曲线、脉冲数据搬去 utils/audio/effects.ts（单一源），这里只做转出。
// 原来三份数据（曲线 / 场景 / 机型提示）各有一个形状，同一个量存两遍就会漂。
export const freqs = EQ_FREQS
type Freqs = (typeof freqs)[number]
let biquads: Map<`hz${Freqs}`, BiquadFilterNode>
export const convolutions = CONVOLUTION_IR

let convolver: ConvolverNode
let convolverSourceGainNode: GainNode
let convolverOutputGainNode: GainNode
let gainNode: GainNode
let panner: PannerNode
// P36：声场宽度（M/S）。panner 之后、总增益之前插一条可选支路，
// 默认 w=1 走旁路，与改造前的链路逐样本一致。
let widthBypassGain: GainNode
let widthWetGain: GainNode
let widthMatrix: WidthMatrix
// P36：黑胶链。插在 panner 之前，amount=0 时整条旁路。
let vinyl: VinylChain
// P45：三个新音效级 + 机型校准级 + 末端透明限幅器。
// 顺序按信号流：校准（改频响）→ 暖化（造谐波）→ 低频补偿（造低频谐波）
// → 黑胶（模拟音源）→ 声场宽度 → 耳机串扰 → 限幅。
let toneStage: ReturnType<typeof createToneStage>
let warmth: AmountChain
let bassEnhancer: AmountChain
let crossfeed: AmountChain
let finalLimiter: DynamicsCompressorNode
// 卷积干声与湿声的汇合点。改造前这两路直接汇进 convolverDynamicsCompressor，
// 让"混响保护"变成了主路上的常开压缩器；现在先汇流，再往下走完整条链。
let reverbSum: GainNode
// 总增益之后的电平探针。AnalyserNode 是直通节点，不影响声音。
// 之前所有判据都只读「节点参数对不对」，没有一条能回答「到底有没有声音」——
// 用户一反馈无声，就只能靠猜。这条补上端到端的那一环。
let outAnalyser: AnalyserNode
let convolverSwapTimer: NodeJS.Timeout | null = null
let pitchShifterNode: AudioWorkletNode
let pitchShifterNodePitchFactor: AudioParam
let pitchShifterNodeLoadStatus: 'none' | 'loading' | 'unconnect' | 'connected' = 'none'
let pitchShifterNodeTempValue = 1
let defaultChannelCount = 2
export const soundR = 0.5


export const createAudio = () => {
  if (audio) return
  audio = new window.Audio() as HTMLAudioElementChrome
  audio.controls = false
  // Let the first decodable frames start the user-requested track. Native autoplay
  // can otherwise wait for canplaythrough even after canplay, especially on a warm URL.
  audio.autoplay = false
  audio.addEventListener('canplay', () => {
    if (!pendingStart || !audio?.src || audio.readyState < 3) return
    pendingStart = false
    if (!window.lx.isPlayedStop && audio.paused) setPlay()
  })
  audio.preload = 'auto'
  audio.crossOrigin = 'anonymous'
  // 调试桥：音频元素不在 DOM 里（new Audio()），探针拿不到它就没法验证逐字时间轴与音效链。
  // 只挂引用，不改任何行为；与 lxData 上已有的 musicInfo / appSetting 同类
  window.lxData.audio = audio

  // https://developer.chrome.com/blog/autoplay
  audio.addEventListener('playing', () => {
    if (audioContext?.state == 'suspended') {
      void audioContext.resume().catch((err) => {
        console.error('Resume audio context failed:', err)
        // 不再 throw：音频上下文恢复失败不该冒泡成 webpack 覆盖层的 uncaught runtime error
      })
    }
  })
}

const initAnalyser = () => {
  analyser = audioContext.createAnalyser()
  analyser.fftSize = 256
}

const initBiquadFilter = () => {
  biquads = new Map()
  let i

  for (const item of freqs) {
    const filter = audioContext.createBiquadFilter()
    biquads.set(`hz${item}`, filter)
    // P42（P36-4）：首尾两段改 shelf —— 低频 31Hz 抬/切会连带影响 20Hz 以下，
    // 高频 16kHz 用 shelf 才能在超高频保持斜率；中间 8 段仍是 peaking。
    // gain=0 时两种滤波器频响都平坦，默认档零回归（P36 探针的恒等判据会守住）。
    filter.type = item === freqs[0] ? 'lowshelf' : item === freqs[freqs.length - 1] ? 'highshelf' : 'peaking'
    filter.frequency.value = item
    filter.Q.value = 1.4
    filter.gain.value = 0
  }

  for (i = 1; i < freqs.length; i++) {
    (biquads.get(`hz${freqs[i - 1]}`)!).connect(biquads.get(`hz${freqs[i]}`)!)
  }

  // 调试桥：十个 biquad 节点不在 DOM 里，探针拿不到就没法验证
  // 「关掉均衡器总开关后增益是不是真的归零」—— 而这条正是本轮新增的行为。
  // 只挂引用，不改任何行为；与已有的 lxData.audio 同类。
  window.lxData.biquadFilters = biquads
}

const initConvolver = () => {
  convolverSourceGainNode = audioContext.createGain()
  convolverOutputGainNode = audioContext.createGain()
  convolver = audioContext.createConvolver()
  reverbSum = audioContext.createGain()
  convolver.connect(convolverOutputGainNode)
  convolverSourceGainNode.connect(reverbSum)
  convolverOutputGainNode.connect(reverbSum)
}

const initPanner = () => {
  panner = audioContext.createPanner()
}

const initGain = () => {
  gainNode = audioContext.createGain()
}

const initWidthMatrix = () => {
  widthBypassGain = audioContext.createGain()
  widthWetGain = audioContext.createGain()
  widthMatrix = createWidthMatrix(audioContext)
  // 默认直通（旁路 1 / 湿声 0），与没插这条支路时等价
  widthBypassGain.gain.value = 1
  widthWetGain.gain.value = 0
}

const initVinyl = () => {
  vinyl = createVinyl(audioContext)
}

const initP45Stage = () => {
  toneStage = createToneStage(audioContext, 'off')
  warmth = createWarmth(audioContext, 0)
  bassEnhancer = createBassEnhancer(audioContext, 0)
  crossfeed = createCrossfeed(audioContext, 0)
  // 链路末端唯一的动态处理级。P45 之前这里是「卷积汇合点的 DynamicsCompressor」，
  // 参数从没设过 → 默认 −24dB/12:1 常开，把整首歌的动态压掉约 2.8dB。
  // 现在换成透明限幅（−1.5dB / 20:1 / 1ms），正常节目几乎碰不到它。
  finalLimiter = createLimiter(audioContext)
}

const initAdvancedAudioFeatures = () => {
  if (audioContext) return
  if (!audio) throw new Error('audio not defined')
  audioContext = new window.AudioContext({ latencyHint: 'playback' })
  defaultChannelCount = audioContext.destination.channelCount

  initAnalyser()
  initBiquadFilter()
  initConvolver()
  initPanner()
  initGain()
  initWidthMatrix()
  initVinyl()
  initP45Stage()
  // P45 链路（箭头即 signal flow）：
  // source → analyser → 10 段 EQ → [变调] → [混响干/湿汇流] → 机型校准 → 暖化
  //        → 低频补偿 → 黑胶 → panner → [宽度旁路 | M/S 矩阵] → 耳机串扰 → 限幅 → 总增益
  //
  // 与 P44 的差别只有两个位置：
  //   · 混响汇流后不再直接进"压缩器"，改走完整条音效链 —— 原来那个压缩器是
  //     DynamicsCompressor 的默认参数（−24dB / 12:1），等于每首歌常年被压扁。
  //   · 新增的四级都在档位为 0 时整条旁路，逐样本等价于没插这些节点。
  mediaSource = audioContext.createMediaElementSource(audio)
  mediaSource.connect(analyser)
  analyser.connect(biquads.get(`hz${freqs[0]}`)!)
  const lastBiquadFilter = (biquads.get(`hz${freqs.at(-1)!}`)!)
  lastBiquadFilter.connect(convolverSourceGainNode)
  lastBiquadFilter.connect(convolver)
  reverbSum.connect(toneStage.input)
  toneStage.output.connect(warmth.input)
  warmth.output.connect(bassEnhancer.input)
  bassEnhancer.output.connect(vinyl.input)
  vinyl.output.connect(panner)
  panner.connect(widthBypassGain)
  panner.connect(widthMatrix.input)
  widthMatrix.output.connect(widthWetGain)
  widthBypassGain.connect(crossfeed.input)
  widthWetGain.connect(crossfeed.input)
  crossfeed.output.connect(finalLimiter)
  finalLimiter.connect(gainNode)
  outAnalyser = audioContext.createAnalyser()
  outAnalyser.fftSize = 2048
  gainNode.connect(outAnalyser)
  outAnalyser.connect(audioContext.destination)

  // 音频输出设备改变时刷新 audio node 连接
  window.app_event.on('playerDeviceChanged', handleMediaListChange)

  // 调试桥：把图元模块挂出去，探针用 OfflineAudioContext 跑的是同一份实现。
  // 只挂引用，不改任何行为；与 lxData.audio 同类
  if (window.lxData) {
    window.lxData.audioGraph = {
      clampWidth,
      createBassEnhancer,
      createCrossfeed,
      createLimiter,
      createToneStage,
      createVinyl,
      createWarmth,
      createWidthMatrix,
      detectToneProfile,
      driveCompensation,
      makeDriveCurve,
      makeRectifyCurve,
      makeVinylCurve,
      makeWarmthCurve,
      rampParam,
      TONE_PROFILES,
      widthDirectCross,
      getSoundChainState,
      getOutputLevel,
    }
  }

  // audio.addEventListener('playing', connectAudioNode)
  // audio.addEventListener('pause', disconnectAudioNode)
  // audio.addEventListener('waiting', disconnectAudioNode)
  // audio.addEventListener('emptied', disconnectAudioNode)
  // if (!audio.paused) connectAudioNode()
}

const handleMediaListChange = () => {
  mediaSource.disconnect()
  mediaSource.connect(analyser)
}

// let isConnected = true
// const connectAudioNode = () => {
//   if (isConnected) return
//   console.log('connect Node')
//   mediaSource.connect(analyser)
//   isConnected = true
//   if (pitchShifterNodeTempValue == 1 && pitchShifterNodeLoadStatus == 'connected') {
//     disconnectPitchShifterNode()
//   }
// }

// const disconnectAudioNode = () => {
//   if (!isConnected) return
//   console.log('disconnect Node')
//   mediaSource.disconnect()
//   isConnected = false
//   if (pitchShifterNodeTempValue == 1 && pitchShifterNodeLoadStatus == 'connected') {
//     disconnectPitchShifterNode()
//   }
// }

export const getAudioContext = () => {
  initAdvancedAudioFeatures()
  return audioContext
}

let unsubMediaListChangeEvent: (() => void) | null = null
export const setMaxOutputChannelCount = (enable: boolean) => {
  if (enable) {
    initAdvancedAudioFeatures()
    audioContext.destination.channelCountMode = 'max'
    audioContext.destination.channelCount = audioContext.destination.maxChannelCount
    // navigator.mediaDevices.addEventListener('devicechange', handleMediaListChange)
    if (!unsubMediaListChangeEvent) {
      let handleMediaListChange = () => {
        setMaxOutputChannelCount(true)
      }
      window.app_event.on('playerDeviceChanged', handleMediaListChange)
      unsubMediaListChangeEvent = () => {
        window.app_event.off('playerDeviceChanged', handleMediaListChange)
        unsubMediaListChangeEvent = null
      }
    }
  } else {
    unsubMediaListChangeEvent?.()
    if (audioContext && audioContext.destination.channelCountMode != 'explicit') {
      audioContext.destination.channelCount = defaultChannelCount
      // audioContext.destination.channelInterpretation
      audioContext.destination.channelCountMode = 'explicit'
    }
  }
}

export const getAnalyser = (): AnalyserNode | null => {
  initAdvancedAudioFeatures()
  return analyser
}

export const getBiquadFilter = () => {
  initAdvancedAudioFeatures()
  return biquads
}

// let isConvolverConnected = false
export const setConvolver = (buffer: AudioBuffer | null, mainGain: number, sendGain: number) => {
  initAdvancedAudioFeatures()

  const apply = () => {
    convolver.buffer = buffer
    if (buffer) {
      rampParam(audioContext, convolverSourceGainNode.gain, mainGain, 0.06)
      rampParam(audioContext, convolverOutputGainNode.gain, sendGain, 0.06)
    } else {
      rampParam(audioContext, convolverSourceGainNode.gain, 1, 0.06)
      rampParam(audioContext, convolverOutputGainNode.gain, 0, 0.06)
    }
  }

  if (convolverSwapTimer) {
    clearTimeout(convolverSwapTimer)
    convolverSwapTimer = null
  }
  // 换脉冲时直接替 buffer 会把混响尾音硬切掉（阶跃 → click），
  // 所以先让湿声 60ms 淡到 0，换完再淡回目标值。
  // 首次加载 / 本来就没在出声时不必等，直接设。
  const isRinging = convolver.buffer != null && convolverOutputGainNode.gain.value > 0.01
  if (!isRinging) {
    apply()
    return
  }
  rampParam(audioContext, convolverOutputGainNode.gain, 0, 0.06)
  convolverSwapTimer = setTimeout(() => {
    convolverSwapTimer = null
    apply()
  }, 70)
}

export const setConvolverMainGain = (gain: number) => {
  initAdvancedAudioFeatures()
  if (Math.abs(convolverSourceGainNode.gain.value - gain) < 0.001) return
  rampParam(audioContext, convolverSourceGainNode.gain, gain, 0.04)
}

export const setConvolverSendGain = (gain: number) => {
  initAdvancedAudioFeatures()
  if (Math.abs(convolverOutputGainNode.gain.value - gain) < 0.001) return
  rampParam(audioContext, convolverOutputGainNode.gain, gain, 0.04)
}

/**
 * P36 · 声场宽度（中侧加宽）。
 * @param width 0–2，1 为原样，0 为单声道，2 为侧信号加倍
 * @param enable 关闭时整条走旁路
 */
export const setSoundWidth = (width: number, enable: boolean) => {
  initAdvancedAudioFeatures()
  const w = clampWidth(width)
  // 「原样」这个位置必须走旁路，不能交给矩阵：
  // 矩阵对立体声是恒等变换，但单声道源在 splitter 里只有一个口有信号，w=1 会掉成左声道单边。
  const wet = enable && Math.abs(w - 1) > 0.005
  if (wet) widthMatrix.setWidth(w)
  rampParam(audioContext, widthBypassGain.gain, wet ? 0 : 1, 0.08)
  rampParam(audioContext, widthWetGain.gain, wet ? 1 : 0, 0.08)
}

export const setBiquadGain = (key: `hz${Freqs}`, gain: number) => {
  initAdvancedAudioFeatures()
  const filter = biquads.get(key)
  if (!filter) return
  rampParam(audioContext, filter.gain, gain, 0.04)
}

/**
 * P36 · 黑胶底噪与抖动。amount 0–1，0 时整条旁路。
 * 注意这是「故意加噪声」的效果，UI 上要写清楚，否则会被当成播放器故障。
 */
export const setVinylAmount = (amount: number) => {
  initAdvancedAudioFeatures()
  vinyl.setAmount(amount)
}

/** 探针读回用：默认档必须 bypass=1 / wet=0 / vinyl=0（等价于没插这几条支路） */
export function getSoundChainState() {
  return {
    bypass: widthBypassGain?.gain.value ?? null,
    wet: widthWetGain?.gain.value ?? null,
    width: widthMatrix?.getWidth() ?? 1,
    vinyl: vinyl?.getAmount() ?? null,
    // P45 四级：面板与探针都要能读回"到底挂上了没有"
    warmth: warmth?.getAmount() ?? null,
    bass: bassEnhancer?.getAmount() ?? null,
    crossfeed: crossfeed?.getAmount() ?? null,
    tone: toneStage?.getAmount() ?? null,
  }
}

/**
 * P45 · 暖化（磁带/电子管并联饱和）。amount 0–1，0 为整级旁路。
 */
export const setWarmthAmount = (amount: number) => {
  initAdvancedAudioFeatures()
  warmth.setAmount(amount)
}

/**
 * P45 · 低频补偿。只造 2 次谐波，不动基频；小喇叭上"听得见低音"，大设备上反而容易糊，
 * 所以默认 0，由机型校准给出推荐档位。
 */
export const setBassAmount = (amount: number) => {
  initAdvancedAudioFeatures()
  bassEnhancer.setAmount(amount)
}

/** P45 · 耳机串扰。音箱必须为 0：音箱本来就有串音。 */
export const setCrossfeedAmount = (amount: number) => {
  initAdvancedAudioFeatures()
  crossfeed.setAmount(amount)
}

/** P45 · 机型校准档案。传 'off' 时整级旁路（与改造前逐样本一致）。 */
export const setToneProfile = (id: string) => {
  initAdvancedAudioFeatures()
  toneStage.setProfile(TONE_PROFILES[id] ? id : 'off')
}

/**
 * P45 · 按当前输出设备名猜档案，返回猜到的 id（不改设置）。
 * 只在用户点「自动识别」时调用 —— 设备名可被用户任意改，后台自动切太容易切错。
 */
export const guessToneProfile = async(): Promise<string> => {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const currentId = appSetting['player.mediaDeviceId']
    const outputs = devices.filter(d => d.kind === 'audiooutput')
    const hit = currentId && currentId != 'default'
      ? outputs.find(d => d.deviceId == currentId)
      : outputs.find(d => d.deviceId == 'default') ?? outputs[0]
    return detectToneProfile(hit?.label ?? '')
  } catch {
    return 'off'
  }
}

/**
 * 端到端「到底有没有声音」：总增益之后取一段时域波形算 RMS。
 *
 * 链上任何一处接错（漏连、增益归零、splitter 通道错位、滤波把频段掐没了）
 * 最终都会表现为这里读不到能量。0 意味着静音，>0.001 就说明信号真的走到了输出端。
 */
export function getOutputLevel() {
  if (!outAnalyser) return null
  const buf = new Float32Array(outAnalyser.fftSize)
  outAnalyser.getFloatTimeDomainData(buf)
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  return Math.sqrt(sum / buf.length)
}

let pannerInfo = {
  x: 0,
  y: 0,
  z: 0,
  soundR: 0.5,
  rad: 0,
  speed: 1,
  intv: null as NodeJS.Timeout | null,
}
const setPannerXYZ = (nx: number, ny: number, nz: number, dur = 0.03) => {
  pannerInfo.x = nx
  pannerInfo.y = ny
  pannerInfo.z = nz
  const x = nx * pannerInfo.soundR
  const y = ny * pannerInfo.soundR
  const z = nz * pannerInfo.soundR
  // 原来是在 setInterval 里直写 position，采样点之间是阶跃 —— 声像走起来有「跳格」感。
  // 改成从当前值线性插值到目标，两步之间被连成一条斜线。
  const now = audioContext.currentTime
  const end = now + dur
  const pairs: Array<[AudioParam, number]> = [
    [panner.positionX, x],
    [panner.positionY, y],
    [panner.positionZ, z],
  ]
  for (const [param, value] of pairs) {
    const from = param.value
    param.cancelScheduledValues(now)
    param.setValueAtTime(from, now)
    param.linearRampToValueAtTime(value, end)
  }
}
export const setPannerSoundR = (r: number) => {
  pannerInfo.soundR = r
}

export const setPannerSpeed = (speed: number) => {
  pannerInfo.speed = speed
  if (pannerInfo.intv) startPanner()
}
export const stopPanner = () => {
  if (pannerInfo.intv) {
    clearInterval(pannerInfo.intv)
    pannerInfo.intv = null
    pannerInfo.rad = 0
  }
  if (!audioContext) return
  pannerInfo.x = 0
  pannerInfo.y = 0
  pannerInfo.z = 0
  rampParam(audioContext, panner.positionX, 0, 0.12)
  rampParam(audioContext, panner.positionY, 0, 0.12)
  rampParam(audioContext, panner.positionZ, 0, 0.12)
}

// 旋转的采样间隔。改造前是 speed*10ms 一帧（speed 小到 2ms、大到 50ms），
// 固定成 30ms 后每帧转过的角度按 speed 折算，一圈总时长与原来逐毫秒一致。
const PANNER_STEP_MS = 30
export const startPanner = () => {
  initAdvancedAudioFeatures()
  if (pannerInfo.intv) {
    clearInterval(pannerInfo.intv)
    pannerInfo.intv = null
    pannerInfo.rad = 0
  }
  pannerInfo.intv = setInterval(() => {
    pannerInfo.rad += PANNER_STEP_MS / Math.max(pannerInfo.speed * 10, 1)
    if (pannerInfo.rad > 360) pannerInfo.rad -= 360
    const rad = pannerInfo.rad * Math.PI / 180
    setPannerXYZ(Math.sin(rad), Math.cos(rad), Math.cos(rad))
  }, PANNER_STEP_MS)
}

let isConnected = true
const connectNode = () => {
  if (isConnected) return
  console.log('connect Node')
  analyser?.connect(biquads.get(`hz${freqs[0]}`)!)
  isConnected = true
  if (pitchShifterNodeTempValue == 1 && pitchShifterNodeLoadStatus == 'connected') {
    disconnectPitchShifterNode()
  }
}
const disconnectNode = () => {
  if (!isConnected) return
  console.log('disconnect Node')
  analyser?.disconnect()
  isConnected = false
  if (pitchShifterNodeTempValue == 1 && pitchShifterNodeLoadStatus == 'connected') {
    disconnectPitchShifterNode()
  }
}
const connectPitchShifterNode = () => {
  console.log('connect Pitch Shifter Node')
  audio!.addEventListener('playing', connectNode)
  audio!.addEventListener('pause', disconnectNode)
  audio!.addEventListener('waiting', disconnectNode)
  audio!.addEventListener('emptied', disconnectNode)
  if (audio!.paused) disconnectNode()

  const lastBiquadFilter = (biquads.get(`hz${freqs.at(-1)!}`)!)
  lastBiquadFilter.disconnect()
  lastBiquadFilter.connect(pitchShifterNode)

  pitchShifterNode.connect(convolver)
  pitchShifterNode.connect(convolverSourceGainNode)
  // convolverDynamicsCompressor.disconnect(panner)
  // convolverDynamicsCompressor.connect(pitchShifterNode)
  // pitchShifterNode.connect(panner)
  pitchShifterNodeLoadStatus = 'connected'
  pitchShifterNodePitchFactor.value = pitchShifterNodeTempValue
}
const disconnectPitchShifterNode = () => {
  console.log('disconnect Pitch Shifter Node')
  const lastBiquadFilter = (biquads.get(`hz${freqs.at(-1)!}`)!)
  lastBiquadFilter.disconnect()
  lastBiquadFilter.connect(convolver)
  lastBiquadFilter.connect(convolverSourceGainNode)
  pitchShifterNodeLoadStatus = 'unconnect'

  audio!.removeEventListener('playing', connectNode)
  audio!.removeEventListener('pause', disconnectNode)
  audio!.removeEventListener('waiting', disconnectNode)
  audio!.removeEventListener('emptied', disconnectNode)
  connectNode()
}
const loadPitchShifterNode = () => {
  pitchShifterNodeLoadStatus = 'loading'
  initAdvancedAudioFeatures()
  // source -> analyser -> biquadFilter -> audioWorklet(pitch shifter) -> [(convolver & convolverSource)->convolverDynamicsCompressor] -> panner -> gain
  void audioContext.audioWorklet.addModule(new URL(
    /* webpackChunkName: 'pitch_shifter.audioWorklet' */
    './pitch-shifter/phase-vocoder.js',
    import.meta.url,
  )).then(() => {
    console.log('pitch shifter audio worklet loaded')
    // https://github.com/olvb/phaze/issues/26#issuecomment-1574629971
    pitchShifterNode = new AudioWorkletNode(audioContext, 'phase-vocoder-processor', { outputChannelCount: [2] })
    let pitchFactorParam = pitchShifterNode.parameters.get('pitchFactor')
    if (!pitchFactorParam) return
    pitchShifterNodePitchFactor = pitchFactorParam
    pitchShifterNodeLoadStatus = 'unconnect'
    if (pitchShifterNodeTempValue == 1) return

    connectPitchShifterNode()
  })
}

export const setPitchShifter = (val: number) => {
  // console.log('setPitchShifter', val)
  pitchShifterNodeTempValue = val
  switch (pitchShifterNodeLoadStatus) {
    case 'loading':
      break
    case 'none':
      loadPitchShifterNode()
      break
    case 'connected':
      // a: 1 = 半音
      // value = 2 ** (a / 12)
      pitchShifterNodePitchFactor.value = val
      break
    case 'unconnect':
      connectPitchShifterNode()
      break
  }
}

export const hasInitedAdvancedAudioFeatures = (): boolean => audioContext != null

export const setResource = (src: string) => {
  if (!audio) return
  pendingStart = Boolean(src)
  audio.src = src
}

export const setPlay = () => {
  pendingStart = false
  // Chrome 在 src 被换掉（切歌 setResource）时会中断上一条 play() 请求并 reject 一个
  // AbortError（"The play() request was interrupted by a new load request"，见 goo.gl/iDlk2j）。
  // 这是预期竞态而非故障：不 catch 会以 unhandled rejection 冒到 webpack 错误覆盖层，
  // 用户就看到满屏红字。这里吞掉即可，播放状态由后续 load/playing 事件驱动。
  void audio?.play()?.catch(() => {})
}

export const setPause = () => {
  pendingStart = false
  audio?.pause()
}

export const setStop = () => {
  pendingStart = false
  if (audio) {
    audio.src = ''
    audio.removeAttribute('src')
  }
}

export const isEmpty = (): boolean => !audio?.src

export const setLoopPlay = (isLoop: boolean) => {
  if (audio) audio.loop = isLoop
}

export const getPlaybackRate = (): number => {
  return audio?.defaultPlaybackRate ?? 1
}

export const setPlaybackRate = (rate: number) => {
  if (!audio) return
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
}

export const setPreservesPitch = (preservesPitch: boolean) => {
  if (!audio) return
  audio.preservesPitch = preservesPitch
}

export const getMute = (): boolean => {
  return audio?.muted ?? false
}

export const setMute = (isMute: boolean) => {
  if (audio) audio.muted = isMute
}

export const getCurrentTime = () => {
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  return audio?.currentTime || 0
}

export const setCurrentTime = (time: number) => {
  if (audio) audio.currentTime = time
}

export const setMediaDeviceId = async(mediaDeviceId: string): Promise<void> => {
  if (!audio) return
  return audio.setSinkId(mediaDeviceId)
}

export const setVolume = (volume: number) => {
  if (audio) audio.volume = volume
}

export const getDuration = () => {
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  return audio?.duration || 0
}

// export const getPlaybackRate = () => {
//   return audio?.playbackRate ?? 1
// }

type Noop = () => void

export const onPlaying = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('playing', callback)
  return () => {
    audio?.removeEventListener('playing', callback)
  }
}

export const onPause = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio?.addEventListener('pause', callback)
  return () => {
    audio?.removeEventListener('pause', callback)
  }
}

export const onEnded = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('ended', callback)
  return () => {
    audio?.removeEventListener('ended', callback)
  }
}

export const onError = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('error', callback)
  return () => {
    audio?.removeEventListener('error', callback)
  }
}

export const onLoadeddata = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('loadeddata', callback)
  return () => {
    audio?.removeEventListener('loadeddata', callback)
  }
}

export const onLoadstart = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('loadstart', callback)
  return () => {
    audio?.removeEventListener('loadstart', callback)
  }
}

export const onCanplay = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('canplay', callback)
  return () => {
    audio?.removeEventListener('canplay', callback)
  }
}

export const onEmptied = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('emptied', callback)
  return () => {
    audio?.removeEventListener('emptied', callback)
  }
}

export const onTimeupdate = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('timeupdate', callback)
  return () => {
    audio?.removeEventListener('timeupdate', callback)
  }
}

// 缓冲中
export const onWaiting = (callback: Noop) => {
  if (!audio) throw new Error('audio not defined')

  audio.addEventListener('waiting', callback)
  return () => {
    audio?.removeEventListener('waiting', callback)
  }
}

// 可见性改变
export const onVisibilityChange = (callback: Noop) => {
  document.addEventListener('visibilitychange', callback)
  return () => {
    document.removeEventListener('visibilitychange', callback)
  }
}


export const getErrorCode = () => {
  return audio?.error?.code
}
