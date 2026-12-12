<!-- P36：声场宽度。中侧（M/S）加宽，0 = 单声道、10 = 原样、20 = 侧信号加倍 -->
<template>
  <SoundEffectSection name="width" :title="$t('player__sound_effect_width')" data-audio-width>
    <template #aside>
      <base-checkbox
        id="player__sound_effect_width_enabled"
        :label="$t('player__sound_effect_width_enabled')"
        :model-value="appSetting['player.soundEffect.width.enable']"
        @update:model-value="updateEnabled"
      />
    </template>
    <SoundEffectRow
      name="width"
      :label="$t('player__sound_effect_width_value')"
      :model-value="appSetting['player.soundEffect.width.value']"
      :min="0"
      :max="20"
      :display="widthLabel"
      :active="appSetting['player.soundEffect.width.value'] != 10"
      label-width="72px"
      data-audio-width-slider
      :value-attrs="{ 'data-audio-width-value': '' }"
      @change="handleUpdateWidth"
    />
  </SoundEffectSection>
</template>

<script setup>
import { computed } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { ensureDefaultDevice } from '@renderer/utils/audio/device'
import SoundEffectRow from './SoundEffectRow.vue'
import SoundEffectSection from './SoundEffectSection.vue'

// 存的是 0–20 的整数（÷10 就是倍率）。显示成倍率比显示 0–20 好读：
// 用户不理解「14」是什么，但「×1.4」一眼知道比原样宽一点。
const widthLabel = computed(() => {
  const value = appSetting['player.soundEffect.width.value']
  if (value === 0) return 'MONO'
  if (value === 10) return '×1.0'
  return `×${(value / 10).toFixed(1)}`
})

// M3：改造前这两处都没切设备。声场宽度同样跑在 Web Audio 链上，
// 指定了具体输出设备时改它同样不生效 —— 与其余四个面板保持一致。
const updateEnabled = async(enabled) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.width.enable': enabled })
}

const handleUpdateWidth = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.width.value': Math.round(value) })
}
</script>
