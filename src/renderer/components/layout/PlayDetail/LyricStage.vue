<!-- Modified by lx-optimize on 2026-11-24 -->
<!-- P37 歌词舞台：Folia 式全屏逐词歌词。
     移植的是 folia-major 的 classic 模式那一套逐词时序（行入场 blur+scale、词状态 waiting/active/passed、
     当前词发光抬升、过词留余辉），并用同一套引擎派生出三个变体（镜台 / 流光的静态与浮名、花火）。
     它不是 LyricPlayer 的替代：默认关，开了才挂载，原歌词列表的所有交互（拖拽/滚轮/右键/文本选择）原样保留。 -->
<template lang="pug">
div(
  ref="dom_stage"
  :class="$style.stage"
  :data-mode="visibleMode"
  :data-fx="fx"
  :data-dark="dark ? '1' : '0'"
  data-p37="stage"
  role="group"
  :aria-label="$t('player__lyric_region')"
)
  div(:class="$style.aura" data-p37="aura")
  //- P38 动效层：关着就整块不挂载，一点开销都不留
  LyricStageFx(
    v-if="fx !== 'off'"
    :mode="fx"
    :bursts="fxBursts"
    :onsets="fxOnsets"
    :anchor="anchor"
  )
  div(ref="dom_viewport" :class="$style.viewport")
    div(
      v-for="item in visible"
      :key="item.key"
      :class="[$style.line, { [$style.isActive]: item.slot === 0, [$style.isPast]: item.slot < 0 }]"
      :style="item.style"
      :data-line="item.index"
      :data-slot="item.slot"
      :aria-hidden="item.slot === 0 ? null : 'true'"
    )
      span(:class="$style.srOnly") {{ item.text }}
      div(:class="$style.words" aria-hidden="true")
        span(
          v-for="(word, wi) in item.words"
          :key="wi"
          :class="$style.word"
          :data-w="wi"
          :style="word.style"
        ) {{ word.text }}
      div(v-if="item.translation" :class="$style.trans" aria-hidden="true") {{ item.translation }}
  div(v-if="!lineCount" :class="$style.empty") {{ $t('player__no_lyric') }}
</template>

<script>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from '@common/utils/vueTools'
import { getCurrentTime } from '@renderer/plugins/player'
import { isPlay, musicInfo } from '@renderer/store/player/state'
import { playProgress } from '@renderer/store/player/playProgress'
import { lyric } from '@renderer/store/player/lyric'
import { appSetting } from '@renderer/store/setting'
import { findActiveIndex, parseStageLines } from '@renderer/utils/lyricStage/parse'
import { beatPulse, createRng, luminance, parseCssColor, planBurst } from '@renderer/utils/lyricStage/atmosphere'
import LyricStageFx from './LyricStageFx.vue'

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value)
// 余辉时长：词唱完后发光再退 360ms，和 Folia 的 afterglow 观感对齐
const GLOW_DECAY = 0.36

// 词的入场姿态用下标做确定性抖动：同一句每次渲染都一样，不会因为重渲染跳位
const wordNoise = (index) => {
  const x = Math.sin(index * 12.9898) * 43758.5453
  const y = Math.sin(index * 78.233) * 12345.6789
  return {
    // ±7° / ±8px：再大就影响阅读，再小（实测只有 2~3°）在 38px 字号下看不出来
    r: (x - Math.floor(x) - 0.5) * 14,
    dy: (y - Math.floor(y) - 0.5) * 16,
  }
}

export default {
  name: 'LyricStage',
  components: {
    LyricStageFx,
  },
  props: {
    // off | still | classic | fume | hanabi（父组件只在非 off 时挂载）
    mode: {
      type: String,
      default: 'classic',
    },
  },
  setup(props) {
    const dom_stage = ref(null)
    const dom_viewport = ref(null)
    const activeIndex = ref(-1)
    const lineCount = ref(0)
    const fxBursts = ref([])
    const fxOnsets = ref([])
    const anchor = ref(null)

    // P38 舞台动效：off 时整层不挂载。它是独立的第二个维度 —— mode 决定字怎么排，
    // fx 决定画面里还有什么在动，两者可以任意组合
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const reduced = ref(motion.matches)
    const motionChanged = () => { reduced.value = motion.matches }
    const quiet = computed(() => reduced.value || !appSetting['common.isShowAnimation'])
    const visibleMode = computed(() => quiet.value ? 'still' : props.mode)
    const fx = computed(() => quiet.value ? 'off' : appSetting['playDetail.stage.fx'])

    const dark = ref(true)
    const readCanvas = () => {
      const el = dom_stage.value
      if (!el) return
      if (appSetting['playDetail.layout'] === 'immersive') {
        dark.value = true
        return
      }
      const rgb = parseCssColor(getComputedStyle(el).getPropertyValue('--color-main-background'))
      dark.value = rgb ? luminance(rgb) < 0.5 : true
    }

    // 非响应式：舞台每帧都要读，放进 reactive 会白白触发依赖收集
    let stageLines = []
    let rafId = 0
    let lastIndex = -1
    // 档位/花火表变了要强制重算一帧：暂停时音乐时间不动，只靠「时间变了才重绘」
    // 会让画面停在上一档（改成花火后一直不动，直到下一句歌词）
    let forceFrame = true
    const elementCache = new Map()

    // 花火表：每行第一个词开大花，行内每三个词开小花。
    // 不按「每个词都炸」——一首歌几百个词，全炸就成了噪点而不是花火
    const buildFx = () => {
      if (fx.value === 'off') {
        fxBursts.value = []
        fxOnsets.value = []
        return
      }
      const bursts = []
      const onsets = []
      const seed = `${musicInfo.id ?? 'stage'}:${musicInfo.lxlrc?.length ?? 0}`
      for (let li = 0; li < stageLines.length; li++) {
        const line = stageLines[li]
        for (let wi = 0; wi < line.words.length; wi++) {
          const word = line.words[wi]
          onsets.push({
            t: word.start,
            power: wi === 0 ? 1.5 : 1,
          })
          if (wi !== 0 && wi % 3 !== 0) continue
          const key = `${seed}:${li}:${wi}`
          const rng = createRng(key)
          bursts.push(planBurst({
            seed: key,
            // 只在上半部开，且离边留够距离：花开到 0.3 个短边，x 太靠边会被窗口裁掉半个
            x: 0.28 + rng() * 0.44,
            y: 0.16 + rng() * 0.24,
            at: word.start,
            count: wi === 0 ? 46 : 24,
            power: wi === 0 ? 1.2 : 0.8,
          }))
        }
      }
      bursts.sort((a, b) => a.at - b.at)
      fxOnsets.value = onsets
      fxBursts.value = bursts
    }

    // 当前行的屏幕矩形（归一化到舞台），动效层拿它在字后面点一盏灯。
    // 只在换行/尺寸变化时读一次 —— getBoundingClientRect 会强制布局，不能每帧读
    const updateAnchor = () => {
      const root = dom_viewport.value
      const box = root?.getBoundingClientRect()
      const el = root?.querySelector('[data-line][data-slot="0"]')
      if (!box?.width || !el) {
        anchor.value = null
        return
      }
      const rect = el.getBoundingClientRect()
      anchor.value = {
        x: (rect.left - box.left) / box.width,
        y: (rect.top - box.top) / box.height,
        w: rect.width / box.width,
        h: rect.height / box.height,
      }
    }

    const buildLines = () => {
      const parsed = parseStageLines({
        lrc: musicInfo.lrc,
        lxlrc: musicInfo.lxlrc,
        tlrc: appSetting['player.isShowLyricTranslation'] ? musicInfo.tlrc : '',
        rlrc: appSetting['player.isShowLyricRoma'] ? musicInfo.rlrc : '',
        preferWord: appSetting['player.isPlayLxlrc'],
      })
      stageLines = parsed.lines
      lineCount.value = stageLines.length
      elementCache.clear()
      const now = getCurrentTime() + (lyric.offset + lyric.tempOffset) / 1000
      const index = findActiveIndex(stageLines, now)
      activeIndex.value = index
      lastIndex = index
      buildFx()
      forceFrame = true
      void nextTick(() => {
        settleOtherLines(index)
        updateAnchor()
      })
    }

    // 只渲染当前行前后几行：屏幕外的不进 DOM，行数上千的歌词也不掉帧。
    // 镜台是「三行静帧」，多出来的行会压到底部播放条上，所以它只留前后各一行
    const range = computed(() => (visibleMode.value === 'still' ? 1 : 2))
    const visible = computed(() => {
      const total = lineCount.value
      if (!total) return []
      // 未起播（activeIndex = -1）时把第一行摆在中间，别让整块歌词空着
      const center = activeIndex.value < 0 ? 0 : activeIndex.value
      const span = range.value
      const from = Math.max(0, center - span)
      const to = Math.min(total - 1, center + span)
      const rows = []
      for (let index = from; index <= to; index++) {
        const line = stageLines[index]
        if (!line) continue
        const slot = index - center
        rows.push({
          key: index,
          index,
          slot,
          text: line.text,
          translation: line.translation,
          style: {
            // 槽位驱动的位移/缩放/透明度：只有换行时才重算，逐帧只写词上的 --p / --g
            '--slot': String(slot),
            // 相邻行的透明度：原来 0.42/0.14 叠在 62% 白上，暗底里几乎读不出「下一句是什么」
            '--op': String([1, 0.55, 0.2, 0][Math.min(Math.abs(slot), 3)]),
            '--sc': String([1.04, 0.9, 0.84, 0.8][Math.min(Math.abs(slot), 3)]),
            textAlign: appSetting['playDetail.style.align'],
          },
          words: line.words.map((word, wi) => {
            const noise = wordNoise(index * 97 + wi)
            return {
              text: word.text,
              style: { '--r': noise.r.toFixed(2) + 'deg', '--dy': noise.dy.toFixed(2) + 'px' },
            }
          }),
        })
      }
      return rows
    })

    const getLineElement = (index) => {
      const cached = elementCache.get(index)
      if (cached?.isConnected) return cached
      const el = dom_viewport.value?.querySelector(`[data-line="${index}"]`) ?? null
      if (el) {
        const words = [...el.querySelectorAll('[data-w]')]
        elementCache.set(index, Object.assign(el, { __words: words }))
      }
      return el
    }

    // 非当前行的词状态必须显式归位：逐帧只画当前行，上一行的 --g（发光）会一直留在 DOM 上，
    // 切到下一行时观众会看到光晕挂在一句已经唱完的歌词上
    const settleOtherLines = (activeIdx) => {
      const root = dom_viewport.value
      if (!root) return
      for (const lineEl of root.querySelectorAll('[data-line]')) {
        const index = Number(lineEl.dataset.line)
        if (index === activeIdx) continue
        const past = index < activeIdx
        for (const node of lineEl.querySelectorAll('[data-w]')) {
          node.style.setProperty('--p', past ? '1' : '0')
          node.style.setProperty('--g', '0')
          node.__p = past ? 1 : 0
          node.__g = 0
        }
      }
    }

    const paintWords = (index, now) => {
      const line = stageLines[index]
      if (!line) return
      const el = getLineElement(index)
      const nodes = el?.__words
      if (!nodes) return
      for (let i = 0; i < nodes.length; i++) {
        const word = line.words[i]
        if (!word) continue
        const node = nodes[i]
        const span = Math.max(word.end - word.start, 0.08)
        const progress = clamp01((now - word.start) / span)
        const glow = now >= word.start ? clamp01(1 - (now - word.end) / GLOW_DECAY) : 0
        // 只在变化超过阈值时写 DOM：60fps 下每帧 20 个词最多十几条样式写入
        if (Math.abs(progress - (node.__p ?? -1)) > 0.004) {
          node.style.setProperty('--p', progress.toFixed(3))
          node.__p = progress
        }
        if (Math.abs(glow - (node.__g ?? -1)) > 0.02) {
          node.style.setProperty('--g', glow.toFixed(3))
          node.__g = glow
        }
      }
    }

    // 推镜：整块舞台跟着拍点推近一点点，重音节拍更深；方向按拍序号左右交替 ——
    // 一直朝同一边摆会看成「画面歪了」，交替才有被推的感觉
    let lastDolly = ''
    const applyDolly = (pulse) => {
      const el = dom_stage.value
      if (!el) return
      let key = '1|0'
      if (pulse && pulse.env > 0.002) {
        const fire = fx.value === 'firework'
        const zoom = (fire ? 0.022 : 0.008) * pulse.env
        const tilt = fire ? 0.42 * pulse.env * (pulse.index % 2 === 0 ? 1 : -1) : 0
        key = `${zoom.toFixed(4)}|${tilt.toFixed(3)}`
        if (key === lastDolly) return
        el.style.setProperty('--dolly', (1 + zoom).toFixed(4))
        el.style.setProperty('--dolly-tilt', tilt.toFixed(3) + 'deg')
      } else {
        if (key === lastDolly) return
        el.style.setProperty('--dolly', '1')
        el.style.setProperty('--dolly-tilt', '0deg')
      }
      lastDolly = key
    }

    let lastTime = -1
    const tick = () => {
      rafId = 0
      if (!lineCount.value || document.hidden) return
      if (isPlay.value && (visibleMode.value !== 'still' || fx.value !== 'off')) schedule()
      const now = getCurrentTime() + (lyric.offset + lyric.tempOffset) / 1000
      // 暂停且没有拖动进度条时直接返回：舞台整块静止，没必要每帧重算
      if (!forceFrame && now === lastTime) return
      forceFrame = false
      lastTime = now
      applyDolly(fx.value === 'off' ? null : beatPulse(fxOnsets.value, now))
      const index = findActiveIndex(stageLines, now)
      if (index !== lastIndex) {
        lastIndex = index
        elementCache.clear()
        activeIndex.value = index
        // 换行这一帧 DOM 还没 patch（Vue 是异步更新），querySelector 会落空；
        // 排到下一帧再补一次。暂停时正好只有这一帧，不补的话词进度永远停在 0
        void nextTick(() => {
          if (index !== lastIndex || !dom_viewport.value) return
          settleOtherLines(index)
          if (visibleMode.value !== 'still') paintWords(index, now)
          updateAnchor()
        })
        return
      }
      if (visibleMode.value !== 'still') paintWords(index, now)
    }

    const stop = () => {
      if (!rafId) return
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }

    // The hidden tab and a paused player need no perpetual requestAnimationFrame.
    // Single rendered frames still follow seeking, visibility and preference changes.
    const schedule = () => {
      if (!rafId && lineCount.value && !document.hidden) rafId = window.requestAnimationFrame(tick)
    }
    const invalidate = () => {
      forceFrame = true
      if (document.hidden) stop()
      else schedule()
    }
    watch([
      () => musicInfo.id, () => musicInfo.lrc, () => musicInfo.lxlrc,
      () => musicInfo.tlrc, () => musicInfo.rlrc,
      () => appSetting['player.isShowLyricTranslation'],
      () => appSetting['player.isShowLyricRoma'],
      () => appSetting['player.isPlayLxlrc'],
    ], () => {
      buildLines()
      invalidate()
    })
    watch(fx, () => {
      buildFx()
      invalidate()
    })
    watch([isPlay, visibleMode, () => lyric.offset, () => lyric.tempOffset], invalidate)
    watch(() => [appSetting['playDetail.layout'], appSetting['theme.id']], () => { void nextTick(readCanvas) })
    watch(() => playProgress.nowPlayTime, () => {
      if (!isPlay.value || visibleMode.value === 'still') schedule()
    })
    watch(() => lyric.line, invalidate)

    let viewportObserver = null
    onMounted(() => {
      readCanvas()
      buildLines()
      motion.addEventListener('change', motionChanged)
      document.addEventListener('visibilitychange', invalidate)
      schedule()
      if (dom_viewport.value) {
        viewportObserver = new ResizeObserver(() => { updateAnchor() })
        viewportObserver.observe(dom_viewport.value)
      }
    })
    onBeforeUnmount(() => {
      motion.removeEventListener('change', motionChanged)
      document.removeEventListener('visibilitychange', invalidate)
      stop()
      viewportObserver?.disconnect()
      viewportObserver = null
    })

    return {
      dom_stage,
      dom_viewport,
      dark,
      activeIndex,
      lineCount,
      visible,
      visibleMode,
      fx,
      fxBursts,
      fxOnsets,
      anchor,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.stage {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  contain: strict;
  font-family: var(--playDetail-lrc-font, inherit);
  color: var(--color-font-label);
  --stage-gap: 3.6em;
  --stage-size: calc(var(--playDetail-lrc-font-size, 16px) * 1.32);
  /* P40 两套台词色，按底色选：
     原实现「未唱 = --color-font-label、已唱 = --color-primary-dark-200」是从歌词列表
     （白底）搬来的，在暗舞台上正好反过来 —— 已唱的主色深调比未唱的浅灰还暗，
     整句唱完反而看不见，屏幕上只剩下一两个「还没唱到」的字是亮的（实拍确认）。
     暗底：未唱 42% 白、已唱近纯白；亮底维持主色深调做强调。 */
  --stage-wait: var(--color-font-label);
  --stage-sung: var(--dt-accent);

  &[data-dark='1'] {
    --stage-wait: rgba(255, 255, 255, .68);
    --stage-sung: #fff;
  }
}

/* P38：推镜 —— 只有开了动效才挂 transform，关着时这一层不参与合成。
   0.42° 的摆幅是实拍调出来的：再大整页字会跟着晃得晕，再小（0.2°）看不出方向 */
.stage[data-fx='drift'],
.stage[data-fx='firework'] {
  transform: scale(var(--dolly, 1)) rotate(var(--dolly-tilt, 0deg));
  transform-origin: 50% 46%;
  will-change: transform;
}

.aura {
  position: absolute;
  inset: -18%;
  background: radial-gradient(52% 46% at 50% 46%, var(--color-primary) 0%, transparent 68%);
  opacity: .09;
  filter: blur(36px);
  pointer-events: none;
}

/* 开动效时中心那团光要站出来一点：纯黑底上飘粒子像撒在屏幕上，有底光才有「夜空」感 */
.stage[data-fx='drift'] .aura,
.stage[data-fx='firework'] .aura {
  opacity: .16;
  filter: blur(56px);
}

.viewport {
  position: absolute;
  inset: 0;
  // 最外一行必然被视口截断：用上下渐隐代替硬裁，观感是「还有下一句」而不是「被切了」
  -webkit-mask-image: linear-gradient(transparent 0%, #000 15%, #000 86%, transparent 100%);
}

.line {
  position: absolute;
  left: 9%;
  right: 9%;
  top: 50%;
  font-size: var(--stage-size);
  line-height: 1.32;
  font-weight: 500;
  text-align: center;
  letter-spacing: .01em;
  opacity: var(--op, 0);
  // 槽位位移：-50% 是自身居中，槽位差乘行距；换行时整行滑过去而不是跳过去
  transform: translateY(calc(var(--slot, 0) * var(--stage-gap) - 50%)) scale(var(--sc, 1));
  transform-origin: center;
  transition: transform @transition-slow, opacity @transition-normal, filter @transition-normal;
  will-change: transform, opacity;
  pointer-events: none;
}

.words {
  display: inline;
}

/* 逐词：底字是「还没唱到」的暗色，渐变层按 --p 从左往右盖上去（和播放器原来的卡拉 OK 填充同一条路）。
   --g 是「正在唱」的强度，唱完还会在 360ms 内衰减，用来做发光余辉。 */
.word {
  display: inline-block;
  position: relative;
  white-space: pre-wrap;
  background-color: var(--stage-wait);
  background-image: linear-gradient(var(--stage-sung), var(--stage-sung));
  background-repeat: no-repeat;
  background-size: calc(var(--p, 0) * 100%) 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  transition: transform .16s ease-out;
}

/* 唱过的整行一起退回「暗字」：settleOtherLines 会把上一行的 --p 全部写成 1，
   不压回来的话，往上滑走的那一行会变成整行纯白，比当前行还抢眼 */
.isPast .word {
  background-image: linear-gradient(var(--stage-wait), var(--stage-wait));
}

.trans {
  margin-top: .28em;
  font-size: .62em;
  font-weight: 400;
  opacity: .72;
  color: var(--color-font-label);
}

.srOnly {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: .9em;
  color: var(--color-font-label);
}

/* ---- 镜台：三行静态，只有当前行亮 ---- */
.stage[data-mode='still'] {
  --stage-gap: 4.6em;
  .line { transition: opacity @transition-slow; }
  .word {
    // 静态档不做逐字填充，整行一个颜色更接近「镜台」的安静
    background-size: 0 100%;
  }
  .isActive .word { background-size: 100% 100%; }
}

/* ---- 流光：Folia classic 的默认语言，逐词填色 + 抬升 + 发光 ---- */
.stage[data-mode='classic'] {
  .word {
    transform: translateY(calc(var(--g, 0) * -3px)) scale(calc(1 + var(--g, 0) * .05));
    filter: drop-shadow(0 0 calc(var(--g, 0) * 8px) var(--color-primary));
  }
  .isActive { filter: none; }
}

/* ---- 浮名：词在等待时各自歪着飘着，唱到才立正并抬起 ---- */
.stage[data-mode='fume'] {
  --stage-gap: 4.3em;
  .word {
    transform:
      rotate(calc(var(--r, 0deg) * (1 - var(--g, 0))))
      translateY(calc(var(--dy, 0px) * (1 - var(--g, 0))))
      scale(calc(1 + var(--g, 0) * .06));
    filter: blur(calc((1 - var(--g, 0)) * .8px));
  }
  .isPast .word { filter: none; }
}

/* ---- 花火：唱到的词炸一圈光晕 ---- */
.stage[data-mode='hanabi'] {
  --stage-gap: 4em;
  .word {
    transform: scale(calc(1 + var(--g, 0) * .08));
    &::after {
      content: '';
      position: absolute;
      inset: -32% -16%;
      border-radius: 50%;
      background: radial-gradient(circle, var(--color-primary) 0%, transparent 58%);
      opacity: calc(var(--g, 0) * .34);
      transform: scale(calc(.55 + var(--g, 0) * .7));
      pointer-events: none;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .stage[data-fx] { transform: none; }
  .line { transition: none; }
  .word {
    transition: none;
    transform: none;
    filter: none;
    &::after { display: none; }
  }
}
</style>
