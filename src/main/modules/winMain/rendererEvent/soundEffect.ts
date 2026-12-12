// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { STORE_NAMES } from '@common/constants'
import { WIN_MAIN_RENDERER_EVENT_NAME } from '@common/ipcNames'
import { mainOn, mainHandle } from '@common/mainIpc'
import getStore from '@main/utils/store'
import { shell } from 'electron'
import { spawn } from 'node:child_process'

// 常见音效控制面板的 AppUserModelID。
// PackageFamilyName 由发布者证书决定、不含版本号，因此跨机器/跨版本稳定；
// 杜比、DTS 只在装了对应应用时才有意义，缺失时由上层隐藏。
const AUDIO_PANELS: Record<string, string> = {
  nahimic: 'A-Volute.Nahimic_w2gh52qy24etm!App',
  realtek: 'RealtekSemiconductorCorp.RealtekAudioControl_dt26b99r8h8gj!App',
  dolby: 'DolbyLaboratories.DolbyAccess_rz1tebttyb220!App',
  dts: 'DTSEXPERIENCESOUNDUNBOUND.DTSAudioControl_zv454d9z7n4jc!App',
}

const openAudioPanel = async(panel: string) => {
  if (process.platform !== 'win32') throw new Error('unsupported platform')
  // Windows 自带的声音设置走 ms-settings 协议，无需外部程序。
  // 注意不能用 @common/utils/electron 的 openUrl —— 它只放行 http(s)。
  if (panel === 'windows') {
    await shell.openExternal('ms-settings:sound')
    return
  }
  const aumid = AUDIO_PANELS[panel]
  if (!aumid) throw new Error(`unknown audio panel: ${panel}`)
  // shell:AppsFolder 只有 explorer 能稳定解析，shell.openExternal 对 UWP 并不可靠
  await new Promise<void>((resolve, reject) => {
    const child = spawn('explorer.exe', [`shell:AppsFolder\\${aumid}`], { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.unref()
    // explorer 成功时不产生任何输出，只能等一小段时间确认没有立即报错
    setTimeout(resolve, 300)
  })
}

export default () => {
  mainHandle<string>(WIN_MAIN_RENDERER_EVENT_NAME.open_audio_panel, async({ params: panel }) => {
    return openAudioPanel(panel)
  })

  mainHandle<LX.SoundEffect.EQPreset[]>(WIN_MAIN_RENDERER_EVENT_NAME.get_sound_effect_eq_preset, async() => {
    return getStore(STORE_NAMES.SOUND_EFFECT).get('eqPreset') as LX.SoundEffect.EQPreset[] | null ?? []
  })
  mainOn<LX.SoundEffect.EQPreset[]>(WIN_MAIN_RENDERER_EVENT_NAME.save_sound_effect_eq_preset, ({ params }) => {
    getStore(STORE_NAMES.SOUND_EFFECT).set('eqPreset', params)
  })

  mainHandle<LX.SoundEffect.ConvolutionPreset[]>(WIN_MAIN_RENDERER_EVENT_NAME.get_sound_effect_convolution_preset, async() => {
    return getStore(STORE_NAMES.SOUND_EFFECT).get('convolutionPreset') as LX.SoundEffect.ConvolutionPreset[] | null ?? []
  })
  mainOn<LX.SoundEffect.ConvolutionPreset[]>(WIN_MAIN_RENDERER_EVENT_NAME.save_sound_effect_convolution_preset, ({ params }) => {
    getStore(STORE_NAMES.SOUND_EFFECT).set('convolutionPreset', params)
  })

  // mainHandle<LX.SoundEffect.PitchShifterPreset[]>(WIN_MAIN_RENDERER_EVENT_NAME.get_sound_effect_pitch_shifter_preset, async() => {
  //   return getStore(STORE_NAMES.SOUND_EFFECT).get('pitchShifterPreset') as LX.SoundEffect.PitchShifterPreset[] | null ?? []
  // })
  // mainOn<LX.SoundEffect.PitchShifterPreset[]>(WIN_MAIN_RENDERER_EVENT_NAME.save_sound_effect_pitch_shifter_preset, ({ params }) => {
  //   getStore(STORE_NAMES.SOUND_EFFECT).set('pitchShifterPreset', params)
  // })
}
