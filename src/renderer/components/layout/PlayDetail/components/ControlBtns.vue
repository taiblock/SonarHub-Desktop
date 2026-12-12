<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template lang="pug">
//- 详情层底栏的两组工具键：左组 = 优先音质、可视化和歌词选择；右组 = 音效/倍速/音量/播放模式/加到歌单
div(:class="$style.group")
  template(v-if="group === 'left'")
    label(:class="$style.quality" :title="$t('setting__play_playQuality')")
      select(
        data-player-quality
        :aria-label="$t('setting__play_playQuality')"
        :value="appSetting['player.playQuality']"
        @change="setQuality($event.target.value)"
      )
        option(v-for="value in qualities" :key="value" :value="value") {{ value === 'flac24bit' ? 'FLAC 24' : value.toUpperCase() }}
      svg(viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true")
        path(d="m4 6 4 4 4-4")
    button(
      type="button"
      :class="[$style.iconBtn, { [$style.on]: appSetting['player.audioVisualization'] }]"
      :aria-label="$t('audio_visualization')"
      :title="$t('audio_visualization')"
      :aria-pressed="appSetting['player.audioVisualization'] ? 'true' : 'false'"
      data-p18="ico-vis"
      @click="toggleAudioVisualization"
    )
      svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve")
        use(xlink:href="#icon-audio-wave")
    button(
      type="button"
      :class="[$style.iconBtn, { [$style.on]: isShowLrcSelectContent }, { [$style.isDisabled]: !hasLyric }]"
      :aria-label="$t('lyric__select')"
      :title="$t('lyric__select')"
      :aria-pressed="isShowLrcSelectContent ? 'true' : 'false'"
      :disabled="!hasLyric"
      :aria-disabled="hasLyric ? null : 'true'"
      data-p18="ico-lrc"
      @click="toggleVisibleLrc"
    )
      svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" space="preserve")
        use(xlink:href="#icon-text")
  template(v-else)
    div(:class="$style.tool")
      common-sound-effect-btn
    div(:class="$style.tool")
      common-playback-rate-btn
    div(:class="$style.tool")
      common-volume-btn
    div(:class="$style.tool")
      common-toggle-play-mode-btn
    button(
      type="button"
      :class="[$style.iconBtn, { [$style.isDisabled]: noMusic }]"
      :aria-label="$t('player__add_music_to')"
      :title="$t('player__add_music_to')"
      :disabled="noMusic"
      :aria-disabled="noMusic ? 'true' : null"
      data-p18="ico-add"
      @click="handleAddMusicTo"
    )
      svg(version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" space="preserve")
        use(xlink:href="#icon-add-2")
  common-list-add-modal(v-model:show="isShowAddMusicTo" :music-info="playMusicInfo.musicInfo")
</template>

<script>
import { ref, computed } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'

import {
  isShowLrcSelectContent,
  isShowPlayComment,
  playMusicInfo,
} from '@renderer/store/player/state'
import { lyric } from '@renderer/store/player/lyric'
import {
  setShowPlayLrcSelectContentLrc,
  setShowPlayComment,
} from '@renderer/store/player/action'

import { TRY_QUALITYS_LIST } from '@renderer/core/music/utils'
import { dialog } from '@renderer/plugins/Dialog'
import { setMediaDeviceId } from '@renderer/plugins/player'
import { appSetting, updateSetting, saveMediaDeviceId, setEnableAudioVisualization } from '@renderer/store/setting'

export default {
  props: {
    group: {
      type: String,
      default: 'left',
    },
  },
  setup() {
    const t = useI18n()
    // const setting = useRefGetter('setting')
    // const setAudioVisualization = useCommit('setAudioVisualization')
    // const saveMediaDeviceId = useCommit('setMediaDeviceId')

    const qualities = [...TRY_QUALITYS_LIST, '128k'].reverse()
    const setQuality = value => {
      if (qualities.includes(value)) updateSetting({ 'player.playQuality': value })
    }
    const hasLyric = computed(() => lyric.lines.length > 0)
    const noMusic = computed(() => !playMusicInfo.musicInfo)

    const toggleVisibleLrc = () => {
      if (!hasLyric.value) return
      if (isShowPlayComment.value) setShowPlayComment(false)
      setShowPlayLrcSelectContentLrc(!isShowLrcSelectContent.value)
    }
    const isShowAddMusicTo = ref(false)
    const handleAddMusicTo = () => {
      if (noMusic.value) return
      isShowAddMusicTo.value = true
    }

    const toggleAudioVisualization = async() => {
      const newSetting = !appSetting['player.audioVisualization']
      if (newSetting && appSetting['player.mediaDeviceId'] != 'default') {
        const confirm = await dialog.confirm({
          message: t('setting__player_audio_visualization_tip'),
          cancelButtonText: t('cancel_button_text'),
          confirmButtonText: t('confirm_button_text'),
        })
        if (!confirm) return
        await setMediaDeviceId('default').catch(_ => _)
        saveMediaDeviceId('default')
      }
      setEnableAudioVisualization(newSetting)
    }

    return {
      appSetting,
      hasLyric,
      noMusic,
      isShowLrcSelectContent,
      toggleVisibleLrc,
      qualities,
      setQuality,
      toggleAudioVisualization,
      handleAddMusicTo,
      isShowAddMusicTo,
      playMusicInfo,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.group {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-1;
  min-width: 0;
}

.quality {
  display: flex;
  position: relative;
  align-items: center;
  color: var(--dt-muted);
  margin-right: 8px;
  select {
    color: inherit;
    appearance: none;
    background: transparent;
    border: 1px solid var(--color-line-strong);
    border-radius: 7px;
    font: inherit;
    font-weight: 550;
    font-size: 12px;
    line-height: 1;
    height: 30px;
    min-width: 76px;
    padding: 1px 24px 0 10px;
    cursor: pointer;
    &:hover { color: var(--color-font); background: var(--color-hover); }
  }
  option { background: var(--color-content-background); color: var(--color-font); }
  svg {
    position: absolute;
    right: 7px;
    width: 14px;
    height: 14px;
    pointer-events: none;
  }
}
.iconBtn {
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  background: none;
  color: var(--dt-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: @radius-control;
  transition: color @transition-fast, background-color @transition-fast;

  svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
  }

  &:hover {
    color: var(--color-font);
    background-color: var(--color-hover);
  }

  &.on {
    color: var(--color-primary);
  }
}

/* 共用的 4 颗（音效/倍速/音量/播放模式）：外壳负责 32×32 命中区，内层按钮铺满 */
.tool {
  flex: none;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;

  color: var(--dt-muted);
  > div {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
  }

  button {
    color: var(--dt-muted);
    border-radius: 7px;
    &:hover { background-color: var(--color-hover); color: var(--color-font); }
    svg { opacity: 1; color: inherit; }
    width: 32px;
    height: 32px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  svg {
    width: 18px;
    height: 18px;
  }
}

.isDisabled {
  opacity: .45;
  cursor: default;

  &:hover {
    color: var(--dt-muted);
    background-color: transparent;
  }
}
</style>
