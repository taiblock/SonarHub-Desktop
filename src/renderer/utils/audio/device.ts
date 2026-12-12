import { setMediaDeviceId } from '@renderer/plugins/player'
import { appSetting, saveMediaDeviceId } from '@renderer/store/setting'

/**
 * 把输出设备切回 `default`。
 *
 * Web Audio 那条链（biquad / convolver / panner / pitch shifter）只在 `default`
 * 设备下参与播放：指定了具体设备时，`setSinkId` 会把音频直接送到那个设备，
 * 整条图被绕开。所以每次动音效参数前都要先确认设备是 default，否则用户会
 * 看到「滑块动了但声音没变」——这是最难自查的一类问题，因为它不报错。
 *
 * 改造前这段在五处各写一遍（设置页、浮层均衡器、环绕、变调、卷积），其中
 * 卷积的 `handleSetPreset` 只写了 `saveMediaDeviceId` 而漏了 `setMediaDeviceId`：
 * 设置里记着 default，实际还在往旧设备送。收敛成一处后这类漏写不会再出现。
 *
 * @returns 是否真的发生了切换
 */
export const ensureDefaultDevice = async(): Promise<boolean> => {
  if (appSetting['player.mediaDeviceId'] === 'default') return false
  // 设备可能已经被拔掉，切不过去也不该拦着用户改参数 —— 参数先落盘，下次播放生效
  await setMediaDeviceId('default').catch(_ => _)
  saveMediaDeviceId('default')
  return true
}
