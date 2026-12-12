// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from '@common/utils/vueTools'
import { throttle, formatPlayTime2 } from '@common/utils/common'
import { scrollTo } from '@common/utils/renderer'
import { play } from '@renderer/core/player/action'
import { appSetting } from '@renderer/store/setting'
// import { player as eventPlayerNames } from '@renderer/event/names'

export default ({ isPlay, lyric, playProgress, isShowLyricProgressSetting, offset }) => {
  const dom_lyric = ref(null)
  const dom_lyric_text = ref(null)
  const dom_skip_line = ref(null)
  const isMsDown = ref(false)
  const isStopScroll = ref(false)
  const timeStr = ref('--/--')

  let msDownY = 0
  let msDownScrollY = 0
  let timeout = null
  let cancelScrollFn
  let dom_lines
  let isSetedLines = false
  let point = {
    x: null,
    y: null,
  }
  let time = -1
  let dom_pre_line = null
  let isSkipMouseEnter = false

  const handleSkipPlay = () => {
    if (time == -1) return
    handleSkipMouseLeave()
    isStopScroll.value = false
    window.app_event.setProgress(time)
    if (!isPlay.value) play()
  }
  const handleSkipMouseEnter = () => {
    isSkipMouseEnter = true
    clearLyricScrollTimeout()
  }
  const handleSkipMouseLeave = () => {
    isSkipMouseEnter = false
    startLyricScrollTimeout()
  }

  const throttleSetTime = throttle(() => {
    if (!dom_skip_line.value) return
    const rect = dom_skip_line.value.getBoundingClientRect()
    point.x = rect.x
    point.y = rect.y
    let dom = document.elementFromPoint(point.x, point.y)
    if (!dom || dom_pre_line === dom) return
    if (dom.tagName == 'SPAN') {
      dom = dom.parentNode.parentNode
    } else if (dom.classList.contains('line')) {
      dom = dom.parentNode
    }
    if (dom.time == null) {
      if (lyric.lines.length) {
        time = dom.classList.contains('pre') ? 0 : lyric.lines[lyric.lines.length - 1].time ?? 0
        time = Math.max(time - lyric.offset - lyric.tempOffset, 0)
        time /= 1000
        if (time > playProgress.maxPlayTime) time = playProgress.maxPlayTime
        timeStr.value = formatPlayTime2(time)
      } else {
        time = -1
        timeStr.value = '--:--'
      }
    } else {
      time = dom.time
      time = Math.max(time - lyric.offset - lyric.tempOffset, 0)
      time /= 1000
      if (time > playProgress.maxPlayTime) time = playProgress.maxPlayTime
      timeStr.value = formatPlayTime2(time)
    }
    dom_pre_line = dom
  })
  const setTime = () => {
    if (isShowLyricProgressSetting.value) throttleSetTime()
  }

  // 减少动态偏好：歌词跟着走但不做缓动（scrollTo 的 duration=0 会除以零，直接赋值）
  const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  const handleScrollLrc = (duration = 300) => {
    if (!dom_lines?.length || !dom_lyric.value) return
    if (isSkipMouseEnter || isMsDown.value) return
    if (isStopScroll.value) return
    const dom_p = dom_lines[lyric.line]
    const column = dom_lyric.value
    // P18：锚点从 38% 挪到正中（0.5），并补上半行高度——
    // 当前行落在歌词列中线，也就是舞台中线（封面中心同一条轴）
    const top = dom_p ? (dom_p.offsetTop + dom_p.offsetHeight / 2 - column.clientHeight / 2) : 0
    if (!appSetting['common.isShowAnimation'] || prefersReducedMotion() || !(duration > 0)) {
      if (cancelScrollFn) {
        cancelScrollFn()
        cancelScrollFn = null
      }
      column.scrollTop = top
      return
    }
    cancelScrollFn = scrollTo(column, top, duration)
  }
  const clearLyricScrollTimeout = () => {
    if (!timeout) return
    clearTimeout(timeout)
    timeout = null
  }
  const startLyricScrollTimeout = () => {
    clearLyricScrollTimeout()
    if (isSkipMouseEnter || isMsDown.value) return
    timeout = setTimeout(() => {
      timeout = null
      isStopScroll.value = false
      if (!isPlay.value) return
      handleScrollLrc()
    }, 3000)
  }
  const handleLyricDown = (y) => {
    // console.log(event)
    if (delayScrollTimeout) {
      clearTimeout(delayScrollTimeout)
      delayScrollTimeout = null
    }
    isMsDown.value = true
    msDownY = y
    msDownScrollY = dom_lyric.value.scrollTop
  }
  const handleLyricMouseDown = event => {
    handleLyricDown(event.clientY)
  }
  const handleLyricTouchStart = event => {
    if (event.changedTouches.length) {
      const touch = event.changedTouches[0]
      handleLyricDown(touch.clientY)
    }
  }
  const handleMouseMsUp = () => {
    if (!isMsDown.value) return
    isMsDown.value = false
    if (isStopScroll.value) startLyricScrollTimeout()
  }
  const handleMove = (y) => {
    if (isMsDown.value) {
      isStopScroll.value ||= true
      if (cancelScrollFn) {
        cancelScrollFn()
        cancelScrollFn = null
      }
      dom_lyric.value.scrollTop = msDownScrollY + msDownY - y
      startLyricScrollTimeout()
      setTime()
    }
  }
  const handleMouseMsMove = event => {
    handleMove(event.clientY)
  }
  const handleTouchMove = (e) => {
    if (e.changedTouches.length) {
      const touch = e.changedTouches[0]
      handleMove(touch.clientY)
    }
  }

  const handleWheel = (event) => {
    isStopScroll.value ||= true
    if (cancelScrollFn) {
      cancelScrollFn()
      cancelScrollFn = null
    }
    dom_lyric.value.scrollTop = dom_lyric.value.scrollTop + event.deltaY
    startLyricScrollTimeout()
    setTime()
  }

  const setLyric = (lines) => {
    if (!dom_lyric_text.value) return
    const dom_line_content = document.createDocumentFragment()
    for (const line of lines) {
      dom_line_content.appendChild(line.dom_line)
    }
    dom_lyric_text.value.textContent = ''
    dom_lyric_text.value.appendChild(dom_line_content)
    nextTick(() => {
      if (!dom_lyric.value || lyric.lines !== lines) return
      dom_lines = dom_lyric.value.querySelectorAll('.line-content')
      handleScrollLrc(0)
    })
  }

  let delayScrollTimeout
  const initLrc = lines => {
    // Do not let the last track's delayed scroll keep its text visible.
    clearTimeout(delayScrollTimeout)
    clearLyricScrollTimeout()
    cancelScrollFn?.()
    cancelScrollFn = null
    isStopScroll.value = false
    isSetedLines = true
    setLyric(lines)
  }

  const scrollLine = (line, oldLine) => {
    clearTimeout(delayScrollTimeout)
    if (line < 0) return
    if (line == 0 && isSetedLines) return isSetedLines = false
    isSetedLines &&= false
    if (oldLine == null || line - oldLine != 1) return handleScrollLrc()

    if (appSetting['playDetail.isDelayScroll'] && appSetting['common.isShowAnimation'] && !prefersReducedMotion()) {
      delayScrollTimeout = setTimeout(() => {
        delayScrollTimeout = null
        handleScrollLrc(600)
      }, 600)
    } else {
      handleScrollLrc()
    }
  }

  watch(() => lyric.lines, initLrc)
  watch(() => lyric.line, scrollLine)

  // 尺寸变化后重贴锚点（见 onMounted 里的注释）：合帧后再算，避免一次拖拽触发几十次
  let resizeObserver = null
  let resizeRaf = 0
  const handleContainerResize = () => {
    if (resizeRaf) return
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0
      if (!dom_lyric.value || !dom_lyric.value.clientHeight) return
      handleScrollLrc(0)
    })
  }

  onMounted(() => {
    document.addEventListener('mousemove', handleMouseMsMove)
    document.addEventListener('mouseup', handleMouseMsUp)
    document.addEventListener('touchmove', handleTouchMove)
    document.addEventListener('touchend', handleMouseMsUp)
    document.addEventListener('touchcancel', handleMouseMsUp)

    initLrc(lyric.lines)

    // 锚点是按「当前行 + 当前列高」算的一次性结果：视口或字号一变（进/退全屏、改歌词字号、
    // 开合评论面板）当前行就会离开中线，而 scrollLine 只在行变化时才重算。
    // 这里盯两个尺寸：歌词列的框（视口/面板变化）和歌词文本块的框（字号/行数变化）。
    // 重贴用 duration=0（瞬间对齐），不做动画，免得窗口一变大歌词自己滑一段
    if (typeof window.ResizeObserver === 'function' && dom_lyric.value) {
      resizeObserver = new window.ResizeObserver(handleContainerResize)
      resizeObserver.observe(dom_lyric.value)
      if (dom_lyric_text.value) resizeObserver.observe(dom_lyric_text.value)
    }
    window.addEventListener('resize', handleContainerResize)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('mousemove', handleMouseMsMove)
    document.removeEventListener('mouseup', handleMouseMsUp)
    document.removeEventListener('touchmove', handleTouchMove)
    document.removeEventListener('touchend', handleMouseMsUp)
    document.removeEventListener('touchcancel', handleMouseMsUp)
    clearTimeout(delayScrollTimeout)
    clearLyricScrollTimeout()
    if (cancelScrollFn) cancelScrollFn()
    window.removeEventListener('resize', handleContainerResize)
    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
    if (resizeRaf) {
      window.cancelAnimationFrame(resizeRaf)
      resizeRaf = 0
    }
  })

  return {
    dom_lyric,
    dom_lyric_text,
    dom_skip_line,
    isStopScroll,
    isMsDown,
    timeStr,
    handleLyricMouseDown,
    handleLyricTouchStart,
    handleWheel,
    handleSkipPlay,
    handleSkipMouseEnter,
    handleSkipMouseLeave,
    handleScrollLrc,
  }
}
