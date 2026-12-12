<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <SoundEffectSection name="panner" :title="$t('player__sound_effect_panner')" data-audio-panner>
    <template #aside>
      <base-checkbox
        id="player__sound_effect_panner_enabled"
        :label="$t('player__sound_effect_panner_enabled')"
        :model-value="appSetting['player.soundEffect.panner.enable']"
        @update:model-value="updateEnabled"
      />
    </template>
    <SoundEffectRow
      name="panner-speed"
      :label="$t('player__sound_effect_panner_sound_speed')"
      :model-value="appSetting['player.soundEffect.panner.speed']"
      :min="1"
      :max="50"
      :display="appSetting['player.soundEffect.panner.speed']"
      :active="appSetting['player.soundEffect.panner.speed'] != 25"
      label-width="72px"
      @change="handleUpdateSpeed"
    />
    <SoundEffectRow
      name="panner-radius"
      :label="$t('player__sound_effect_panner_sound_r')"
      :model-value="appSetting['player.soundEffect.panner.soundR']"
      :min="1"
      :max="30"
      :display="appSetting['player.soundEffect.panner.soundR']"
      :active="appSetting['player.soundEffect.panner.soundR'] != 5"
      label-width="72px"
      @change="handleUpdateSoundR"
    />
  </SoundEffectSection>
</template>

<script setup>
import { appSetting, updateSetting } from '@renderer/store/setting'
import { ensureDefaultDevice } from '@renderer/utils/audio/device'
import SoundEffectRow from './SoundEffectRow.vue'
import SoundEffectSection from './SoundEffectSection.vue'

const updateEnabled = async(enabled) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.panner.enable': enabled })
}

const handleUpdateSoundR = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.panner.soundR': Math.round(value) })
}
const handleUpdateSpeed = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.panner.speed': Math.round(value) })
}
</script>
