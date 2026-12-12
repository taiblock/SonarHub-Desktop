<!-- P45：三项"音色"级微调。都存 0–20 的整数，÷20 得到 0–1 的档位。
     与场景音效的关系：场景音效是"打包好的三件套"，这里是同一批参数的单旋钮，
     给愿意自己拧两格的人。放在「高级微调」折叠区里，不和场景卡抢位置。 -->
<template>
  <SoundEffectSection
    name="character"
    :title="t('player__sound_effect_character')"
    data-audio-character
  >
    <template #aside>
      <span :class="$style.current" data-audio-character-current>{{ summary }}</span>
    </template>
    <SoundEffectRow
      v-for="item in items"
      :key="item.key"
      :name="item.key"
      :label="t(item.labelKey)"
      :hint="t(item.tipKey)"
      :model-value="appSetting[item.settingKey]"
      :min="0"
      :max="20"
      :display="appSetting[item.settingKey] > 0 ? appSetting[item.settingKey] * 5 + '%' : t('player__sound_effect_off')"
      :active="appSetting[item.settingKey] > 0"
      label-width="72px"
      value-width="44px"
      :data-audio-character-slider="item.key"
      :value-attrs="{ 'data-audio-character-value': item.key }"
      @change="value => update(item.settingKey, value)"
    />
    <template #hint>{{ t('player__sound_effect_character_hint') }}</template>
  </SoundEffectSection>
</template>

<script setup>
import { computed } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { ensureDefaultDevice } from '@renderer/utils/audio/device'
import SoundEffectRow from './SoundEffectRow.vue'
import SoundEffectSection from './SoundEffectSection.vue'

const t = useI18n()

// 三档的排列顺序 = 信号链顺序（暖化 → 低频补偿 → 耳机串扰），
// 与设置页里其它分组的"从上到下即从左到右"一致。
const items = [
  { key: 'warmth', settingKey: 'player.soundEffect.warmth.amount', labelKey: 'player__sound_effect_warmth', tipKey: 'player__sound_effect_warmth_tip' },
  { key: 'bass', settingKey: 'player.soundEffect.bass.amount', labelKey: 'player__sound_effect_bass', tipKey: 'player__sound_effect_bass_tip' },
  { key: 'crossfeed', settingKey: 'player.soundEffect.crossfeed.amount', labelKey: 'player__sound_effect_crossfeed', tipKey: 'player__sound_effect_crossfeed_tip' },
]

const summary = computed(() => {
  const on = items.filter(item => appSetting[item.settingKey] > 0)
  return on.length == 0
    ? t('player__sound_effect_character_off')
    : on.map(item => t(item.labelKey)).join(' · ')
})

const update = async(key, value) => {
  await ensureDefaultDevice()
  updateSetting({ [key]: Math.round(value) })
}
</script>

<style lang="less" module>
.current {
  flex: none;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  white-space: nowrap;
}
</style>
