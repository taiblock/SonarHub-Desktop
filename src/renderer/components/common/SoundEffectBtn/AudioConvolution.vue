<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <SoundEffectSection
    name="convolution"
    :title="$t('player__sound_effect_convolution')"
    :divided="false"
    data-audio-convolution
  >
    <div :class="$style.presets">
      <base-checkbox
        v-for="item in convolutions"
        :id="`player__convolution_${item.name}`"
        :key="item.name"
        :class="$style.checkbox"
        :model-value="appSetting['player.soundEffect.convolution.fileName']"
        :label="$t(`player__sound_effect_convolution_file_${item.name}`)"
        :value="item.source"
        @update:model-value="updateConvolution($event)"
      />
    </div>
    <!-- 没选脉冲时两个滑块没有作用对象，整体压暗并禁用。
         改造前这两行各写一遍 label/slider/value 结构，与本组件之外的三处又各不相同。 -->
    <div :class="[$style.gains, { [$style.disabled]: disabledConvolution }]">
      <SoundEffectRow
        name="convolution-main"
        :label="$t('player__sound_effect_convolution_main_gain')"
        :model-value="appSetting['player.soundEffect.convolution.mainGain']"
        :min="0"
        :max="50"
        :disabled="disabledConvolution"
        :display="`${appSetting['player.soundEffect.convolution.mainGain'] * 10}%`"
        data-audio-convolution-main
        @change="handleUpdateMainGain"
      />
      <SoundEffectRow
        name="convolution-send"
        :label="$t('player__sound_effect_convolution_send_gain')"
        :model-value="appSetting['player.soundEffect.convolution.sendGain']"
        :min="0"
        :max="50"
        :disabled="disabledConvolution"
        :display="`${appSetting['player.soundEffect.convolution.sendGain'] * 10}%`"
        data-audio-convolution-send
        @change="handleUpdateSendGain"
      />
    </div>
    <div :class="$style.saveList">
      <base-btn v-for="item in userPresetList" :key="item.id" min @click="handleSetPreset(item)" @contextmenu="handleRemovePreset(item.id)">{{ item.name }}</base-btn>
      <AddConvolutionPresetBtn v-if="userPresetList.length < 31" :disabled="disabledConvolution" />
    </div>
  </SoundEffectSection>
</template>

<script setup>
import { ref, onMounted, computed } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { convolutions } from '@renderer/plugins/player'
import { ensureDefaultDevice } from '@renderer/utils/audio/device'
import AddConvolutionPresetBtn from './AddConvolutionPresetBtn.vue'
import SoundEffectRow from './SoundEffectRow.vue'
import SoundEffectSection from './SoundEffectSection.vue'
import { getUserConvolutionPresetList, removeUserConvolutionPreset } from '@renderer/store/soundEffect'

const updateConvolution = async val => {
  await ensureDefaultDevice()
  const target = convolutions.find(c => c.source == val)
  const setting = {
    'player.soundEffect.convolution.fileName': val,
  }
  if (target) {
    setting['player.soundEffect.convolution.mainGain'] = target.mainGain * 10
    setting['player.soundEffect.convolution.sendGain'] = target.sendGain * 10
  }
  updateSetting(setting)
}

const handleUpdateMainGain = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.convolution.mainGain': Math.round(value) })
}
const handleUpdateSendGain = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.convolution.sendGain': Math.round(value) })
}

// M3：这里原本只 saveMediaDeviceId 而漏了 setMediaDeviceId —— 设置里记着 default，
// 实际仍往旧设备送，表现是「点了预设没反应」。改用统一的 ensureDefaultDevice。
const handleSetPreset = async(item) => {
  await ensureDefaultDevice()
  updateSetting({
    'player.soundEffect.convolution.fileName': item.source,
    'player.soundEffect.convolution.mainGain': item.mainGain,
    'player.soundEffect.convolution.sendGain': item.sendGain,
  })
}
const userPresetList = ref([])
const handleRemovePreset = id => {
  void removeUserConvolutionPreset(id)
}

const disabledConvolution = computed(() => {
  return !appSetting['player.soundEffect.convolution.fileName']
})

onMounted(() => {
  void getUserConvolutionPresetList().then(list => {
    userPresetList.value = list
  })
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* 13 个脉冲名并排，靠换行收纳 */
.presets {
  display: flex;
  flex-flow: row wrap;
  gap: 8px;
  width: 100%;
}

.checkbox {
  margin-right: 10px;
  font-size: var(--den-fs-body);
}

.gains {
  display: flex;
  flex-flow: column nowrap;
  gap: 15px;
  width: 100%;
  transition: opacity @transition-normal;

  &.disabled {
    opacity: .4;
  }
}

.saveList {
  display: flex;
  flex-flow: row wrap;
  margin-top: 10px;
  gap: 10px;
}
</style>
