<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template lang="pug">
div(:class="[$style.footer, { [$style.capsule]: isImmersive }]" data-p28="bar")
  //- P28 沉浸胶囊首行：歌名 + 歌手（左）· 当前/总时长（右）。
  //- 独立成行，不与进度行的时间槽共用 x，避免歌名压在 00:00 上。classic 下不渲染。
  div(v-if="status" :class="$style.statusText" role="status" :title="status") {{ status }}
  div(:class="$style.progressRow")
    span(:class="$style.timeLeft" data-p18="lbl-now") {{ nowPlayTimeStr }}
    //- role=group + aria-label 不只是给读屏：全屏的自动隐藏鼠标认「祖先有 aria-label」才不锁指针，
    //- 而轨上的鼠标事件实际落在进度条组件的透明命中层（.progressMask）上，那一层没有名字，
    //- 所以把名字挂到这一层，指针停在轨道上时不会被 requestPointerLock 吃掉
    div(:class="$style.trackWrap" data-p18="track" ignore-tip role="group" :aria-label="$t('player__progress')")
      common-progress-bar(
        :class-name="$style.progress"
        :progress="progress"
        :handle-transition-end="handleTransitionEnd"
        :is-active-transition="isActiveTransition"
        detail
      )
    span(:class="$style.timeRight" data-p18="lbl-max") {{ maxPlayTimeStr }}
  //- 控制行：左工具组（左沿=封面左沿）· 传输组（居中于舞台中线）· 右工具组（右沿=歌词栏右沿）
  div(:class="$style.controlRow")
    div(:class="$style.leftGroup" data-p18="tools-left")
      control-btns(group="left")
    div(:class="$style.transport" data-p18="transport")
      button(
        type="button"
        :class="[$style.transportBtn, { [$style.isDisabled]: noMusic }]"
        :aria-label="$t('player__prev')"
        :title="$t('player__prev')"
        :disabled="noMusic"
        :aria-disabled="noMusic ? 'true' : null"
        data-p18="prev"
        @click="handlePrev"
      )
        svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024" space="preserve")
          use(xlink:href="#icon-prevMusic")
      button(
        type="button"
        :class="[$style.playBtn, { [$style.isDisabled]: noMusic }]"
        :aria-label="isPlay ? $t('player__pause') : $t('player__play')"
        :title="isPlay ? $t('player__pause') : $t('player__play')"
        :aria-pressed="isPlay ? 'true' : 'false'"
        :disabled="noMusic"
        :aria-disabled="noMusic ? 'true' : null"
        data-p18="play"
        @click="handleTogglePlay"
      )
        svg(v-if="isPlay" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024" space="preserve")
          use(xlink:href="#icon-pause")
        svg(v-else version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024" space="preserve")
          use(xlink:href="#icon-play")
      button(
        type="button"
        :class="[$style.transportBtn, { [$style.isDisabled]: noMusic }]"
        :aria-label="$t('player__next')"
        :title="$t('player__next')"
        :disabled="noMusic"
        :aria-disabled="noMusic ? 'true' : null"
        data-p18="next"
        @click="handleNext"
      )
        svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024" space="preserve")
          use(xlink:href="#icon-nextMusic")
    div(:class="$style.rightGroup" data-p18="tools-right")
      control-btns(group="right")
</template>

<script setup>
import { computed } from '@common/utils/vueTools'
import { playNext, playPrev, togglePlay } from '@renderer/core/player'
import { status, isPlay, playMusicInfo } from '@renderer/store/player/state'
import { appSetting } from '@renderer/store/setting'
import usePlayProgress from '@renderer/utils/compositions/usePlayProgress'

import ControlBtns from './components/ControlBtns.vue'

// P28：沉浸版式把这条通栏底栏收成悬浮胶囊。默认 classic 时下面所有 capsule 样式都不生效，
// DOM 与 P18 逐字一致（门禁钉的就是 classic）。
const isImmersive = computed(() => appSetting['playDetail.layout'] === 'immersive')

const {
  nowPlayTimeStr,
  maxPlayTimeStr,
  progress,
  isActiveTransition,
  handleTransitionEnd,
} = usePlayProgress()

const noMusic = computed(() => !playMusicInfo.musicInfo)

const handlePrev = () => {
  if (noMusic.value) return
  void playPrev()
}
const handleNext = () => {
  if (noMusic.value) return
  void playNext()
}
const handleTogglePlay = () => {
  if (noMusic.value) return
  togglePlay()
}
</script>

<style lang="less" module>
.footer {
  width: min(calc(100% - 2 * var(--dt-pad)), var(--dt-max));
  margin: 0 auto;
  padding-bottom: 8px;
  display: grid;
  // Space only visible controls; an absent status must not leave a grid gutter.
  grid-template-rows: auto 24px auto;
  &.capsule { max-width: 1120px; }
}
.statusText {
  grid-row: 1;
  font-size: 12px;
  line-height: 1.4;
  color: var(--dt-muted);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: center;
}
.progressRow {
  grid-row: 2;
  display: grid;
  grid-template-columns: minmax(40px, auto) minmax(0, 1fr) minmax(40px, auto);
  gap: 14px;
  align-items: center;
}
.timeLeft, .timeRight {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--dt-muted);
  line-height: 1;
}
.timeRight { text-align: right; }
.trackWrap {
  position: relative;
  height: 24px;
  display: grid;
  align-items: center;
}
.trackWrap .progress {
  position: relative;
  background-color: color-mix(in srgb, var(--color-font) 17%, transparent);
  > div:first-child { background-color: var(--dt-accent); }
}
.controlRow {
  grid-row: 3;
  margin-top: 3px;
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  column-gap: 10px;
}
.leftGroup, .rightGroup, .transport { display: flex; align-items: center; }
.leftGroup { justify-content: flex-start; }
.rightGroup { justify-content: flex-end; }
.transport { gap: clamp(12px, 2.2vw, 32px); }
.transportBtn, .playBtn {
  display: grid;
  place-items: center;
  background: transparent;
  border: 0;
  border-radius: 50%;
  color: var(--color-font);
  padding: 0;
  height: 38px;
  width: 38px;
  cursor: pointer;
  transition: background-color .14s ease, transform .14s ease;
  svg { width: 20px; height: 20px; fill: currentColor; }
  &:not(.isDisabled):active { transform: scale(.96); }
}
.transportBtn:not(.isDisabled):hover { background-color: var(--dt-subtle); }
.playBtn {
  color: var(--color-content-background);
  background-color: var(--color-font);
  height: 50px;
  width: 50px;
  box-shadow: 0 5px 14px -6px #08193060;
  &:not(.isDisabled):hover { background-color: var(--dt-accent); }
  svg { width: 24px; height: 24px; }
}
.isDisabled { cursor: default; opacity: .43; }

@media (max-height: 580px) {
  .footer { padding-bottom: 6px; }
  .controlRow { margin-top: 2px; }
  .playBtn { height: 44px; width: 44px; }
}
@media (max-width: 720px) {
  .transport { gap: 6px; }
  .controlRow { column-gap: 4px; }
}
</style>
