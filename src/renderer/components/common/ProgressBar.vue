<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div
    :class="[$style.progress, className, { [$style.detail]: detail, [$style.hovered]: hovered }]"
    :role="detail ? 'slider' : null"
    :tabindex="detail ? 0 : null"
    :aria-label="detail ? $t('player__progress') : null"
    :aria-valuemin="detail ? 0 : null"
    :aria-valuemax="detail ? Math.round(maxPlayTime) : null"
    :aria-valuenow="detail ? Math.round(nowPlayTime) : null"
    :aria-valuetext="detail ? `${nowPlayTimeStr} / ${maxPlayTimeStr}` : null"
    :aria-disabled="detail && maxPlayTime === 0 ? 'true' : null"
    ignore-tip
    @keydown="handleKeydown"
  >
    <div :class="[$style.progressBar, $style.progressBar2, {[$style.barTransition]: isActiveTransition}]" :style="{ transform: `scaleX(${progress || 0})` }" @transitionend="handleTransitionEnd" />
    <div v-show="dragging" :class="[$style.progressBar, $style.progressBar3]" :style="{ transform: `scaleX(${dragProgress || 0})` }" />
  </div>
  <div ref="dom_progress" :class="$style.progressMask" @mousedown="handleMsDown" @mouseenter="handleMouseEnter" @mouseleave="handleMouseLeave" />
  <!-- 详情层的把手：拖拽/悬停时才出现（默认隐形，不抢视觉） -->
  <div
    v-if="detail"
    :class="[$style.handle, { [$style.handleOn]: hovered || dragging }]"
    :style="{ left: `${Math.min(Math.max(dragging ? dragProgress : progress, 0), 1) * 100}%` }"
  />
</template>

<script>
import { ref, onBeforeUnmount } from '@common/utils/vueTools'
import { playProgress } from '@renderer/store/player/playProgress'

export default {
  props: {
    className: {
      type: String,
      default: '',
    },
    progress: {
      type: Number,
      required: true,
    },
    isActiveTransition: {
      type: Boolean,
      required: true,
    },
    handleTransitionEnd: {
      type: Function,
      required: true,
    },
    // 详情层（P18）：只在详情层开 slider 语义、键盘操作与「加粗 + 把手」的外观，
    // 播放条上的同一颗组件保持原来的细线，不受影响
    detail: {
      type: Boolean,
      default: false,
    },
  },
  setup(props) {
    const msEvent = {
      isMsDown: false,
      msDownX: 0,
      msDownProgress: 0,
    }
    const dom_progress = ref(null)
    const dragging = ref(false)
    const dragProgress = ref(0)
    const hovered = ref(false)

    const handleMouseEnter = () => {
      hovered.value = true
    }
    const handleMouseLeave = () => {
      hovered.value = false
    }

    const handleMsDown = event => {
      if (props.detail && (event.button !== 0 || playProgress.maxPlayTime <= 0)) return
      if (!dom_progress.value?.clientWidth) return
      msEvent.isMsDown = true
      msEvent.msDownX = event.clientX

      let val = event.offsetX / dom_progress.value.clientWidth
      if (val < 0) val = 0
      if (val > 1) val = 1

      dragProgress.value = msEvent.msDownProgress = val
    }
    const cancelDrag = () => {
      msEvent.isMsDown = false
      dragging.value = false
    }
    const handleMsUp = event => {
      if (!msEvent.isMsDown || (props.detail && event.button !== 0)) return
      cancelDrag()
      if (playProgress.maxPlayTime > 0) setProgress(dragProgress.value * playProgress.maxPlayTime)
    }
    const handleMsMove = event => {
      if (!msEvent.isMsDown) return
      dragging.value ||= true

      let progress = msEvent.msDownProgress + (event.clientX - msEvent.msDownX) / dom_progress.value.clientWidth
      if (progress > 1) progress = 1
      else if (progress < 0) progress = 0
      dragProgress.value = progress
    }

    window.addEventListener('blur', cancelDrag)
    document.addEventListener('mousemove', handleMsMove)
    document.addEventListener('mouseup', handleMsUp)
    onBeforeUnmount(() => {
      window.removeEventListener('blur', cancelDrag)
      document.removeEventListener('mousemove', handleMsMove)
      document.removeEventListener('mouseup', handleMsUp)
    })

    const setProgress = num => {
      window.app_event.setProgress(num)
    }

    // 键盘等价物：←/→ ±5s、Shift ±30s、Home/End；没有可播放的时长时整条赛道不响应
    const handleKeydown = event => {
      if (!props.detail) return
      if (playProgress.maxPlayTime <= 0) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.stopPropagation()
      const max = playProgress.maxPlayTime
      const clamp = (time) => Math.min(Math.max(time, 0), max)
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault()
          setProgress(clamp(playProgress.nowPlayTime + (event.shiftKey ? -30 : -5)))
          break
        case 'ArrowRight':
          event.preventDefault()
          setProgress(clamp(playProgress.nowPlayTime + (event.shiftKey ? 30 : 5)))
          break
        case 'Home':
          event.preventDefault()
          setProgress(0)
          break
        case 'End':
          event.preventDefault()
          setProgress(max)
          break
        default:
      }
    }

    return {
      dom_progress,
      dragging,
      dragProgress,
      hovered,
      handleMouseEnter,
      handleMouseLeave,
      handleMsDown,
      handleKeydown,
    }
  },
  computed: {
    nowPlayTime() {
      return playProgress.nowPlayTime
    },
    maxPlayTime() {
      return playProgress.maxPlayTime
    },
    nowPlayTimeStr() {
      return playProgress.nowPlayTimeStr
    },
    maxPlayTimeStr() {
      return playProgress.maxPlayTimeStr
    },
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.progress {
  width: 100%;
  height: 5px;
  overflow: hidden;
  transition: @transition-normal;
  transition-property: background-color;
  background-color: var(--color-primary-light-100-alpha-800);
  // background-color: #f5f5f5;
  position: relative;
  border-radius: 40px;
}

/* 详情层：4px 细轨 + 实色已播段；悬停/聚焦只加粗，不重排 */
.detail {
  height: 4px;
  border-radius: 2px;
  background-color: var(--color-line-strong);
  cursor: pointer;
  transition: transform @transition-fast, background-color @transition-fast;

  .progressBar {
    border-radius: 2px;
  }
  .progressBar2 {
    background-color: var(--color-primary);
  }

  &.hovered,
  &:focus-visible {
    transform: scaleY(1.5);
  }
  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
  &[aria-disabled='true'] {
    cursor: default;
    opacity: .6;
  }
}

.progressMask {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.progressBar {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  transform-origin: 0;
}
.progressBar1 {
  background-color: var(--color-primary-light-100-alpha-600);
}

.progressBar2 {
  background-color: var(--color-primary-light-100-alpha-400);
  will-change: transform;
}

.progressBar3 {
  background-color: var(--color-primary-light-100-alpha-200);
  box-shadow: 0 0 2px rgba(0, 0, 0, 0.3); // 特例：进度条拇指可视性微光，非层级语义，不收敛
  opacity: 0.5;
}

.handle {
  position: absolute;
  top: 50%;
  width: 10px;
  height: 10px;
  margin-left: -5px;
  border-radius: 50%;
  background-color: var(--color-primary);
  box-shadow: 0 0 0 2px var(--color-content-background);
  transform: translateY(-50%);
  pointer-events: none;
  z-index: 1;
  opacity: 0;
  transition: opacity @transition-fast;
}
.handleOn {
  opacity: 1;
}

.barTransition {
  transition-property: transform;
  transition-timing-function: ease-out;
  transition-duration: 0.2s;
}
</style>
