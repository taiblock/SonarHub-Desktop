<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div :class="[$style.right]" data-p18="lyric-col">
    <transition enter-active-class="animated fadeIn" leave-active-class="animated fadeOut">
      <div
        v-show="!isShowLrcSelectContent"
        ref="dom_lyric"
        :class="['lyric', $style.lyric, { [$style.draging]: isMsDown }, { [$style.lrcActiveZoom]: isZoomActiveLrc }, { [$style.quietFirst]: quietFirstLine }, { [$style.metaOnly]: metaOnly }]"
        :style="lrcStyles"
        role="group"
        :aria-label="$t('player__lyric_region')"
        :aria-description="$t('player__lyric_hint')"
        tabindex="0"
        data-p18="lyric"
        ignore-tip
        @wheel="handleWheel"
        @mousedown="handleLyricMouseDown"
        @touchstart="handleLyricTouchStart"
        @contextmenu.stop="handleShowLyricMenu"
        @keydown="handleLyricKeydown"
      >
        <div :class="['pre', $style.lyricSpace]" />
        <!-- 歌词行是核心/逐字播放器直接操作的 DOM 片段，读屏无法有意义地读「一行一行的字」；
             真正的语义由外层 role=group + aria-label/aria-description 承担 -->
        <div ref="dom_lyric_text" aria-hidden="true" />
        <div :class="$style.lyricSpace" />
      </div>
    </transition>
    <div v-if="!hasLyric" :class="$style.lyricEmpty" data-p18="lyric-empty" role="status">
      <svg width="42" height="38" viewBox="0 0 46 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path d="M3 16v4m8-10v16m8-22v28m8-17v6m8-13v20m8-12v4" />
      </svg>
      {{ $t('player__no_lyric') }}
    </div>
    <transition enter-active-class="animated fadeIn" leave-active-class="animated fadeOut">
      <div v-if="isShowLyricProgressSetting" v-show="isStopScroll && !isShowLrcSelectContent" :class="$style.skip">
        <div ref="dom_skip_line" :class="$style.line" />
        <span :class="$style.label">{{ timeStr }}</span>
        <base-btn :class="$style.skipBtn" @mouseenter="handleSkipMouseEnter" @mouseleave="handleSkipMouseLeave" @click="handleSkipPlay">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="50%" viewBox="0 0 1024 1024" space="preserve">
            <use xlink:href="#icon-play" />
          </svg>
        </base-btn>
      </div>
    </transition>
    <transition enter-active-class="animated fadeIn" leave-active-class="animated fadeOut">
      <div
        v-if="isShowLrcSelectContent"
        ref="dom_lrc_select_content"
        tabindex="-1"
        role="region"
        :aria-label="$t('lyric__select')"
        :class="[$style.lyricSelectContent, 'select', 'scroll', 'lyricSelectContent']"
        @contextmenu="handleCopySelectText"
      >
        <div v-for="(info, index) in lyric.lines" :key="index" :class="[$style.lyricSelectline, { [$style.lrcActive]: lyric.line == index }]">
          <span>{{ info.text }}</span>
          <template v-for="(lrc, i) in info.extendedLyrics" :key="i">
            <br>
            <span :class="$style.lyricSelectlineExtended">{{ lrc }}</span>
          </template>
        </div>
      </div>
    </transition>
    <LyricMenu v-model="lyricMenuVisible" :xy="lyricMenuXY" :lyric-info="lyricInfo" @update-lyric="handleUpdateLyric" />
  </div>
</template>

<script>
import { writeClipboardText } from '@renderer/utils/ipc'
import { lyric } from '@renderer/store/player/lyric'
import { playProgress } from '@renderer/store/player/playProgress'
import {
  isPlay,
  isShowLrcSelectContent,
  musicInfo as playerMusicInfo,
  playMusicInfo,
} from '@renderer/store/player/state'
import {
  setMusicInfo,
  setShowPlayLrcSelectContentLrc,
} from '@renderer/store/player/action'
import { onMounted, onBeforeUnmount, computed, reactive, ref, nextTick, watch } from '@common/utils/vueTools'
import useLyric from '@renderer/utils/compositions/useLyric'
import LyricMenu from './components/LyricMenu.vue'
import { appSetting } from '@renderer/store/setting'
import { setLyricOffset } from '@renderer/core/lyric'
import useSelectAllLrc from './useSelectAllLrc'

// 只留中日文/英文/数字，去掉标点、空白与括号后再比较「这一行是不是歌名」
const normalizeText = (text) => (text ?? '').replace(/[\s\-—–_·・:：()（）[\]【】《》<>/,，.。'"“”‘’!！?？]/g, '').toLowerCase()

export default {
  components: {
    LyricMenu,
  },
  setup() {
    const isZoomActiveLrc = computed(() => appSetting['playDetail.isZoomActiveLrc'])
    const isShowLyricProgressSetting = computed(() => appSetting['playDetail.isShowLyricProgressSetting'])

    const {
      dom_lyric,
      dom_lyric_text,
      dom_skip_line,
      isMsDown,
      isStopScroll,
      timeStr,
      handleLyricMouseDown,
      handleLyricTouchStart,
      handleWheel,
      handleSkipPlay,
      handleSkipMouseEnter,
      handleSkipMouseLeave,
    } = useLyric({ isPlay, lyric, playProgress, isShowLyricProgressSetting })

    const dom_lrc_select_content = useSelectAllLrc()

    const hasLyric = computed(() => lyric.lines.length > 0)
    watch(hasLyric, present => {
      if (!present && isShowLrcSelectContent.value) setShowPlayLrcSelectContentLrc(false)
    })

    // 有的源返回的「歌词」其实只有 词/曲/编曲/制作 这几行：按歌词居中铺开会被当成歌词读，
    // 看着像加载错了。这里识别这种纯元信息歌词，交给 .metaOnly 降一级呈现（仍然显示）。
    // 真实数据里标签是中英混写的（「词Lyricist: 沈谕」「缩混/母带Mixing Engineer: …」），
    // 所以不按「标签后紧跟冒号」匹配，而是取冒号前的头部，看里面有没有角色词。
    const META_ROLE = /(作词|作曲|编曲|填词|词曲|制作人|出品|监制|录音|混音|缩混|母带|吉他|贝斯|和声|发行|企划|统筹|演唱|原唱|翻唱|后期|音乐总监|版权|lyricist|composer|arranger|producer|mixing|mastering|engineer)/i
    const META_BARE = /^(词|曲|词\/曲|op|sp)$/i
    const isMetaLine = (text) => {
      const colon = text.search(/[:：]/)
      if (colon <= 0) return false
      const head = text.slice(0, colon).trim()
      if (!head) return false
      return META_BARE.test(head) || META_ROLE.test(head) || /\b(OP|SP)\b/.test(head)
    }
    const metaOnly = computed(() => {
      if (!hasLyric.value) return false
      const texts = lyric.lines.map(line => (line.text ?? '').trim()).filter(Boolean)
      // 第 0 行常常是「歌名 - 歌手」而不是角色行，先摘掉再判（摘错也无害：剩下的不全是元信息就不降级）
      const first = texts[0]
      const name = normalizeText(playerMusicInfo.name)
      const body = first && (first.includes(' - ') || (name && normalizeText(first).includes(name))) ? texts.slice(1) : texts
      // 行数过多说明是真歌词（元信息不会写十几行），宁可不降级也不误判
      if (body.length === 0 || body.length > 14) return false
      return body.every(isMetaLine)
    })

    // 第 0 行十有八九是「歌名 - 歌手」：未播放时它被当成「当前行」高亮，等于把元数据又强调一遍。
    // 口径：isPlay 或 line > 0 才允许强调；另外第一行内容与歌名互相包含时一律按普通行渲染。
    // 注意元素必须留在流里（不能 display:none），否则 offsetTop 归零、滚动锚点全乱。
    const quietFirstLine = computed(() => {
      if (lyric.line > 0) return false
      if (!isPlay.value) return true
      const first = normalizeText(lyric.lines[0]?.text)
      const name = normalizeText(playerMusicInfo.name)
      if (!first || !name) return false
      return first.includes(name) || name.includes(first)
    })

    const lyricMenuVisible = ref(false)
    const lyricMenuXY = reactive({
      x: 0,
      y: 0,
    })
    const lyricInfo = reactive({
      lyric: '',
      tlyric: '',
      rlyric: '',
      lxlyric: '',
      rawlyric: '',
      musicInfo: null,
    })
    const updateMusicInfo = () => {
      lyricInfo.lyric = playerMusicInfo.lrc
      lyricInfo.tlyric = playerMusicInfo.tlrc
      lyricInfo.rlyric = playerMusicInfo.rlrc
      lyricInfo.lxlyric = playerMusicInfo.lxlrc
      lyricInfo.rawlyric = playerMusicInfo.rawlrc
      lyricInfo.musicInfo = playMusicInfo.musicInfo
    }
    const showLyricMenu = (x, y) => {
      updateMusicInfo()
      lyricMenuXY.x = x
      lyricMenuXY.y = y
      if (lyricMenuVisible.value) return
      void nextTick(() => {
        lyricMenuVisible.value = true
      })
    }
    const handleShowLyricMenu = event => {
      showLyricMenu(event.pageX, event.pageY)
    }
    // 键盘等价物：ContextMenu 键 / Shift+F10（读屏与纯键盘用户没有右键）
    const handleLyricKeydown = event => {
      if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
      event.preventDefault()
      const rect = event.target?.getBoundingClientRect?.() ?? dom_lyric.value?.getBoundingClientRect()
      showLyricMenu((rect?.left ?? 0) + 24, (rect?.top ?? 0) + 24)
    }

    const handleUpdateLyric = ({ lyric, tlyric, rlyric, lxlyric, offset }) => {
      setMusicInfo({
        lrc: lyric,
        tlrc: tlyric,
        rlrc: rlyric,
        lxlrc: lxlyric,
      })
      setLyricOffset(offset)
    }

    // P26：歌词显示的四档样式（字体 / 行距 / 切行过渡 / 当前行加粗）。
    // 全部走 CSS 变量注入 .lyric，不新增类名 —— 歌词行是 core/lyric 直接拼的 DOM，
    // 在外层挂变量的继承链最稳，也保证设置页的预览块用同一套变量名（预览即真预览）。
    // 四张表的默认档取值都等于改造前写死的值：不选就是原样，基线像素不该动。
    const LRC_FONT = {
      // system：不覆盖，继承播放详情页的界面字体
      system: 'inherit',
      // 中文优先用系统自带的「雅黑 / 苹方」，缺字时退到各自的泛型族
      sans: '"Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif',
      // 衬线在 Windows 上是宋体、macOS 上是宋体-简，英文落到 Georgia
      serif: 'Georgia, "Songti SC", "SimSun", serif',
      mono: 'ui-monospace, "Cascadia Mono", Consolas, "SF Mono", monospace',
    }
    // 行距是「行高 + 上下内边距」一起改的：只动 line-height 时，歌词的呼吸感几乎不变
    // （原来几何总和固定 2.2em），要真的紧凑/宽松就得两处同时收放
    const LRC_GAP = {
      compact: { line: 1.2, pad: 0.32 },
      normal: { line: 1.36, pad: 0.42 },
      loose: { line: 1.6, pad: 0.56 },
    }
    // 过渡时长：主行（普通 LRC 变整行色）与副行（翻译/罗马音出字）分别给一档，
    // normal 就是改造前的 .3s / .6s，所以不选等于原样。副行比主行慢一档是原有的观感，
    // 这里保留这个差值，只把两者一起按「关闭 / 标准 / 舒缓」缩放。
    const LRC_FADE = { off: { main: 0, sub: 0 }, normal: { main: 300, sub: 600 }, slow: { main: 700, sub: 900 } }

    const lrcStyles = computed(() => {
      const gap = LRC_GAP[appSetting['playDetail.style.lineGap']] ?? LRC_GAP.normal
      const fade = LRC_FADE[appSetting['playDetail.style.fade']] ?? LRC_FADE.normal
      return {
        textAlign: appSetting['playDetail.style.align'],
        '--playDetail-lrc-font': LRC_FONT[appSetting['playDetail.style.font']] ?? 'inherit',
        '--playDetail-lrc-line-height': String(gap.line),
        '--playDetail-lrc-line-pad': String(gap.pad),
        '--playDetail-lrc-fade': fade.main + 'ms',
        '--playDetail-lrc-fade-sub': fade.sub + 'ms',
        '--playDetail-lrc-weight': appSetting['playDetail.style.isActiveBold'] ? '650' : '400',
      }
    })
    const handleDocumentKeydown = event => {
      if (event.key !== 'Escape' || event.lx_handled) return
      if (lyricMenuVisible.value) {
        lyricMenuVisible.value = false
        event.lx_handled = true
        event.preventDefault()
        return
      }
      if (!isShowLrcSelectContent.value) return
      setShowPlayLrcSelectContentLrc(false)
      event.lx_handled = true
      event.preventDefault()
    }

    // 文本选择面板打开即聚焦（否则键盘用户被扔回层首）
    watch(isShowLrcSelectContent, val => {
      if (!val) return
      void nextTick(() => {
        dom_lrc_select_content.value?.focus()
      })
    })

    onMounted(() => {
      window.app_event.on('musicToggled', updateMusicInfo)
      window.app_event.on('lyricUpdated', updateMusicInfo)
      document.addEventListener('keydown', handleDocumentKeydown, true)
    })
    onBeforeUnmount(() => {
      window.app_event.off('musicToggled', updateMusicInfo)
      window.app_event.off('lyricUpdated', updateMusicInfo)
      document.removeEventListener('keydown', handleDocumentKeydown, true)
    })

    return {
      appSetting,
      dom_lyric,
      dom_lyric_text,
      dom_skip_line,
      dom_lrc_select_content,
      isMsDown,
      timeStr,
      handleLyricMouseDown,
      handleLyricTouchStart,
      handleWheel,
      handleLyricKeydown,
      handleSkipPlay,
      handleSkipMouseEnter,
      handleSkipMouseLeave,
      lyric,
      lrcStyles,
      hasLyric,
      metaOnly,
      quietFirstLine,
      isShowLrcSelectContent,
      isShowLyricProgressSetting,
      isZoomActiveLrc,
      isStopScroll,
      lyricMenuVisible,
      lyricMenuXY,
      handleShowLyricMenu,
      handleUpdateLyric,
      lyricInfo,
    }
  },
  methods: {
    handleCopySelectText() {
      let str = window.getSelection().toString()
      str = str.trim()
      if (!str.length) return
      void writeClipboardText(str)
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.right {
  position: relative;
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.lyric {
  text-align: center;
  height: 100%;
  overflow: hidden;
  font-size: var(--playDetail-lrc-font-size, 16px);
  font-family: var(--playDetail-lrc-font, inherit);
  -webkit-mask-image: linear-gradient(transparent 0%, #fff 20%,  #fff 80%, transparent 100%);
  cursor: grab;
  // contain:strict 会把外扩的焦点环裁掉，这一处改成内缩
  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
  &.draging {
    cursor: grabbing;
  }
  :global {
    .font-lrc {
      // P21：原来用 --color-550（亮底 3.80:1），16px 正文不到 AA 4.5；
      // --color-font-label 是主题派生色（亮 →650、暗 →更亮一档），明暗两套都过 AA
      color: var(--dt-lyric);
    }
    .line-content {
      // 行距：行高 + 上下内边距两处一起收放，默认档 1.36/.42em 与改造前逐值相同
      line-height: var(--playDetail-lrc-line-height, 1.36);
      padding: calc(var(--playDetail-lrc-font-size, 16px) * var(--playDetail-lrc-line-pad, .42)) 1px;
      overflow-wrap: break-word;
      color: var(--dt-lyric);
      transition: @transition-normal;
      transition-property: padding;

      .extended {
        font-size: 0.8em;
        margin-top: 5px;
      }
      &.line-mode {
        .font-lrc {
          transition: var(--playDetail-lrc-fade, @transition-fast);
          transition-property: color;
        }
      }
      &.line-mode.active .font-lrc, &.font-mode.played .font-lrc {
        transition-duration: 0s;
        color: var(--dt-accent);
        font-weight: var(--playDetail-lrc-weight, 600);
      }
      &.font-mode .extended .font-lrc {
        // 副行出字（翻译 / 罗马音）：字号与颜色一起过渡，时长跟「切行过渡」走，
        // normal 档是改造前的 .6s，所以默认观感不变
        transition: font-size var(--playDetail-lrc-fade-sub, @transition-slow), color var(--playDetail-lrc-fade-sub, @transition-slow);
      }

      &.font-mode > .line > .font-lrc {
        > span {
          transition: @transition-normal;
          transition-property: font-size;
          font-size: 1em;
          background-repeat: no-repeat;
          background-color: var(--dt-lyric);
          background-image: -webkit-linear-gradient(top, var(--dt-accent), var(--dt-accent));
          -webkit-text-fill-color: transparent;
          -webkit-background-clip: text;
          background-size: 0 100%;
        }
      }
    }
  }
}

/* 第 0 行 = 「歌名 - 歌手」时不强调（未播放 / 与歌名互相包含） */
.quietFirst {
  :global {
    .line-mode.active .font-lrc,
    .font-mode.played .font-lrc {
      color: var(--dt-lyric);
      font-weight: 400;
    }
  }
}

/* 只有「词/曲/编曲」这类元信息、没有真正的歌词行：小一号、行距收紧，
   一眼能看出是歌曲信息而不是歌词；仍然显示出来，不假装没有歌词 */
.metaOnly {
  :global {
    .line-content {
      font-size: .88em;
      line-height: 1.5;
      padding-top: calc(var(--playDetail-lrc-font-size, 16px) * .26);
      padding-bottom: calc(var(--playDetail-lrc-font-size, 16px) * .26);
    }
    .line-content .extended {
      margin-top: @space-05;
    }
  }
}

.lrcActiveZoom {
  :global {
    .line-content {
      // 放大只作用在逐字歌词的内层 span：行盒不跟着变，滚动锚点才稳
      &.active {
        .extended {
          font-size: .94em;
        }
        .line > .font-lrc > span {
          font-size: 1.06em;
        }
      }
    }
  }
}

.lyricEmpty {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 14px;
  font-size: 15px;
  svg { opacity: .6; }
  color: var(--dt-lyric);
  pointer-events: none;
}

.skip {
  position: absolute;
  top: calc(50% + var(--playDetail-lrc-font-size, 16px) + 4px);
  left: 0;
  // height: 6px;
  width: 100%;
  pointer-events: none;
  // opacity: .5;
  .line {
    border-top: 2px dotted var(--color-primary-dark-100);
    opacity: .15;
    margin-right: 30px;
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, transparent 15%, #fff 100%);
  }
  .label {
    position: absolute;
    right: 30px;
    top: -14px;
    line-height: 1.2;
    font-size: var(--den-fs-body);
    color: var(--color-primary-dark-100);
    opacity: .7;
  }
  .skipBtn {
    position: absolute;
    right: 0;
    top: 0;
    transform: translateY(-50%);
    width: 30px;
    height: 30px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none !important;
    pointer-events: initial;
    transition: @transition-normal;
    transition-property: opacity;
    opacity: .8;
    &:hover {
      opacity: .6;
    }
  }
}
.lyricSelectContent {
  position: absolute;
  left: 0;
  top: 0;
  // text-align: center;
  height: 100%;
  width: 100%;
  font-size: var(--playDetail-lrc-font-size, 16px);
  z-index: 10;
  color: var(--dt-lyric);

  .lyricSelectline {
    padding: calc(var(--playDetail-lrc-font-size, 16px) / 2) 1px;
    overflow-wrap: break-word;
    transition: @transition-normal !important;
    transition-property: color, font-size;
    line-height: 1.3;
  }
  .lyricSelectlineExtended {
    font-size: var(--den-fs-head);
  }
  .lrcActive {
    color: var(--dt-accent);
    font-weight: var(--playDetail-lrc-weight, 600);
  }
}

.lyricSpace {
  height: 70%;
}

/* 减少动态偏好：当前行不做字号/颜色过渡 */
@media (prefers-reduced-motion: reduce) {
  .lyric {
    :global {
      .line-content {
        transition: none;
      }
      .line-content .font-lrc,
      .line-content > .line > .font-lrc > span {
        transition: none;
      }
    }
  }
}
</style>
