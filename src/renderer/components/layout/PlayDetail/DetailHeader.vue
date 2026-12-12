<template lang="pug">
div(:class="[$style.header, { [$style.toLeft]: position === 'left', [$style.onCover]: isImmersive }]")
  //- P40：详情层是整屏覆盖，右上三点又和窗口键长得一模一样 —— 沉浸版式里根本看不出
  //- 「第一颗灰点就是退出」。左上角给一颗带箭头的显式返回键，出口一眼可见（Esc 仍然有效）
  button(
    type="button"
    :class="$style.back"
    :aria-label="$t('player__detail_back')"
    :title="$t('player__detail_back')"
    ignore-tip
    data-p40="back"
    @click="$emit('hide')"
  )
    svg(viewBox="0 0 24 24" aria-hidden="true")
      path(d="M14.5 5.5 8 12l6.5 6.5")
    span {{ $t('player__detail_back') }}
  div(:class="$style.views" role="group" :aria-label="$t('player__lyric_region')")
    button(type="button" data-player-view="lyric" :aria-pressed="String(!isShowPlayComment)" @click="switchView(false)") {{ $t('player__lyric_short') }}
    button(
      type="button" data-player-view="comment" data-p18="ico-cmt"
      :aria-pressed="String(isShowPlayComment)" :disabled="!playMusicInfo.musicInfo"
      @click="switchView(true)"
    ) {{ $t('comment__show') }}
  SettingSegmented(
    name="detail-layout" data-p32="layout-switch" :class="$style.layoutSwitch"
    :aria-label="$t('player__detail_layout_toggle')"
    :options="layouts" :model-value="layout"
    @update:model-value="updateSetting({ 'playDetail.layout': $event })"
  )
  //- P41：全局歌词（桌面浮窗）早就有了，但站在歌词页只能靠底栏胶囊开关，调字号还得去设置页。
  //- 这里给一个就地入口：单击开浮层，开关/字号/透明度/对齐/方向/置顶一次调完。
  button(
    ref="domGlobalLyricBtn"
    type="button"
    :class="$style.layout"
    :aria-label="$t('player__global_lyric_settings')"
    :title="$t('player__global_lyric_settings')"
    :aria-expanded="String(showGlobalLyric)"
    ignore-tip
    data-p41="global-trigger"
    @click="toggleGlobalLyric"
  )
    svg(viewBox="0 0 24 24" aria-hidden="true")
      rect(x="3" y="5" width="18" height="14" rx="2")
      path(d="M7 9.5h10M7 13h7")
    span {{ $t('player__global_lyric') }}
  //- P40：舞台模式原本只能进设置页改，站在歌词页根本找不到开关。
  //- 这里放一颗就地循环键：关 → 镜台 → 流光 → 浮名 → 花火 → 关，和设置页写同一个键
  button(
    type="button"
    :class="$style.layout"
    :aria-label="stageLabel"
    :aria-pressed="String(stageMode !== 'off')"
    :title="stageLabel"
    ignore-tip
    data-p40="stage-toggle"
    @click="cycleStage"
  )
    svg(viewBox="0 0 24 24" aria-hidden="true")
      path(d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z")
      path(d="M18 16.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6.6-1.9Z")
    span {{ $t('player__stage_toggle') }} · {{ $t('setting_lyric_stage_' + stageMode) }}
  div(v-if="!isFullscreen" :class="$style.dots" data-p18="dots")
    button(
      type="button"
      :class="[$style.btn, $style.min]"
      :aria-label="$t('min')"
      :title="$t('min')"
      ignore-tip
      @click="minWindow"
    )
      span(:class="$style.dot")
    button(type="button" :class="[$style.btn, $style.max]" :aria-label="$t('max')" :title="$t('max')" ignore-tip @click="maxWindowToggle")
      span(:class="$style.dot")
    button(
      type="button"
      :class="[$style.btn, $style.close]"
      :aria-label="$t('player__hide_detail_tip')"
      :title="$t('player__hide_detail_tip')"
      ignore-tip
      @click="$emit('hide')"
    )
      span(:class="$style.dot")
  //- 全屏时只留一颗线性图标键：圆点在上面没有意义（窗口本身就是全屏）
  button(
    v-else
    type="button"
    :class="$style.fsExit"
    :aria-label="$t('fullscreen_exit')"
    :title="$t('fullscreen_exit')"
    ignore-tip
    @click="fullscreenExit"
  )
    svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve")
      use(xlink:href="#icon-fullscreen-exit")
  //- 浮层 teleport 到 #root，不受详情层 contain:strict 裁剪
  GlobalLyricQuick(
    v-model:show="showGlobalLyric"
    :trigger-el="domGlobalLyricBtn"
  )
</template>

<script setup>
import { computed, ref } from '@common/utils/vueTools'
import { playerLayoutOptions, resolvePlayerLayout } from '@renderer/utils/playerLayout'
import SettingSegmented from '@renderer/views/Setting/components/SettingSegmented.vue'
import GlobalLyricQuick from './components/GlobalLyricQuick.vue'
import { isFullscreen } from '@renderer/store'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { isShowPlayComment, playMusicInfo } from '@renderer/store/player/state'
import { setShowPlayComment, setShowPlayLrcSelectContentLrc } from '@renderer/store/player/action'
import { minWindow, setFullScreen, maxWindowToggle } from '@renderer/utils/ipc'
import { useI18n } from '@renderer/plugins/i18n'

const t = useI18n()

defineProps({
  position: {
    type: String,
    default: 'right',
  },
})
defineEmits(['hide'])

const domGlobalLyricBtn = ref(null)
const showGlobalLyric = ref(false)

// 全局歌词面板直接开关。
const toggleGlobalLyric = () => {
  showGlobalLyric.value = !showGlobalLyric.value
}

const layout = computed(() => resolvePlayerLayout(appSetting['playDetail.layout']))
const layouts = computed(() => playerLayoutOptions(t))
const isImmersive = computed(() => layout.value === 'immersive')

// P40：舞台模式就地在详情页循环，和「设置 → 播放 → 歌词显示」写同一个键。
// 顺序与设置页的分段控件一致：关闭 → 镜台 → 流光 → 浮名 → 花火
const STAGE_MODES = ['off', 'still', 'classic', 'fume', 'hanabi']
const stageMode = computed(() => {
  const value = appSetting['playDetail.stage.mode']
  return STAGE_MODES.includes(value) ? value : 'off'
})
const stageLabel = computed(() => `${t('player__stage_toggle')}：${t('setting_lyric_stage_' + stageMode.value)}`)
const switchView = comment => {
  setShowPlayLrcSelectContentLrc(false)
  setShowPlayComment(comment)
}
const cycleStage = () => {
  switchView(false)
  const index = STAGE_MODES.indexOf(stageMode.value)
  updateSetting({ 'playDetail.stage.mode': STAGE_MODES[(index + 1) % STAGE_MODES.length] })
}

const fullscreenExit = () => {
  void setFullScreen(false).then((fullscreen) => {
    isFullscreen.value = fullscreen
  })
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.header {
  position: relative;
  width: 100%;
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 0 10px 0 14px;
  font-family: inherit;
  -webkit-app-region: drag;

  &.toLeft .dots { order: -1; }
  button {
    -webkit-app-region: no-drag;
    font: inherit;
    line-height: 1;
    font-size: 12px;
    cursor: pointer;
    color: var(--dt-muted);
    background: none;
    border-radius: 7px;
    border: 0;
    height: 30px;
    padding: 0 10px;
    &:not(:disabled):hover { background: var(--color-hover); color: var(--color-font); }
    &:disabled { opacity: .48; cursor: default; }
  }
}
.views {
  display: flex;
  align-items: center;
  margin-right: auto;
  margin-left: clamp(6px, 1.6vw, 24px);
  gap: 2px;
  button {
    min-width: 60px;
    &[aria-pressed='true'] {
      font-weight: 600;
      background-color: var(--dt-subtle);
      color: var(--color-font);
    }
  }
}
.back, .layout {
  display: flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.65;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}
.header .layoutSwitch {
  background: var(--dt-subtle);
  color: var(--color-font);
  border: 0;
  border-radius: 9px;
  padding: 3px;
  height: 34px;
  margin: 0 10px;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
  button {
    font-size: 12px;
    min-width: 52px;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    line-height: 1;
    color: var(--dt-muted);
    &:focus-visible { outline: 2px solid var(--color-font); outline-offset: -2px; }
    &[aria-pressed='true'] {
      background: var(--color-content-background);
      font-weight: 600;
      color: var(--color-font);
      box-shadow: 0 1px 4px #0207101a;
    }
  }
  @media (max-width: 930px) {
    margin: 0 4px;
    button { padding: 0 8px; min-width: 44px; }
  }
  @media (max-width: 635px) {
    margin: 0 2px;
    button { padding: 0 4px; min-width: 36px; }
  }
}
.onCover .views button[aria-pressed='true'] { background-color: #ffffff25; }
@media (max-width: 930px) {
  .header .layout {
    padding: 0 8px;
    span { display: none; }
    svg { width: 17px; height: 17px; }
    &[aria-pressed='true'] { background: var(--dt-subtle); }
  }
}
@media (max-width: 635px) {
  .back span { display: none; }
  .views { margin-left: 0; }
  .header { padding: 0 4px; gap: 0; }
}

.dots {
  display: flex;
  align-items: center;
  /* 用户反馈三点之间「太散」：命中区 24 → 20、间距 3 → 2，
     圆点仍是 13（macOS 尺寸档），视觉间隙由 14px 收到 9px */
  gap: 2px;
  padding: 0 0 0 8px;
  align-self: stretch;
  -webkit-app-region: no-drag;

  .btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    background: none;
    outline: none;
    cursor: pointer;
    border-radius: 50%;
    transition: background-color @transition-fast;

    .dot {
      display: block;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .16);
      transition: filter @transition-fast, box-shadow @transition-fast;
    }

    &:hover .dot {
      filter: brightness(1.12);
      box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .16), 0 0 0 3px var(--color-win-ring);
    }
    &:active .dot {
      filter: brightness(0.92);
    }
    // 窗口键的焦点环用主顶栏同款 box-shadow（圆形命中区套 outline 会成方框）
    &:focus-visible {
      box-shadow: var(--color-focus-ring);
    }
  }

  // 第一颗是「收起详情」，语义中性：用中性描边色，红点才代表关闭
  .max .dot {
    background-color: var(--color-win-max);
  }
  .min .dot {
    background-color: var(--color-win-min);
  }
  .close .dot {
    background-color: var(--color-win-close);
  }
}

.fsExit {
  align-self: center;
  margin: 0 10px;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: @radius-control;
  background: none;
  color: var(--color-font-label);
  cursor: pointer;
  -webkit-app-region: no-drag;
  transition: background-color @transition-fast, color @transition-fast;

  svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }

  &:hover {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
}
</style>
