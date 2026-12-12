<!-- Modified by lx-optimize on 2026-11-24 -->
<!-- P38 舞台动效层：Canvas 2D 画的漂浮几何 / 上浮光尘 / 逐词绽放的烟花。
     它和歌词是两层：canvas 在文字下面，所以花是「在字后面开」。
     画面只由音乐时间决定（位置是解析解），暂停就静止，拖动进度条也立刻对得上。 -->
<template lang="pug">
canvas(
  ref="dom_canvas"
  :class="$style.canvas"
  :data-fx="mode"
  data-p38="fx"
  aria-hidden="true"
)
</template>

<script>
import { onBeforeUnmount, onMounted, ref, watch } from '@common/utils/vueTools'
import { getCurrentTime } from '@renderer/plugins/player'
import { lyric } from '@renderer/store/player/lyric'
import { appSetting } from '@renderer/store/setting'
import { beatEnvelope, luminance, meteorAt, moteAt, ornamentAt, parseCssColor, planMeteors, planMotes, planOrnaments, writeLaunch, writeStars } from '@renderer/utils/lyricStage/atmosphere'

const TAU = Math.PI * 2
// 一朵花最多烧这么久：超过就可以整段跳过，不用逐颗判断
const BURST_LIFE = 2.6

const mix = (a, b, k) => [
  Math.round(a[0] + (b[0] - a[0]) * k),
  Math.round(a[1] + (b[1] - a[1]) * k),
  Math.round(a[2] + (b[2] - a[2]) * k),
]

// 预渲染一张径向渐变的光点：每帧上百次 drawImage 比上百次 createRadialGradient 便宜得多
const makeSprite = (rgb) => {
  const canvas = document.createElement('canvas')
  const radius = 32
  canvas.width = radius * 2
  canvas.height = radius * 2
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius)
  grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`)
  grad.addColorStop(0.28, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.55)`)
  grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, radius * 2, radius * 2)
  return canvas
}

// 锐利版：核心实、边缘断得快。烟花头用它，拖尾用柔和那张
const makeSharp = (rgb) => {
  const canvas = document.createElement('canvas')
  const radius = 32
  canvas.width = radius * 2
  canvas.height = radius * 2
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius)
  grad.addColorStop(0, 'rgba(255,255,255,0.92)')
  grad.addColorStop(0.24, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.8)`)
  grad.addColorStop(0.5, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.14)`)
  grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, radius * 2, radius * 2)
  return canvas
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

const drawShape = (ctx, shape, x, y, size, rot) => {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.beginPath()
  switch (shape) {
    case 'ring':
      ctx.arc(0, 0, size, 0, TAU)
      break
    case 'triangle':
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.92, size * 0.62)
      ctx.lineTo(-size * 0.92, size * 0.62)
      ctx.closePath()
      break
    case 'cross':
      ctx.moveTo(-size, 0)
      ctx.lineTo(size, 0)
      ctx.moveTo(0, -size)
      ctx.lineTo(0, size)
      break
    case 'diamond':
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.72, 0)
      ctx.lineTo(0, size)
      ctx.lineTo(-size * 0.72, 0)
      ctx.closePath()
      break
    case 'arc':
      ctx.arc(0, 0, size, -0.6, Math.PI * 0.92)
      break
    default:
      ctx.moveTo(-size, 0)
      ctx.lineTo(size, 0)
  }
  ctx.stroke()
  ctx.restore()
}

// 二分：第一朵「还没烧完」的花。一首歌几百朵，不这么找的话每帧都要从第 0 朵数起
const firstLiveBurst = (bursts, time) => {
  const edge = time - BURST_LIFE
  let low = 0
  let high = bursts.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (bursts[mid].at < edge) low = mid + 1
    else high = mid
  }
  return low
}

export default {
  name: 'LyricStageFx',
  props: {
    // drift = 只用漂浮与光尘；firework = 再加逐词绽放
    mode: {
      type: String,
      default: 'drift',
    },
    bursts: {
      type: Array,
      default: () => [],
    },
    onsets: {
      type: Array,
      default: () => [],
    },
    // 当前行的屏幕矩形（相对舞台），用来在字后面点一盏灯
    anchor: {
      type: Object,
      default: null,
    },
  },
  setup(props) {
    const dom_canvas = ref(null)

    let ctx = null
    let rafId = 0
    let dirty = true
    let lastDrawn = -1
    let width = 0
    let height = 0
    let unit = 0
    let sprites = null
    let dark = true
    let tintText = 'rgba(236,240,250,'
    let tintKey = ''
    let ornaments = []
    let motes = []
    let meteors = []
    let observer = null
    let slowTick = 0
    const stars = []
    const launches = []

    const readPalette = () => {
      const cs = getComputedStyle(document.body)
      // 明暗要看**画布色**：--color-1000 是文字色（浅色主题下它是深灰），拿它判会把白底当成黑底，
      // 粒子就会用加色混合画在白纸上——一片糊
      const rawCanvas = cs.getPropertyValue('--color-canvas')
      const rawTheme = cs.getPropertyValue('--color-theme')
      const bg = parseCssColor(rawCanvas) ?? parseCssColor(cs.getPropertyValue('--color-primary'))
      const theme = parseCssColor(rawTheme) ?? [78, 116, 232]
      const key = `${rawCanvas}|${rawTheme}`
      // 主题没变就别重建 sprite：这一步要新建 canvas，一秒一次也浪费
      if (key === tintKey) return
      tintKey = key
      const background = bg ?? [24, 27, 32]
      dark = luminance(background) < 0.5
      // 主题色可能和底色几乎一样（黑白主题就是这样）：贴太近就换成底色的反色，
      // 否则粒子和背景糊成一色，等于没画
      const tint = Math.abs(luminance(theme) - luminance(background)) < 0.3
        ? mix(dark ? [236, 240, 250] : [28, 32, 42], theme, 0.18)
        : theme
      tintText = `rgba(${tint[0]},${tint[1]},${tint[2]},`
      sprites = {
        main: makeSprite(tint),
        // 偏白的那一张：星核与近处光尘用它，才有「烧」的感觉
        hot: makeSprite(mix(tint, [255, 255, 255], 0.62)),
        // 锐利的星点：烟花头必须小而实，用上面那种大光斑画出来是雾不是星
        spark: makeSharp(mix(tint, [255, 255, 255], 0.42)),
      }
      dirty = true
    }

    const timeOf = () => getCurrentTime() + (lyric.offset + lyric.tempOffset) / 1000

    const resize = () => {
      const canvas = dom_canvas.value
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      unit = Math.min(width, height)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dirty = true
    }

    const sprite = (image, x, y, radius, alpha) => {
      if (alpha <= 0.004 || radius <= 0) return
      ctx.globalAlpha = alpha > 1 ? 1 : alpha
      ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2)
    }

    const paint = (time) => {
      if (!ctx || !sprites) return
      const beat = props.mode === 'firework' ? beatEnvelope(props.onsets, time) : 0
      ctx.clearRect(0, 0, width, height)
      // 暗底用加色混合才有「发光」；亮底上加色会把画面洗白，改回正常混合
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'

      // 0) 夜空气氛：三团大而极淡的光斑做底。纯黑底上粒子像撒在屏幕上，
      //    有底光才有纵深（位置写死，不参与节拍，免得整片背景跟着闪）
      sprite(sprites.main, width * 0.5, height * 0.06, unit * 1.05, dark ? 0.085 : 0.04)
      sprite(sprites.main, width * 0.12, height * 0.82, unit * 0.85, dark ? 0.07 : 0.03)
      sprite(sprites.main, width * 0.9, height * 0.34, unit * 0.7, dark ? 0.055 : 0.025)

      // 1) 漂浮的描边几何：几乎看不见，但让画面一直在动
      ctx.lineWidth = 1
      ctx.strokeStyle = tintText + '1)'
      // 亮底下所有线条都会「显影」：同一档 alpha 在浅色画布上比暗底清楚一倍，
      // 不压下去就成了一幅几何草图压在歌词上
      const toneGain = dark ? 1 : 0.42
      for (const item of ornaments) {
        const pose = ornamentAt(item, time, beat)
        ctx.globalAlpha = pose.alpha * toneGain
        drawShape(ctx, pose.shape, pose.x * width, pose.y * height, pose.size * unit, pose.rot)
      }

      // 2) 上浮的光尘
      for (const mote of motes) {
        const pose = moteAt(mote, time)
        sprite(sprites.main, pose.x * width, pose.y * height, pose.size * unit, pose.alpha * (dark ? 0.95 : 0.5))
      }

      // 2.5) 流星：一道由几个点连成的斜划，尾巴比头暗
      for (const meteor of meteors) {
        const pose = meteorAt(meteor, time)
        if (!pose) continue
        const dx = pose.len * 0.42
        const dy = pose.len * 0.42 * pose.slope
        for (let k = 0; k < 7; k++) {
          const back = k / 7
          const fade = (1 - back) * (1 - back)
          sprite(
            k === 0 ? sprites.hot : sprites.main,
            (pose.x - dx * back) * width,
            (pose.y - dy * back) * height,
            unit * (0.0055 - 0.0038 * back),
            pose.alpha * fade * (dark ? 1 : 0.6),
          )
        }
      }

      // 3) 烟花：只从「还在烧的那一朵」开始，前面的整段跳过
      if (props.mode === 'firework') {
        const bursts = props.bursts
        for (let i = firstLiveBurst(bursts, time); i < bursts.length; i++) {
          const burst = bursts[i]
          if (burst.at > time) break
          stars.length = 0
          launches.length = 0
          writeStars(burst, time, stars)
          writeLaunch(burst, time, launches)
          for (const point of launches) {
            sprite(sprites.hot, point.x * width, point.y * height, point.size * unit * 2.6, point.alpha * 0.9)
          }
          for (const star of stars) {
            const radius = star.size * unit * 3.2
            // 从尾到头画：越早越小越暗，头一点最亮。三段才看得出方向
            sprite(sprites.main, star.tx * width, star.ty * height, radius * 0.5, star.alpha * 0.22)
            sprite(sprites.main, star.qx * width, star.qy * height, radius * 0.75, star.alpha * 0.4)
            sprite(star.hue > 0.6 ? sprites.hot : sprites.spark, star.x * width, star.y * height, radius * 0.85, star.alpha)
          }
          // 中心：起爆那一下极亮，然后缩成一小团余烬慢慢灭。
          // 没有它，星飞出去之后中心是空的，花就散了
          const flash = time - burst.at
          if (flash >= 0 && flash < 0.95) {
            const k = clamp01(1 - flash / 0.95)
            sprite(
              sprites.hot,
              burst.x * width,
              burst.y * height,
              unit * (0.05 + 0.26 * k * k) * burst.power,
              k * k * 0.85,
            )
          }
        }
      }

      // 4) 当前行背后的一盏灯：字的对比度靠它顶住，整块画面也有了焦点
      const anchor = props.anchor
      if (anchor) {
        sprite(
          sprites.main,
          (anchor.x + anchor.w / 2) * width,
          (anchor.y + anchor.h / 2) * height,
          Math.max(anchor.w * 0.55, unit * 0.5),
          (dark ? 0.2 : 0.09) + beat * 0.12,
        )
      }

      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    const tick = () => {
      rafId = window.requestAnimationFrame(tick)
      // 每秒摸一次主题：切主题时 canvas 不会重挂载，颜色得自己跟上
      if (++slowTick >= 60) {
        slowTick = 0
        readPalette()
      }
      const time = timeOf()
      if (!dirty && time === lastDrawn) return
      dirty = false
      lastDrawn = time
      paint(time)
    }

    onMounted(() => {
      // 关掉动效的人不该被 canvas 拖着跑
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      readPalette()
      ornaments = planOrnaments('p38-ornaments')
      motes = planMotes('p38-motes')
      meteors = planMeteors('p38-meteors')
      resize()
      if (dom_canvas.value) {
        observer = new ResizeObserver(resize)
        observer.observe(dom_canvas.value)
      }
      rafId = window.requestAnimationFrame(tick)
    })

    // 暂停时档位 / anchor / 花火表变了，也要立刻补一帧
    watch(() => props.mode, () => { dirty = true })
    watch(() => props.anchor, () => { dirty = true })
    watch(() => props.bursts, () => { dirty = true })
    watch(() => appSetting['theme.id'], () => { dirty = true })

    onBeforeUnmount(() => {
      if (rafId) window.cancelAnimationFrame(rafId)
      rafId = 0
      observer?.disconnect()
      observer = null
    })

    return { dom_canvas }
  },
}
</script>

<style lang="less" module>
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}
</style>
