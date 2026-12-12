// Modified by 音枢 Sonar Hub on 2026-11-26
// P47 · 音效引擎拆分
/**
 * 透明限幅器：链路末端的最后一道保险。
 */

/**
 * 透明限幅器。
 *
 * 上游（lx-music 原始代码）把一个 DynamicsCompressor 直接串在干路上，而且
 * 从没设过参数 —— 也就是用 WebAudio 的默认值在跑：threshold −24dB、ratio 12:1。
 * 这意味着**每首歌常年被一个 12:1 的压缩器压着**，弱势段落被推上来、鼓点被按回去，
 * 动态全平。听感上就是"闷、挤、没层次"，且无论换什么 EQ 都救不回来。
 *
 * 这里改成真正的安全限幅：只在 −1.5dB 以上才动手，20:1、1ms 攻击，
 * 正常节目源几乎碰不到它，碰到时也只是保住不削顶。
 *
 * 为什么 ratio 不设成 Infinity：Chrome 里 ratio 上限 20，超过按 20 处理；
 * 且 DynamicsCompressor 自带软膝与 lookahead，20:1 已足够做 brickwall。
 */
export const createLimiter = (ctx: BaseAudioContext): DynamicsCompressorNode => {
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -1.5
  comp.knee.value = 0
  comp.ratio.value = 20
  comp.attack.value = 0.001
  comp.release.value = 0.12
  return comp
}
