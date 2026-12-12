// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { buildImpulse } from '@renderer/utils/audio/proceduralImpulse'
import { watch } from '@common/utils/vueTools'
import {
  freqs,
  getAudioContext,
  setConvolver,
  setPannerSoundR,
  setPannerSpeed,
  startPanner,
  stopPanner,
  setConvolverMainGain,
  setConvolverSendGain,
  setPitchShifter,
  setBiquadGain,
  setSoundWidth,
  setVinylAmount,
  setBassAmount,
  setCrossfeedAmount,
  setToneProfile,
  setWarmthAmount,
} from '@renderer/plugins/player'
import { eqSettingKey } from '@renderer/utils/audio/effects'

import { appSetting } from '@renderer/store/setting'

// M2：四个「设置存 0–20 档位、DSP 要 0–1 强度」的音效级。四条 watch 完全同构，
// 只有 setter 不同 —— 表驱动，将来加一级只加一行，不会漏掉除以 20。
const AMOUNT_STAGES = [
  ['player.soundEffect.vinyl.amount', setVinylAmount],
  ['player.soundEffect.warmth.amount', setWarmthAmount],
  ['player.soundEffect.bass.amount', setBassAmount],
  ['player.soundEffect.crossfeed.amount', setCrossfeedAmount],
] as const

const cache = new Map<string, AudioBuffer>()
const loadBuffer = async(name: string) => {
  const ctx = getAudioContext()
  const saved = cache.get(name)
  if (saved?.sampleRate === ctx.sampleRate) return saved
  const buffer = buildImpulse(ctx, name)
  if (cache.size >= 3) cache.clear()
  cache.set(name, buffer)
  return buffer
}

export default () => {
  // M2：EQ 十段是「设置 → 节点」的映射，统一收在一个函数里。
  // 改造前十段各有一条 watch，且初始化那一段也各写一次；加了全局旁路之后
  // 还要再乘一个开关 —— 十份代码乘一个开关就是二十份机会写错。
  const applyEqBands = () => {
    const enabled = appSetting['player.soundEffect.biquadFilter.enable']
    for (const hz of freqs) {
      setBiquadGain(`hz${hz}`, enabled ? (Number(appSetting[eqSettingKey(hz)]) || 0) : 0)
    }
  }

  // console.log(appSetting['player.soundEffect.panner.enable'])
  if (appSetting['player.soundEffect.panner.enable']) startPanner()
  setPannerSoundR(appSetting['player.soundEffect.panner.soundR'] / 10)
  setPannerSpeed(2 * (appSetting['player.soundEffect.panner.speed'] / 10))
  applyEqBands()
  if (appSetting['player.soundEffect.convolution.fileName']) {
    void loadBuffer(appSetting['player.soundEffect.convolution.fileName']).then((buffer) => {
      setConvolver(buffer, appSetting['player.soundEffect.convolution.mainGain'] / 10, appSetting['player.soundEffect.convolution.sendGain'] / 10)
    })
  }
  if (appSetting['player.soundEffect.pitchShifter.playbackRate'] != 1) {
    setPitchShifter(appSetting['player.soundEffect.pitchShifter.playbackRate'])
  }
  setSoundWidth(
    appSetting['player.soundEffect.width.value'] / 10,
    appSetting['player.soundEffect.width.enable'],
  )
  setVinylAmount(appSetting['player.soundEffect.vinyl.amount'] / 20)
  // P45：四级新音效。顺序无关（各自独立旁路），但必须在这里落位一次，
  // 否则用户上次退出时挂着的档位在重启后不会生效。
  setToneProfile(appSetting['player.soundEffect.calibration.profile'])
  setWarmthAmount(appSetting['player.soundEffect.warmth.amount'] / 20)
  setBassAmount(appSetting['player.soundEffect.bass.amount'] / 20)
  setCrossfeedAmount(appSetting['player.soundEffect.crossfeed.amount'] / 20)


  watch(() => appSetting['player.soundEffect.panner.enable'], (enable) => {
    if (enable) {
      startPanner()
    } else {
      stopPanner()
    }
  })
  watch(() => appSetting['player.soundEffect.panner.soundR'], (soundR) => {
    setPannerSoundR(soundR / 10)
  })
  watch(() => appSetting['player.soundEffect.panner.speed'], (speed) => {
    setPannerSpeed(2 * (speed / 10))
  })
  watch(() => appSetting['player.soundEffect.convolution.fileName'], (fileName) => {
    setTimeout(() => {
      if (fileName) {
        void loadBuffer(fileName).then((buffer) => {
          setConvolver(buffer, appSetting['player.soundEffect.convolution.mainGain'] / 10, appSetting['player.soundEffect.convolution.sendGain'] / 10)
        })
      } else {
        setConvolver(null, 0, 0)
      }
    })
  })
  watch(() => appSetting['player.soundEffect.convolution.mainGain'], (mainGain) => {
    if (!appSetting['player.soundEffect.convolution.fileName']) return
    setConvolverMainGain(mainGain / 10)
  })
  watch(() => appSetting['player.soundEffect.convolution.sendGain'], (sendGain) => {
    if (!appSetting['player.soundEffect.convolution.fileName']) return
    setConvolverSendGain(sendGain / 10)
  })
  // 十段增益原来各写一次，而且都是 `.gain.value =` 直切 —— 拖滑块是连续的阶跃，
  // 大增益差（比如 ±15dB 换档）时能听到细碎的咔嗒声。统一走 setBiquadGain 的 40ms 渐变。
  // M2：十段 + 总开关共用一个 watch 源 —— 任一段或开关变化都重刷一遍（十次 ramp 可忽略），
  // 这样「关掉 EQ 再打开」不会漏刷任何一段。
  watch(() => [
    appSetting['player.soundEffect.biquadFilter.enable'],
    ...freqs.map(hz => appSetting[eqSettingKey(hz)]),
  ], applyEqBands)

  // P36：声场宽度。开关与数值分开监听，改任一个都按「当前两个值」重算一次
  watch(() => appSetting['player.soundEffect.width.enable'], (enable) => {
    setSoundWidth(appSetting['player.soundEffect.width.value'] / 10, enable)
  })
  watch(() => appSetting['player.soundEffect.width.value'], (value) => {
    setSoundWidth(value / 10, appSetting['player.soundEffect.width.enable'])
  })
  // M2：四个「设置存 0–20 档位、DSP 要 0–1 强度」的音效级。四条 watch 完全同构，
  // 只有 setter 不同 —— 表驱动，将来加一级只加一行，不会漏掉除以 20。
  for (const [key, setAmount] of AMOUNT_STAGES) {
    watch(() => appSetting[key], (value) => {
      setAmount(value / 20)
    })
  }
  watch(() => appSetting['player.soundEffect.calibration.profile'], (profile) => {
    setToneProfile(profile)
  })

  watch(() => appSetting['player.soundEffect.pitchShifter.playbackRate'], (playbackRate) => {
    setPitchShifter(playbackRate)
  })


  // window.key_event.on(HOTKEY_PLAYER.volume_up.action, hotkeyVolumeUp)
  // window.key_event.on(HOTKEY_PLAYER.volume_down.action, hotkeyVolumeDown)
  // window.app_event.on('setPlaybackRate', handleSetPlaybackRate)

  // onBeforeUnmount(() => {
  //   // window.key_event.off(HOTKEY_PLAYER.volume_up.action, hotkeyVolumeUp)
  //   // window.key_event.off(HOTKEY_PLAYER.volume_down.action, hotkeyVolumeDown)
  //   window.app_event.off('setPlaybackRate', handleSetPlaybackRate)
  // })
}
