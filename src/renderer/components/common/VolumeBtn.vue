<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <material-popup-btn :class="$style.btnContent">
    <button :class="[$style.btn, { [$style.barBtn]: size === 'bar' }]" :aria-label="isMute ? $t('player__volume_muted') : `${$t('player__volume')}${parseInt(volume * 100)}%`" @wheel="handleWheel">
      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="100%" viewBox="0 0 24 24" space="preserve">
        <use :xlink:href="icon" />
      </svg>
    </button>
    <template #content>
      <div :class="$style.setting">
        <div :class="$style.info">
          <span>{{ Math.trunc(volume * 100) }}%</span>
          <base-checkbox
            id="player__volume_mute"
            :model-value="isMute"
            :label="$t('player__volume_mute_label')"
            @update:model-value="saveVolumeIsMute($event)"
          />
        </div>
        <base-slider-bar :class="$style.slider" :value="volume" :min="0" :max="1" :step="0.01" @change="handleUpdateVolume" />
      </div>
    </template>
  </material-popup-btn>
</template>

<script setup>
import { computed } from '@common/utils/vueTools'
// import useNextTogglePlay from '@renderer/utils/compositions/useNextTogglePlay'
// import useToggleDesktopLyric from '@renderer/utils/compositions/useToggleDesktopLyric'
// import { musicInfo, playMusicInfo } from '@renderer/store/player/state'
import { saveVolumeIsMute } from '@renderer/store/setting'
import { volume, isMute } from '@renderer/store/player/volume'

// P19：播放条上的工具键统一 28×28 命中 / 16 图标（size="bar"）；
// 播放详情层底栏不传，保持原来的 24 宽 / 图标 100%（P18 已定稿的版式不动）
defineProps({
  size: {
    type: String,
    default: 'default',
  },
})

const handleWheel = (event) => {
  window.app_event.setVolume(Math.round(volume.value * 100 + (-event.deltaY / 100 * 2)) / 100)
}

const handleUpdateVolume = (val) => {
  window.app_event.setVolume(val)
}

const icon = computed(() => {
  return isMute.value
    ? '#icon-volume-mute-outline'
    : volume.value == 0
      ? '#icon-volume-off-outline'
      : volume.value < 0.3
        ? '#icon-volume-low-outline'
        : volume.value < 0.7
          ? '#icon-volume-medium-outline'
          : '#icon-volume-high-outline'
})

</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.btnContent {
  flex: none;
  height: 100%;
}

.btn {
  position: relative;
  // color: var(--color-button-font);
  justify-content: center;
  align-items: center;
  transition: color @transition-normal;
  cursor: pointer;
  background-color: transparent;
  border: none;
  width: 24px;
  display: flex;
  flex-flow: column nowrap;
  padding: 0;

  svg {
    transition: opacity @transition-fast;
    opacity: .6;
    filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.2));
  }
  &:hover {
    svg {
      opacity: .9;
    }
  }
  &:active {
    svg {
      opacity: 1;
    }
  }
}

/* 播放条形态：28 命中格 + 16 图标 + 「用色不用透明度」。
   原来的 opacity .6 在最深主题上把图标压到对比度 3 以下，读起来是「看不清」而不是「次要」 */
.btn.barBtn {
  width: var(--den-tool-btn);
  height: var(--den-tool-btn);
  border-radius: @radius-control;
  color: var(--color-font-label);

  svg {
    width: 16px;
    height: 16px;
    opacity: 1;
  }

  &:hover {
    background-color: var(--color-hover);
    color: var(--color-font);

    svg {
      opacity: 1;
    }
  }
  &:active {
    transform: scale(.94);

    svg {
      opacity: 1;
    }
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
}

.setting {
  display: flex;
  flex-flow: column nowrap;
  padding: 2px 3px;
  gap: @space-2;
  width: 140px;
}

.info {
  display: flex;
  flex-flow: row nowrap;
  justify-content: space-between;
  align-items: center;
  font-size: var(--den-fs-body);
  span {
    line-height: 1.2;
  }
}

.slider {
  width: 100%;
}

</style>
