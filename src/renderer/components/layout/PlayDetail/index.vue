<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template lang="pug">
transition(:enter-active-class="$style.enter" :leave-active-class="$style.leave" @after-enter="handleAfterEnter" @after-leave="handleAfterLeave")
  div(
    v-if="isShowPlayerDetail"
    ref="dom_container"
    :class="[$style.container, { fullscreen: isFullscreen, [$style.immersive]: isImmersive, [$style.windowsBoard]: windowsBoard, [$style.static]: !appSetting['common.isShowAnimation'] }]"
    :style="rootStyle"
    :data-player-layout="layout"
    :data-windows-board="windowsBoard ? 'true' : null"
    tabindex="-1"
    @keydown="handleKeydown"
    @contextmenu="handleContextMenu"
    @dblclick="handleDblClickBack"
  )
    div(:class="[$style.bg, { [$style.scrim]: isImmersive }]" :data-p28="isImmersive ? 'scrim' : null" aria-hidden="true")
    div(:class="[$style.sentinel, $style.sentinelTop]" tabindex="0" data-sentinel @focus="focusLast")
    DetailHeader(:position="appSetting['common.controlBtnPosition']" data-dt-header @hide="hide")
    div(:class="[$style.main, { [$style.showComment]: isShowPlayComment, [$style.vinyl]: isVinyl, [$style.solo]: (stageVisible && !isVinyl) || (isImmersive && !isShowPlayComment) }]" data-p18="stage")
      div(:class="$style.info")
        RecordSleeve(:enabled="isVinyl" :reading="isShowPlayComment || stageVisible || isShowLrcSelectContent")
          img(v-if="musicInfo.pic && musicInfo.name && !coverMissing" :key="musicInfo.id + musicInfo.pic" :class="$style.img" :src="musicInfo.pic" alt="" draggable="false" data-p18="cover" @load="coverLoaded" @error="coverFailed")
          div(v-else :class="$style.coverEmpty" data-p18="cover-empty" role="img" :aria-label="$t('player__no_cover')")
            svg(viewBox="0 0 120 120" fill="none" stroke="currentColor" aria-hidden="true")
              circle(v-for="radius in [42, 48, 54]" :key="radius" cx="60" cy="60" :r="radius" stroke-width=".36" opacity=".45")
              path(d="M30 60h8m7-9v18m8-30v42m8-33v24m8-26v28m8-18v8m7-4h6" stroke-width="3.6" stroke-linecap="round")
        div(:class="$style.meta" :data-p28="isImmersive ? 'capsule-meta' : null" aria-live="polite" aria-atomic="true")
          div(:class="$style.title" :title="musicInfo.name || $t('player__not_playing')" data-p18="title") {{ musicInfo.name || $t('player__not_playing') }}
          div(v-if="musicInfo.name && metaLine" :class="$style.subtitle" :title="metaTitle" data-p18="meta") {{ metaLine }}
      div(:class="$style.reading")
        template(v-if="visibled")
          music-comment(v-if="isShowPlayComment" data-p18="comment" :music-info="playMusicInfo.musicInfo" @close="hideComment")
          LyricStage(v-else-if="stageVisible" :mode="stageMode")
          LyricPlayer(v-else)
    play-bar(v-if="visibled")
    transition(enter-active-class="animated-slow fadeIn" leave-active-class="animated-slow fadeOut")
      common-audio-visualizer(v-if="appSetting['player.audioVisualization'] && visibled")
    div(:class="[$style.sentinel, $style.sentinelBottom]" tabindex="0" data-sentinel @focus="focusFirst")
</template>


<script>
import { ref, watch, computed, nextTick, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { isFullscreen } from '@renderer/store'
import {
  isShowPlayerDetail,
  isShowPlayComment,
  isShowLrcSelectContent,
  musicInfo,
  playMusicInfo,
} from '@renderer/store/player/state'
import {
  setShowPlayerDetail,
  setShowPlayComment,
  setShowPlayLrcSelectContentLrc,
} from '@renderer/store/player/action'
import { resolvePlayerLayout } from '@renderer/utils/playerLayout'
import RecordSleeve from './RecordSleeve.vue'
import LyricPlayer from './LyricPlayer.vue'
import LyricStage from './LyricStage.vue'
import PlayBar from './PlayBar.vue'
import DetailHeader from './DetailHeader.vue'
import MusicComment from './components/MusicComment/index.vue'
import { registerAutoHideMounse, unregisterAutoHideMounse } from './autoHideMounse'
import { appSetting } from '@renderer/store/setting'
import { getPlatformEnv } from '@common/platformEnv'
import { setFullScreen } from '@renderer/utils/ipc'
import { useI18n } from '@renderer/plugins/i18n'

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]'
const isWindows = getPlatformEnv().platform === 'win32'

export default {
  name: 'CorePlayDetail',
  components: {
    DetailHeader,
    RecordSleeve,
    LyricPlayer,
    LyricStage,
    PlayBar,
    MusicComment,
  },
  setup() {
    const t = useI18n()
    const visibled = ref(false)
    const dom_container = ref(null)

    // 封面 title：完整元数据留给悬停/读屏（界面上不再重复标签）
    const metaTitle = computed(() => {
      const parts = [musicInfo.name, musicInfo.singer]
      if (musicInfo.album && musicInfo.album !== musicInfo.name) parts.push(musicInfo.album)
      return parts.filter(Boolean).join(' · ')
    })
    // 说明行：歌手 · 专辑；专辑为空或与歌名相同时只留歌手；没有歌时说实话
    const metaLine = computed(() => {
      if (!musicInfo.name) return t('player__not_playing')
      const parts = [musicInfo.singer]
      if (musicInfo.album && musicInfo.album !== musicInfo.name) parts.push(musicInfo.album)
      return parts.filter(Boolean).join(' · ')
    })

    const layout = computed(() => resolvePlayerLayout(appSetting['playDetail.layout']))
    const isImmersive = computed(() => layout.value === 'immersive')
    const isVinyl = computed(() => layout.value === 'vinyl')

    // P37：歌词舞台（off 时整层不挂载）。评论面板要打开时退回原歌词列 ——
    // 评论是覆盖层，压在全屏逐词动画上看不清两边
    const stageMode = computed(() => appSetting['playDetail.stage.mode'])
    const stageVisible = computed(() => !!stageMode.value && stageMode.value !== 'off' && !isShowPlayComment.value && !isShowLrcSelectContent.value)
    const windowsBoard = computed(() => isWindows && !isImmersive.value && !stageVisible.value)

    // Sample only the already displayed image. Cross-origin artwork can be
    // tainted; keep the theme tint rather than fetching an extra copy.
    const tone = ref('')
    const coverMissing = ref(false)
    watch([() => musicInfo.pic, () => musicInfo.id, isShowPlayerDetail], () => {
      tone.value = ''
      coverMissing.value = false
    })
    const coverFailed = ({ target }) => {
      if (target.getAttribute('src') === musicInfo.pic) coverMissing.value = true
    }
    const coverLoaded = ({ target }) => {
      if (!target.naturalWidth || target.getAttribute('src') !== musicInfo.pic) return
      try {
        const canvas = document.createElement('canvas')
        canvas.height = canvas.width = 12
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(target, 0, 0, 12, 12)
        const bytes = ctx.getImageData(0, 0, 12, 12).data
        let chosen = 0
        let weight = 28
        for (let i = 0; i < bytes.length; i += 4) {
          if (bytes[i + 3] < 160) continue
          const r = bytes[i]
          const g = bytes[i + 1]
          const b = bytes[i + 2]
          const high = Math.max(r, g, b)
          const low = Math.min(r, g, b)
          const score = high - low - 0.28 * Math.abs(high + low - 236)
          if (score > weight) {
            chosen = i
            weight = score
          }
        }
        if (weight > 28) tone.value = 'rgb(' + bytes.slice(chosen, chosen + 3).join(',') + ')'
      } catch {
        tone.value = ''
      }
    }
    const rootStyle = computed(() => {
      let size = appSetting['playDetail.style.fontSize'] / 100
      if (isFullscreen.value) size *= 1.4
      if (isImmersive.value) size *= 1.28
      return {
        '--playDetail-lrc-font-size': size + 'rem',
        '--player-tone': tone.value || '#6c91bc',
      }
    })

    let clickTime = 0

    const hide = () => {
      setShowPlayerDetail(false)
    }
    const handleContextMenu = () => {
      if (window.performance.now() - clickTime > 400) {
        clickTime = window.performance.now()
        return
      }
      clickTime = 0
      hide()
    }

    const hideComment = () => {
      setShowPlayComment(false)
      if (isShowPlayerDetail.value) void nextTick(() => dom_container.value?.querySelector('[data-player-view="lyric"]')?.focus())
    }

    // 双击空白/封面/歌词背景返回主页面播放界面。
    // 交互类元素（按钮、输入框、滚动区、歌词选择层、顶栏拖拽条）不接管，
    // 避免和单击点歌、拖进度、选词这些既有手势打架。
    const handleDblClickBack = (event) => {
      if (event.target.closest('button, a, input, select, textarea, [role="button"], [data-p19], [data-dt-header], .scroll, [contenteditable]')) return
      hide()
    }

    // ---- 焦点圈定 ----
    const focusables = () => {
      const root = dom_container.value
      if (!root) return []
      return [...root.querySelectorAll(FOCUSABLE)].filter((el) => {
        if (el.tabIndex < 0 || el.hasAttribute('disabled')) return false
        if (el.hasAttribute('data-sentinel')) return false
        if (el.closest('[inert]')) return false
        // display:none 的子树拿不到 offsetParent（含 .comment 关闭态）
        return el.offsetParent !== null || el === root
      })
    }
    const focusFirst = () => {
      const list = focusables()
      ;(list[0] ?? dom_container.value)?.focus()
    }
    const focusLast = () => {
      const list = focusables()
      ;(list[list.length - 1] ?? dom_container.value)?.focus()
    }

    const markHandled = (event) => {
      event.lx_handled = true
      event.preventDefault()
    }

    // Tab 循环：容器本身被聚焦（刚打开）或焦点不在层内时，也拉回层内首/尾
    const handleKeydown = (event) => {
      if (event.key !== 'Tab') return
      const list = focusables()
      if (!list.length) return
      const first = list[0]
      const last = list[list.length - 1]
      const active = document.activeElement
      const inside = dom_container.value?.contains(active) ?? false
      if (!inside || active === dom_container.value) {
        event.preventDefault()
        ;(event.shiftKey ? focusLast : focusFirst)()
        return
      }
      if (event.shiftKey) {
        if (active === first) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    // Esc 分层（挂在 document 上：面板被 Esc 关掉后焦点会掉到 body，
    // 只在容器上监听第二下就收不到了）：歌词菜单 / 文本选择（LyricPlayer 先吃）
    // → 评论面板 → 全屏 → 关层
    const handleDocumentKeydown = (event) => {
      if (event.key !== 'Escape' || event.lx_handled) return
      if (!isShowPlayerDetail.value) return

      if (isShowPlayComment.value) {
        hideComment()
        markHandled(event)
        return
      }
      if (isFullscreen.value) {
        void setFullScreen(false).then((fullscreen) => {
          isFullscreen.value = fullscreen
        })
        markHandled(event)
        return
      }
      markHandled(event)
      hide()
    }

    const handleAfterEnter = () => {
      if (isFullscreen.value) registerAutoHideMounse()

      visibled.value = true
      // 焦点落在容器本身，而不是某个「关闭类」按钮上（否则一进来回车就关层）
      void nextTick(() => {
        dom_container.value?.focus()
      })
    }

    const handleAfterLeave = () => {
      if (isShowPlayerDetail.value) return
      setShowPlayLrcSelectContentLrc(false)
      hideComment()
      visibled.value = false

      unregisterAutoHideMounse()
      // 焦点回到播放条的封面（打开详情页的入口）
      document.querySelector('[data-player-detail-trigger]')?.focus()
    }

    watch(isFullscreen, isFullscreen => {
      (isFullscreen ? registerAutoHideMounse : unregisterAutoHideMounse)()
    })

    onMounted(() => {
      document.addEventListener('keydown', handleDocumentKeydown)
    })
    onBeforeUnmount(() => {
      document.removeEventListener('keydown', handleDocumentKeydown)
      unregisterAutoHideMounse()
    })

    return {
      appSetting,
      metaTitle,
      metaLine,
      rootStyle,
      coverMissing,
      coverLoaded,
      coverFailed,
      layout,
      isImmersive,
      isVinyl,
      stageMode,
      stageVisible,
      windowsBoard,
      dom_container,
      playMusicInfo,
      isShowPlayerDetail,
      isShowPlayComment,
      isShowLrcSelectContent,
      musicInfo,
      hide,
      handleDblClickBack,
      handleContextMenu,
      hideComment,
      handleAfterEnter,
      handleAfterLeave,
      handleKeydown,
      focusFirst,
      focusLast,
      visibled,
      isFullscreen,
      fullscreenExit() {
        void setFullScreen(false).then((fullscreen) => {
          isFullscreen.value = fullscreen
        })
      },
    }
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.container {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: grid;
  grid-template-rows: 40px minmax(0, 1fr) auto;
  overflow: hidden;
  border-radius: @radius-border;
  background-color: var(--color-content-background);
  color: var(--color-font);
  outline: none;
  contain: strict;
  -webkit-app-region: no-drag;
  --color-content-background: var(--color-main-background);
  --dt-pad: clamp(24px, 6vw, 100px);
  --dt-max: 1420px;
  --dt-muted: color-mix(in srgb, var(--color-font) 82%, var(--color-content-background));
  --dt-subtle: color-mix(in srgb, var(--color-font) 12%, transparent);
  --dt-lyric: color-mix(in srgb, var(--color-font) 75%, var(--color-content-background));
  --dt-accent: color-mix(in srgb, var(--color-font) 89%, var(--player-tone));
  --dt-cover: clamp(94px, min(34vw, calc(100vh - 290px)), 428px);

  &, * { box-sizing: border-box; }

  :focus-visible {
    outline: 2px solid var(--color-font);
    outline-offset: 2px;
  }

  @media (max-height: 580px) {
    grid-template-rows: 38px minmax(0, 1fr) auto;
    --dt-cover: clamp(80px, min(32vw, calc(100vh - 232px)), 320px);
  }
}

.windowsBoard {
  font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
}

.immersive {
  --color-content-background: #101621;
  --color-font: #fafbfd;
  --color-font-label: #d6dce7;
  --color-primary: #eef3ff;
  --color-primary-dark-200: #fafbff;
  --color-hover: rgba(255, 255, 255, .12);
  --color-line: rgba(255, 255, 255, .15);
  --color-line-strong: rgba(255, 255, 255, .27);
  --dt-accent: #fff;
  --dt-lyric: #c1c8d6;
  color-scheme: dark;
}

.bg {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(ellipse 62% 88% at 23% 26%, color-mix(in srgb, var(--player-tone) 24%, transparent), transparent 85%),
    radial-gradient(ellipse 44% 66% at 95% 95%, color-mix(in srgb, var(--player-tone) 10%, transparent), transparent);
}
.scrim {
  background:
    radial-gradient(ellipse 80% 85% at 12% 19%, color-mix(in srgb, var(--player-tone) 32%, transparent), transparent 80%),
    radial-gradient(ellipse 64% 70% at 92% 87%, #465a8555, transparent 90%),
    linear-gradient(156deg, #111a2a, #10131e 65%, #111826);
}
.main {
  position: relative;
  width: min(calc(100% - 2 * var(--dt-pad)), var(--dt-max));
  min-height: 0;
  margin: clamp(8px, 2.8vh, 32px) auto;
  display: grid;
  grid-template-columns: 42% minmax(0, 1fr);
  gap: clamp(22px, 5vw, 96px);
  grid-template-rows: minmax(0, 1fr);
}
.info {
  display: flex;
  flex-direction: column;
  align-items: center;
  align-self: center;
  min-width: 0;
  gap: clamp(12px, 3.2vh, 28px);
}
.img, .coverEmpty {
  display: block;
  width: var(--dt-cover);
  height: var(--dt-cover);
  object-fit: cover;
  border-radius: clamp(10px, 1.4vw, 22px);
  box-shadow: 0 20px 42px -14px #0c19374a, 0 2px 4px #0c193714;
}
.coverEmpty {
  color: #f3f8ff;
  background: radial-gradient(ellipse at 74% 10%, #ffbf94, transparent 58%), linear-gradient(145deg, #738eb9, #35497a 60%, #20283d);
  svg { display: block; width: 100%; height: 100%; }
}
.meta {
  max-width: 100%;
  min-width: 0;
  width: var(--dt-cover);
}
.title, .subtitle {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.title {
  font-size: clamp(21px, 2.3vw, 34px);
  font-weight: 650;
  line-height: 1.33;
}
.subtitle {
  font-size: clamp(13px, 1.2vw, 17px);
  line-height: 1.48;
  color: var(--dt-muted);
  margin-top: 6px;
}
.reading {
  position: relative;
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
}
.solo {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  gap: 8px;
  margin-block: 4px 12px;
  .info {
    justify-self: center;
    max-width: 90%;
    flex-direction: row;
    gap: 12px;
    align-items: center;
  }
  .img, .coverEmpty {
    flex: none;
    width: 46px;
    height: 46px;
    border-radius: 8px;
    box-shadow: 0 6px 14px -5px #0004;
  }
  .meta { width: auto; }
  .title { font-size: 16px; }
  .subtitle { font-size: 12px; margin-top: 2px; }
  .reading { width: min(100%, 1040px); justify-self: center; }
}
.showComment {
  .reading {
    width: min(100%, 710px);
    justify-self: center;
  }
}
.vinyl {
  --vinyl-size: min(42vw, calc(100vh - 276px), 504px);
  --dt-accent: color-mix(in srgb, var(--color-font) 66%, #dd614d);
  grid-template-columns: 45% minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  gap: clamp(8px, 1.8vh, 18px) clamp(24px, 4vw, 72px);

  .info { display: contents; }
  .meta {
    grid-column: 2;
    width: 100%;
    text-align: center;
    margin-top: clamp(6px, 3.3vh, 38px);
  }
  .title { font-size: clamp(22px, 2.55vw, 36px); }
  .subtitle { margin-top: 8px; }
  .reading { grid-column: 2; min-width: 0; }

  // Comments keep a smaller, stationary sleeve and give the reading
  // column more space. Never remount the reader when the layout changes.
  &.showComment {
    --vinyl-size: min(29vw, calc(100vh - 306px), 352px);
    grid-template-columns: 35% minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    column-gap: clamp(26px, 5.8vw, 100px);
    .info { display: flex; }
    .meta { margin: 0; }
    .title { font-size: clamp(20px, 2.2vw, 28px); }
  }
  @media (max-height: 580px) {
    --vinyl-size: min(39vw, max(160px, calc(100vh - 194px)));
    .meta { margin-top: 2px; }
    .title { font-size: 21px; }
    .subtitle { margin-top: 3px; }
    &.showComment { --vinyl-size: min(28vw, max(105px, calc(100vh - 253px))); }
  }
}
.sentinel {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
.sentinelTop { top: 0; }
.sentinelBottom { bottom: 0; }

@media (prefers-reduced-motion: no-preference) {
  .enter:not(.static) { animation: enterDetail .2s ease-out both; }
  .leave:not(.static) { animation: enterDetail .14s ease-in reverse both; }
}
@keyframes enterDetail {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .container * {
    animation: none !important;
    transition: none !important;
  }
}
.static * {
  animation: none !important;
  transition: none !important;
}
</style>
