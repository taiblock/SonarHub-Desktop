<!-- M1 · 睡眠定时器入口。
     放在播放栏工具区，因为它是「对播放的控制」，和音量、播放模式同类。
     没放进设置页：定时关闭是一个「此刻」的动作，进设置翻两层的成本高于它的价值。 -->
<template>
  <div ref="dom_wrap" :class="$style.wrap">
    <button
      ref="dom_btn"
      type="button"
      :class="[$style.btn, { [$style.on]: state.mode !== 'off' }]"
      :aria-label="$t('sleep__title')"
      :title="btnTitle"
      :aria-expanded="show ? 'true' : 'false'"
      aria-haspopup="dialog"
      data-sleep-trigger
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
        <path d="M20 13.4A8 8 0 0 1 10.6 4a8 8 0 1 0 9.4 9.4Z" />
      </svg>
      <span v-if="state.mode === 'time'" :class="$style.remain">{{ formatRemain(state.remainSec) }}</span>
      <span v-else-if="state.mode === 'songs'" :class="$style.remain">{{ state.remainSongs }}</span>
    </button>

    <!-- 面板必须 Teleport 出去。播放栏是 contain: strict —— 其中的 paint 部分会把
         超出元素边界的子元素直接裁掉，向上弹出的浮层会被削得只剩一条边。
         挂到 body 之后再做 fixed 定位，是唯一不依赖祖先样式的做法。 -->
    <teleport to="body">
      <div
        v-if="show" ref="dom_pop" :class="$style.pop" :style="popStyle"
        role="dialog" :aria-label="$t('sleep__title')" data-sleep-panel
      >
        <div :class="$style.popHead">
          <span :class="$style.popTitle">{{ $t('sleep__title') }}</span>
          <button v-if="state.mode !== 'off'" type="button" :class="$style.cancel" data-sleep-cancel @click="handleCancel">
            {{ $t('sleep__cancel') }}
          </button>
        </div>

        <!-- 进行中的状态单独一块：用户点开这个面板，最想先看的是「还剩多久」 -->
        <div v-if="state.mode !== 'off'" :class="$style.now" data-sleep-now>
          <template v-if="state.mode === 'time'">
            <span :class="$style.nowValue">{{ formatRemain(state.remainSec) }}</span>
            <span :class="$style.nowLabel">{{ $t('sleep__remaining') }}</span>
          </template>
          <template v-else>
            <span :class="$style.nowValue">{{ state.remainSongs }}</span>
            <span :class="$style.nowLabel">{{ $t('sleep__songs_left') }}</span>
          </template>
        </div>

        <div :class="$style.group">
          <span :class="$style.groupLabel">{{ $t('sleep__by_time') }}</span>
          <div :class="$style.chips">
            <button
              v-for="m in TIME_OPTIONS" :key="m" type="button"
              :class="[$style.chip, { [$style.chipOn]: isActiveTime(m) }]"
              :data-sleep-minutes="m"
              @click="startTime(m)"
            >{{ $t('sleep__minutes', { num: m }) }}</button>
          </div>
        </div>

        <div :class="$style.group">
          <span :class="$style.groupLabel">{{ $t('sleep__by_songs') }}</span>
          <div :class="$style.chips">
            <button
              v-for="n in SONG_OPTIONS" :key="n" type="button"
              :class="[$style.chip, { [$style.chipOn]: state.mode === 'songs' && state.remainSongs === n }]"
              :data-sleep-songs="n"
              @click="startSongs(n)"
            >{{ $t('sleep__songs', { num: n }) }}</button>
          </div>
        </div>

        <p :class="$style.hint">{{ $t('sleep__hint') }}</p>
      </div>
    </teleport>
  </div>
</template>

<script>
import { computed, onBeforeUnmount, onMounted, ref, watch } from '@common/utils/vueTools'
import {
  cancelSleepTimer,
  formatRemain,
  sleepTimerState,
  startSleepBySongs,
  startSleepByTime,
} from '@renderer/store/sleepTimer'
import { useI18n } from '@renderer/plugins/i18n'

const TIME_OPTIONS = [15, 30, 60, 90]
const SONG_OPTIONS = [1, 3, 5]

export default {
  name: 'SleepTimerBtn',
  setup() {
    const t = useI18n()
    const dom_wrap = ref(null)
    const dom_btn = ref(null)
    const dom_pop = ref(null)
    const show = ref(false)
    const state = sleepTimerState

    const POP_WIDTH = 216
    const POP_MARGIN = 8
    const popStyle = ref({})

    // 位置按按钮的实时矩形算：底栏宽度会随窗口变，写死 right 值迟早对不齐
    const updatePos = () => {
      const rect = dom_btn.value?.getBoundingClientRect()
      if (rect == null) return
      const maxLeft = window.innerWidth - POP_WIDTH - POP_MARGIN
      popStyle.value = {
        left: Math.max(POP_MARGIN, Math.min(maxLeft, rect.right - POP_WIDTH)) + 'px',
        bottom: (window.innerHeight - rect.top + POP_MARGIN) + 'px',
      }
    }

    watch(show, (val) => {
      if (val) updatePos()
    })

    // 记录「按下时是想定时多久」，用来在面板里高亮当前选中的那一档
    const startedMinutes = ref(0)

    const btnTitle = computed(() => {
      if (state.mode === 'time') return t('sleep__remaining_time', { time: formatRemain(state.remainSec) })
      if (state.mode === 'songs') return t('sleep__remaining_songs', { num: state.remainSongs })
      return t('sleep__title')
    })

    const isActiveTime = (m) => state.mode === 'time' && startedMinutes.value === m

    const toggle = () => { show.value = !show.value }

    const close = () => { show.value = false }

    const handleOutside = (e) => {
      if (!show.value) return
      if (dom_wrap.value?.contains(e.target) === true) return
      // 面板已经 Teleport 到 body，不在 wrap 的子树里，得单独判断
      if (dom_pop.value?.contains(e.target) === true) return
      close()
    }

    const handleKeydown = (e) => {
      if (e.key === 'Escape' && show.value) close()
    }

    const startTime = (minutes) => {
      startedMinutes.value = minutes
      startSleepByTime(minutes)
      close()
    }

    const startSongs = (count) => {
      startedMinutes.value = 0
      startSleepBySongs(count)
      close()
    }

    const handleCancel = () => {
      startedMinutes.value = 0
      cancelSleepTimer()
      close()
    }

    onMounted(() => {
      document.addEventListener('click', handleOutside, true)
      document.addEventListener('keydown', handleKeydown)
      window.addEventListener('resize', updatePos)
    })
    onBeforeUnmount(() => {
      document.removeEventListener('click', handleOutside, true)
      document.removeEventListener('keydown', handleKeydown)
      window.removeEventListener('resize', updatePos)
    })

    return {
      TIME_OPTIONS,
      SONG_OPTIONS,
      dom_wrap,
      dom_btn,
      dom_pop,
      popStyle,
      show,
      state,
      btnTitle,
      formatRemain,
      isActiveTime,
      toggle,
      startTime,
      startSongs,
      handleCancel,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.btn {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: 3px;
  padding: 3px 5px;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: color @duration-1 @ease-standard, background-color @duration-1 @ease-standard;

  &:hover {
    color: var(--color-font);
    background-color: var(--color-raised);
  }
}

/* 定时生效中：用主色标出来，否则用户会忘记自己开过 */
.on {
  color: var(--color-primary);
}

.remain {
  font-size: var(--den-fs-num); // 倒计时数字，跟随密度 num 档
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.pop {
  position: fixed;
  z-index: 100;
  width: 216px;
  box-sizing: border-box;
  padding: @space-3;
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  background-color: var(--color-canvas);
  box-shadow: @elevation-2;
}

.popHead {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  margin-bottom: @space-2;
}

.popTitle {
  font-size: var(--den-fs-title);
  font-weight: 600;
  color: var(--color-font);
}

.cancel {
  padding: 1px 6px;
  border: none;
  border-radius: @radius-sm;
  background: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  cursor: pointer;

  &:hover {
    color: var(--color-danger-fg);
    background-color: var(--color-danger-bg);
  }
}

.now {
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  gap: @space-05;
  margin-bottom: @space-3;
  padding: @space-2 0;
  border-radius: @radius-control;
  background-color: var(--color-raised);
}

.nowValue {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.1;
  color: var(--color-primary);
  font-variant-numeric: tabular-nums;
}

.nowLabel {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}

.group {
  margin-bottom: @space-2;
}

.groupLabel {
  display: block;
  margin-bottom: @space-1;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}

.chips {
  display: flex;
  flex-flow: row nowrap;
  gap: @space-1;
}

/* 底色 + 描边两层都要：只有描边（--color-line 在白底上太淡）时，
   一排数字看起来像纯文字，用户不一定会想到能点 */
.chip {
  flex: 1;
  padding: 3px 0;
  border: 1px solid transparent;
  border-radius: @radius-control;
  background-color: var(--color-hover);
  color: var(--color-font);
  font-size: var(--den-fs-label);
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  transition: background-color @duration-1 @ease-standard, color @duration-1 @ease-standard;

  &:hover {
    background-color: var(--color-selected);
  }
}

/* 选中态沿用全站「实心块」的按钮语义，不另造一套 */
.chipOn {
  background-color: var(--color-button-background-selected);
  color: var(--color-button-font-selected);

  &:hover {
    background-color: var(--color-button-background-selected);
  }
}

.hint {
  margin: @space-2 0 0;
  font-size: var(--den-fs-label);
  line-height: 1.4;
  color: var(--color-font-label);
  opacity: .85;
}
</style>
