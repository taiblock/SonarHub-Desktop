<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-22 -->
<!-- P22：传输组（上一首/播放/下一首）可居中。三层包裹只为这一件事服务 ——
     非居中时三层是 display:contents，子元素回到 P19 的扁平 flex 流，
     DOM 与 Tab 顺序一字未改；居中时 .player 变 grid 1fr auto 1fr，
     与详情页底栏同一套几何（P18 的 controlRow）。 -->
<template>
  <div :class="[$style.player, { [$style.fullStyle]: mode == 'full', [$style.centerPlay]: isCenterPlay }]">
    <!-- 全宽：进度条贴在播放条顶部通栏（原 FullWidthProgress） -->
    <div v-if="mode == 'full'" :class="$style.progressTop">
      <common-progress-bar v-if="!isShowPlayerDetail" :class-name="$style.progressTopBar" :progress="progress" :handle-transition-end="handleTransitionEnd" :is-active-transition="isActiveTransition" />
    </div>

    <!-- 左簇：封面 + 歌名。居中时占 1fr，靠 display:contents 在靠右模式里退回扁平流。
         双击整块（封面 / 歌名 / 空白）进入全屏歌词界面 —— 替代原来的顶栏圆按钮入口 -->
    <div :class="[$style.cluster, $style.leftCluster]" @dblclick="showPlayerDetail">
      <!-- P18：封面既是「打开详情页」的入口，就必须能被键盘到达（关闭详情页后焦点也回到这里） -->
      <div
        :class="[$style.picContent, { [$style.noMusic]: !hasMusic }]"
        :aria-label="$t('player__pic_tip')"
        :aria-disabled="hasMusic ? null : 'true'"
        role="button"
        tabindex="0"
        data-player-detail-trigger
        data-p19="pic"
        ignore-tip
        @contextmenu="handleToMusicLocation"
        @click="showPlayerDetail"
        @keydown.enter.prevent="showPlayerDetail"
        @keydown.space.prevent="showPlayerDetail"
      >
        <img v-if="musicInfo.pic" :src="musicInfo.pic" decoding="async" @error="imgError">
        <!-- P19：旧占位是等宽字「L X」（洛雪时代的商标），既不是品牌也不是内容，
             换成同一枚「枢轴双波」标记 —— 空态也认得出是谁在占位 -->
        <div v-else :class="$style.emptyPic" aria-hidden="true">
          <brand-glyph :size="20" />
        </div>
      </div>

      <div :class="$style.infoContent">
        <div :class="$style.title" :title="title" :aria-label="title + $t('copy_tip')" @click="handleCopy(title)">
          {{ title }}
        </div>
        <div :class="[$style.status, { [$style.statusOn]: !!statusText }]" :title="statusText">{{ statusText }}</div>
      </div>
    </div>

    <!-- 右簇：进度/时间 + 工具组 + 竖线 -->
    <div :class="[$style.cluster, $style.rightCluster]">
      <!-- 迷你：进度条是播放条底部一条独立细线（原 MiniWidthProgress） -->
      <play-progress v-if="mode == 'mini'" />

      <!-- 中等 / 全宽：时间行（中等档把进度条塞在时间中间，原 MiddleWidthProgress） -->
      <div v-if="mode != 'mini'" :class="[$style.timeContent, { [$style.timeInline]: mode == 'middle' }]" data-p19="time">
        <span>{{ nowPlayTimeStr }}</span>
        <div v-if="mode == 'middle'" :class="$style.progressInline">
          <common-progress-bar v-if="!isShowPlayerDetail" :class-name="$style.progressBar" :progress="progress" :handle-transition-end="handleTransitionEnd" :is-active-transition="isActiveTransition" />
        </div>
        <span v-else :class="$style.timeSplit">/</span>
        <span>{{ maxPlayTimeStr }}</span>
      </div>

      <control-btns />
      <!-- P19：工具组（含歌词面板）与传输组之间一道竖线。
           两组都是「图标按钮」，图标尺寸不同（16 / 16+18），不隔开会被读成一条 7 个的按钮带 -->
      <div :class="$style.divider" data-p19="divider" aria-hidden="true" />
    </div>

    <div :class="$style.transportWrap">
      <div :class="$style.playBtnContent" data-p19="transport">
        <button
          type="button"
          :class="[$style.transportBtn, { [$style.disabled]: !hasMusic }]"
          :aria-label="$t('player__prev')"
          :aria-disabled="hasMusic ? null : 'true'"
          data-p19="prev"
          @click="handlePrev"
        >
          <transport-mark kind="previous" :size="16" />
        </button>
        <button
          type="button"
          :class="[$style.playBtn, { [$style.disabled]: !hasMusic }]"
          :aria-label="isPlay ? $t('player__pause') : $t('player__play')"
          :aria-disabled="hasMusic ? null : 'true'"
          data-p19="play"
          @click="handleTogglePlay"
        >
          <transport-mark :kind="isPlay ? 'pause' : 'play'" :size="19" />
        </button>
        <button
          type="button"
          :class="[$style.transportBtn, { [$style.disabled]: !hasMusic }]"
          :aria-label="$t('player__next')"
          :aria-disabled="hasMusic ? null : 'true'"
          data-p19="next"
          @click="handleNext"
        >
          <transport-mark kind="next" :size="16" />
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { computed } from '@common/utils/vueTools'
import { useRouter } from '@common/utils/vueRouter'
import { writeClipboardText } from '@renderer/utils/ipc'
import BrandGlyph from '../Toolbar/BrandGlyph.vue'
import TransportMark from './TransportMark.vue'
import ControlBtns from './ControlBtns.vue'
import PlayProgress from './PlayProgress.vue'
import usePlayProgress from '@renderer/utils/compositions/usePlayProgress'
import {
  statusText,
  musicInfo,
  isShowPlayerDetail,
  isPlay,
  playInfo,
  playMusicInfo,
} from '@renderer/store/player/state'
import {
  setMusicInfo,
  setShowPlayerDetail,
} from '@renderer/store/player/action'
import { appSetting } from '@renderer/store/setting'
import { togglePlay, playNext, playPrev } from '@renderer/core/player'
import { LIST_IDS } from '@common/constants'
import { formatMusicName } from '@renderer/utils'

export default {
  name: 'CorePlayBar',
  components: {
    BrandGlyph,
    TransportMark,
    ControlBtns,
    PlayProgress,
  },
  setup() {
    const router = useRouter()

    // 原来三档各是一份 300 行组件，只有进度条位置不同；现在一份模板按设置切位置
    const mode = computed(() => appSetting['common.playBarProgressStyle'])
    // P22：传输组位置与进度条样式正交 —— 3 档进度条样式 × 2 种按钮位置，不并成六选一
    const isCenterPlay = computed(() => appSetting['common.playBarPlayBtnsPosition'] == 'center')

    const {
      nowPlayTimeStr,
      maxPlayTimeStr,
      progress,
      isActiveTransition,
      handleTransitionEnd,
    } = usePlayProgress()

    // P19：空态用 aria-disabled + 45% 表达，仍可聚焦（读屏能念出「不可用」，
    // 也不会因为控件消失让这条 66 高的条忽宽忽窄）
    const hasMusic = computed(() => !!musicInfo.id)

    const showPlayerDetail = () => {
      if (!hasMusic.value) return
      setShowPlayerDetail(true)
    }
    const handleCopy = (text) => {
      if (!hasMusic.value) return
      void writeClipboardText(text)
    }

    const imgError = () => {
      setMusicInfo({ pic: null })
    }

    const handlePrev = () => {
      if (!hasMusic.value) return
      void playPrev()
    }
    const handleNext = () => {
      if (!hasMusic.value) return
      void playNext()
    }
    const handleTogglePlay = () => {
      if (!hasMusic.value) return
      togglePlay()
    }

    const handleToMusicLocation = () => {
      const listId = playMusicInfo.listId
      if (!listId || listId == LIST_IDS.DOWNLOAD || !playMusicInfo.musicInfo) return
      if (playInfo.playIndex == -1) return
      void router.push({
        path: '/list',
        query: {
          id: listId,
          scrollIndex: playInfo.playIndex,
        },
      })
    }

    const title = computed(() => {
      return musicInfo.name
        ? formatMusicName(appSetting['download.fileName'], musicInfo.name, musicInfo.singer)
        : ''
    })

    return {
      mode,
      isCenterPlay,
      musicInfo,
      nowPlayTimeStr,
      maxPlayTimeStr,
      progress,
      isActiveTransition,
      handleTransitionEnd,
      handleCopy,
      imgError,
      statusText,
      title,
      showPlayerDetail,
      isPlay,
      hasMusic,
      handleTogglePlay,
      handleNext,
      handlePrev,
      handleToMusicLocation,
      isShowPlayerDetail,
    }
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.player {
  position: relative;
  height: var(--den-playbar-h);
  // P10：分隔线走中性描边档，与顶栏下沿、内容卡左沿同一条线
  border-top: 1px solid var(--color-line);
  box-sizing: border-box;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  contain: strict;
  /* P19：上 0 / 下 6 ——「打开歌词面板」按钮就在这条条的右上角上方，
     上留白会把面板底边顶得更远；下 6 让封面与窗口底沿之间透出一点窗口框色 */
  padding: 0 6px 6px;
  z-index: 2;

  * {
    box-sizing: border-box;
  }

  &:before {
    .mixin-after();
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    /* 窗口框色在某些主题（月里嫦娥等带底图的主题）是透明的——直接铺会透出 #root 的主题底图，
       播放条上就压着一张照片。叠一层内容面做底，框色只在它不透明时生效。 */
    background-image:
      linear-gradient(var(--color-panel), var(--color-panel)),
      linear-gradient(var(--color-canvas), var(--color-canvas));
    opacity: 1;
    z-index: -1;
  }

  // 全宽档的进度条占用了顶部 2px，所以去掉 1px 分隔线、上边距收到 4
  // （原先是 8 —— 66 - 8 - 6 = 52，比 54 的封面还矮 2px，contain:strict 会把封面裁掉上下各 1px）
  &.fullStyle {
    padding: 4px 6px 6px;
    border-top: none;
  }

  // P22：传输组居中 —— 与详情页底栏 controlRow 同一套几何（1fr auto 1fr）。
  // 两侧等宽，所以中间项的中心恒等于播放条的物理中线；窗口变窄时先压两侧，
  // 两侧都压到内容宽度就不再压 —— 不会出现绝对定位那种「压在工具组上面」。
  &.centerPlay {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    // 必须显式单行：DOM 顺序是 左(列1) → 右(列3) → 传输(列2)，
    // 网格的稀疏自动放置会「只往后找空位」，落到列 2 的传输组会被顶到第 2 行，
    // 播放键就掉到播放条外面去了（实测 y 超出 23px）。钉住 grid-row 才是三件并排。
    grid-template-rows: 1fr;

    .cluster {
      display: flex;
      flex-flow: row nowrap;
      align-items: center;
      min-width: 0;
    }

    .leftCluster {
      grid-column: 1;
      grid-row: 1;

      // 歌名吃掉左簇剩余宽度；min-width:0 才让 ellipsis 生效（否则长歌名撑破 1fr）
      .infoContent {
        flex: 1 1 auto;
        min-width: 0;
      }
    }

    .rightCluster {
      grid-column: 3;
      grid-row: 1;
      justify-content: flex-end;
      // 与中间传输组拉开一档，避免工具组贴着播放键
      padding-left: 16px;

      // 中等档的时间行原本定宽 30%（相对整条播放条），进右簇后改由簇内分配
      .timeInline {
        width: auto;
        flex: 1 1 auto;
      }
    }

    .transportWrap {
      display: flex;
      grid-column: 2;
      grid-row: 1;
      align-items: center;
      justify-content: center;
    }

    // 传输组独占中间之后，这条竖线不再「隔开工具组与传输组」，
    // 留在右端只会贴着窗口边悬空；居中模式下撤掉（靠右模式下它仍是 P19 的那道线）
    .divider {
      display: none;
    }
  }
}

/* P22：靠右模式下三层包裹完全透明 —— 子元素直接回到 .player 的 flex 流，
   顺序仍是 P19 的「封面 → 歌名 → 时间 → 工具组 → 竖线 → 传输组」，
   DOM 与 Tab 顺序都没有变化，只是多了一层不参与布局的 div */
.cluster,
.transportWrap {
  display: contents;
}

/* P42：热区从 8px 收到细线本身。原来 padding-bottom:6px 只是给 mask 撑出
   6px 命中区，结果设置页滚到底时最后一行控件正好落进这条透明热区，点不到
   （探针只能 scrollIntoView(center) 绕开，用户真实会遇到）。改成容器只有
   2px 细线高，视觉位置不变（仍贴播放条顶沿），mask 的 height:100% 现在
   只覆盖这 2px —— 播放条本身点起来更"紧"，但不再吞掉上方内容区的点击。 */
.progressTop {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
}
.progressTopBar {
  height: 2px;
  border-radius: 0;
}

/* P19：封面钉死 54×54。原来写 height:100% + aspect-ratio —— 高度一旦跟着
   padding 变（0 6px 6px 的可用高是 59），封面就长到 59，和右簇的图标不在一条视觉轴上 */
.picContent {
  flex: none;
  /* 封面恒等于播放条高 −12（上下各 6），标准档仍是 P19 的 54 */
  width: var(--den-bar-cover);
  height: var(--den-bar-cover);
  opacity: 1;
  transition: opacity @transition-fast;
  display: flex;
  justify-content: center;
  cursor: pointer;

  &:hover {
    opacity: .8;
  }

  // 空态：仍可点（点了没有反应），但不再装成「有封面可点」
  &.noMusic {
    cursor: default;
    opacity: .45;
  }

  // 键盘用户的入口：容器用的是 contain:strict，环画在里面
  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: @radius-border;
  }

  img {
    box-shadow: 0 0 2px rgba(0, 0, 0, 0.3); // 特例：进度条拇指可视性微光，非层级语义，不收敛
    max-width: 100%;
    max-height: 100%;
    border-radius: @radius-border;
  }

  .emptyPic {
    background-color: var(--color-primary-light-900-alpha-200);
    border-radius: @radius-border;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    // 占位标记跟文字同档：次要色，不抢歌名的位置
    color: var(--color-font-label);
    user-select: none;
  }

}

.infoContent {
  padding: 0 10px;
  /* P56：flex:1 1 180px 给歌名一个可用的基准宽度。原来 flex:auto(1 1 auto)
     在「封面+歌名」这个 grid/flex 项里会被右侧工具组压到 60px，长歌名只剩省略号。
     右侧空间不足时由 rightCluster 内部压缩时间槽，而不是先牺牲歌名。 */
  flex: 1 1 180px;
  max-width: 420px;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  align-items: flex-start;
  font-size: var(--den-fs-title);
  color: var(--color-font);
  min-width: 88px;
  line-height: 1.5;
}

.title {
  max-width: 100%;
  font-size: var(--den-fs-title);
  font-weight: 500;
  color: var(--color-font);
  .mixin-ellipsis-1();
}
/* 歌词是配角：默认不占高（无歌词时歌名垂直居中），有声时才留一行 */
.status {
  padding-top: 0;
  height: 0;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
  .mixin-ellipsis-1();
  max-width: 100%;

  &.statusOn {
    padding-top: 3px;
    height: 20px;
  }
}

/* P19：时间给固定槽位 88 右对齐 + 等宽数字。
   原来「00:00 / 00:00」是自然宽度，秒数从 9 跳到 10 时整串会左右抖，
   连带右边 7 个按钮跟着挪；tabular-nums 让每个数字同宽，槽位不变就等于不抖 */
.timeContent {
  flex: none;
  min-width: var(--den-time-w);
  margin-right: 12px;
  text-align: right;
  .mixin-tabular-readout();
  // --color-550 在窗口框底色上只有 3.3（13px 正文要 4.5），换成次要文字色后 4.75
  color: var(--color-font-label);
  font-size: var(--den-fs-title);

  // 中等档：时间、进度条、总时长排成一行，进度条吃掉中间剩余宽度
  &.timeInline {
    width: 30%;
    display: flex;
    flex-flow: row nowrap;
    align-items: center;
    margin-right: 0;
    text-align: left;
  }
}
.progressInline {
  flex: auto;
  position: relative;
  margin: 0 8px;
  padding: 8px 0;
}
.timeSplit {
  margin: 0 3px;
}

/* 工具组与传输组之间的分隔：1×20 的线，高度取 20（比 16 的图标高一档，
   视觉上像「把两组按钮括起来」，又不至于高到 28 变成一条栏） */
.divider {
  flex: none;
  width: 1px;
  height: var(--den-divider-h);
  margin: 0 10px;
  background-color: var(--color-line);
}

/* P19：传输组 118 = 4 + 28 + 10 + 34 + 10 + 28 + 4。
   两个 4px 是对称留白 —— 圆底播放键比两侧大 6，靠留白把光学校准回中线 */
.playBtnContent {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  padding: 0 4px;
  /* 标准档 10px = P19 传输组 118 宽；另两档由同一 gap token 派生 */
  gap: calc(var(--den-tool-gap) + 4px);
}

.transportBtn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--den-tool-btn);
  height: var(--den-tool-btn);
  padding: 0;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font);
  cursor: pointer;
  transition: color @transition-fast, background-color @transition-fast;

  svg {
    fill: currentColor;
    filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.2));
  }

  &:hover {
    background-color: var(--color-hover);
  }
  &:active {
    transform: scale(.94);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
}

/* 主键：34 正圆 + 选中底色 + 1px 描边。
   三个键原来一样大、一样是强调色，读者分不出哪个是「播」——
   圆底 + 更大 + 强调色，三个通道同时把主次拉开 */
.playBtn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--den-play-btn);
  height: var(--den-play-btn);
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  background-color: var(--color-action);
  color: var(--color-action-ink);
  cursor: pointer;
  transition: background-color @transition-fast, transform @transition-fast;

  svg {
    fill: currentColor;
  }

  &:hover {
    background-color: var(--color-action-hover);
  }
  &:active {
    transform: scale(.96);
  }
  &:focus-visible {
    outline: 2px solid var(--color-action-focus);
    outline-offset: 2px;
  }
}

/* 空态：置灰、不可点，但仍可聚焦（不出现在 Tab 序列里的按钮 = 读屏找不到它） */
.disabled {
  opacity: .45;
  cursor: not-allowed;

  &:hover {
    background-color: transparent;
  }
  &:active {
    transform: none;
  }
}

/* 主键的圆底是「这是主键」的唯一线索，空态也不能把它擦掉 */
.playBtn.disabled, .playBtn.disabled:hover {
  opacity: 1;
  border-color: var(--color-line);
  color: var(--color-button-font-disabled);
  background-color: var(--color-button-background-disabled);
}

/* P56：歌名拿到 180px 基准后，900~1000 宽的窗口会把右侧传输键挤出视口。
   「舞台」在播放详情页右上角有同一档位的入口，窄窗先收掉底栏这颗文字键；
   全局歌词 / 歌词 / 队列仍保留，不牺牲核心可达性。 */
@media (max-width: 1000px) {
  .player :global([data-p42='bar-stage']) {
    display: none;
  }
  .infoContent {
    min-width: 64px;
  }
}

</style>
