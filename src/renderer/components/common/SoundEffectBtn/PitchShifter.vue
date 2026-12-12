<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <SoundEffectSection
    name="pitch"
    :title="$t('player__sound_effect_pitch_shifter')"
    :tip="$t('player__sound_effect_pitch_shifter_tip')"
    data-audio-pitch
  >
    <template #aside>
      <base-btn min @click="handleSetPreset(1)">{{ $t('player__sound_effect_pitch_shifter_reset_btn') }}</base-btn>
    </template>
    <!-- 倍率写在标签位、数值位留空：这一行只有一个量，把「0.85x」再显示一遍没意义。
         标签给定宽 44px —— 改造前不固定，拖动时 0.85x / 1.00x 宽度差会让滑块起点
         左右跳动，看起来像没跟住鼠标。 -->
    <SoundEffectRow
      name="pitch-rate"
      :label="`${playbackRate.toFixed(2)}x`"
      :model-value="playbackRate * 100"
      :min="50"
      :max="150"
      label-width="44px"
      data-audio-pitch-slider
      @change="handleUpdatePlaybackRate"
    />
  </SoundEffectSection>
</template>

<script setup>
import { computed } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { ensureDefaultDevice } from '@renderer/utils/audio/device'
import SoundEffectRow from './SoundEffectRow.vue'
import SoundEffectSection from './SoundEffectSection.vue'

const playbackRate = computed(() => appSetting['player.soundEffect.pitchShifter.playbackRate'])

const handleSetPreset = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.pitchShifter.playbackRate': value })
}

const handleUpdatePlaybackRate = (value) => {
  value = parseFloat((Math.round(value) / 100).toFixed(2))
  void handleSetPreset(value)
}
</script>
