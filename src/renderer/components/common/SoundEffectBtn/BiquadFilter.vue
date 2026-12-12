<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <SoundEffectSection
    name="eq"
    :title="$t('player__sound_effect_biquad_filter')"
    :divided="false"
    data-audio-eq
  >
    <template #aside>
      <!-- M2：总开关与设置页那个是同一个设置项。播放条上是「正在听」的地方，
           想对比「开与不开」在这里切最顺手，不必跳去设置页。 -->
      <base-checkbox
        id="player__sound_effect_biquad_filter_enabled"
        :label="$t('setting_audio_eq_enabled')"
        :model-value="eqEnabled"
        @update:model-value="handleToggle"
      />
      <base-btn min @click="handleReset">{{ $t('player__sound_effect_biquad_filter_reset_btn') }}</base-btn>
    </template>
    <p v-if="!eqEnabled" :class="$style.tip" data-audio-eq-off>{{ $t('setting_audio_eq_disabled_hint') }}</p>
    <!-- 十段走两列网格（中缝一条虚线），所以不复用 SoundEffectRow 的单行布局。
         但行标识统一挂 data-effect-row，探针不必再靠 CSS Modules 的哈希类名。 -->
    <div :class="$style.grid">
      <div v-for="(v, i) in EQ_FREQS" :key="v" :class="$style.row" :data-effect-row="`hz${v}`">
        <span :class="$style.label">{{ labels[i] }}</span>
        <base-slider-bar :class="$style.slider" :value="appSetting[eqSettingKey(v)]" :min="-EQ_GAIN_LIMIT" :max="EQ_GAIN_LIMIT" @change="handleUpdate(v, $event)" />
        <span :class="$style.value">{{ appSetting[eqSettingKey(v)] }}db</span>
      </div>
    </div>
    <div :class="$style.saveList">
      <base-btn v-for="item in PRESET_CURVES" :key="item.name" min @click="handleSetPreset(item)">{{ $t(`player__sound_effect_biquad_filter_preset_${item.name}`) }}</base-btn>
      <base-btn v-for="item in userPresetList" :key="item.id" min @click="handleSetPreset(item)" @contextmenu="handleRemovePreset(item.id)">{{ item.name }}</base-btn>
      <AddEQPresetBtn v-if="userPresetList.length < 31" @saved="loadUserPresets" />
    </div>
  </SoundEffectSection>
</template>

<script setup>
import { computed, onMounted, ref } from '@common/utils/vueTools'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { getUserEQPresetList, removeUserEQPreset } from '@renderer/store/soundEffect'
// M2：频点、幅值上限、曲线、键名拼装全部来自 effects.ts 这一处。
// 改造前这里的 `handleSetPreset` 手抄了十个键名，`handleReset` 又用循环生成一遍 ——
// 加一段频点要改三处，漏一处就出现「点了预设只有九段生效」。
import {
  EQ_FREQS,
  EQ_GAIN_LIMIT,
  PRESET_CURVES,
  eqSettingKey,
  eqSettingOfCurve,
} from '@renderer/utils/audio/effects'
import { ensureDefaultDevice } from '@renderer/utils/audio/device'
import AddEQPresetBtn from './AddEQPresetBtn.vue'
import SoundEffectSection from './SoundEffectSection.vue'

const labels = EQ_FREQS.map(num => num < 1000 ? num : `${num / 1000}k`)

// defaultSetting 已铺底，这里一定有值；老存档缺这个键时 mergeSetting 也补上了默认 true
const eqEnabled = computed(() => appSetting['player.soundEffect.biquadFilter.enable'])

const handleToggle = async(value) => {
  await ensureDefaultDevice()
  updateSetting({ 'player.soundEffect.biquadFilter.enable': value === true })
}

const handleUpdate = async(hz, value) => {
  await ensureDefaultDevice()
  updateSetting({ [eqSettingKey(hz)]: Math.round(value) })
}

const handleReset = async() => {
  await ensureDefaultDevice()
  updateSetting(eqSettingOfCurve(null))
}

const handleSetPreset = async(curve) => {
  await ensureDefaultDevice()
  // 主动点预设 = 想听这条曲线：即使此前 EQ 被旁路，也一并打开，避免「点了没变化」。
  updateSetting(eqSettingOfCurve(curve, true))
}

const userPresetList = ref([])
const loadUserPresets = async() => {
  userPresetList.value = await getUserEQPresetList()
}

const handleRemovePreset = async id => {
  await removeUserEQPreset(id)
  await loadUserPresets()
}

onMounted(() => {
  void loadUserPresets()
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.tip {
  margin: 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}

.grid {
  position: relative;
  display: flex;
  flex-flow: row wrap;
  justify-content: space-between;
  width: 100%;

  /* 两列的中缝 */
  &:before {
    .mixin-after();
    position: absolute;
    left: 50%;
    height: 100%;
    border-left: 1px dashed var(--color-primary-light-100-alpha-700);
  }
}

.row {
  display: flex;
  flex-flow: row nowrap;
  box-sizing: border-box;
  gap: @space-2;
  width: 50%;
  margin-bottom: @space-4;

  &:nth-child(odd) {
    padding-right: @space-25;
  }

  &:nth-child(even) {
    padding-left: @space-25;
  }

  &:nth-last-child(1),
  &:nth-last-child(2) {
    margin-bottom: 0;
  }
}

.label {
  flex: none;
  width: 40px;
  font-size: var(--den-fs-body);
  text-align: center;
}

.value {
  flex: none;
  width: 40px;
  font-size: var(--den-fs-body);
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.slider {
  flex: auto;
  min-width: 0;
}

.saveList {
  display: flex;
  flex-flow: row wrap;
  margin-top: @space-25;
  gap: @space-25;
}
</style>
