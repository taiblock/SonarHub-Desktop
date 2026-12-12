<template>
  <section :class="$style.panel" data-win-audio>
    <div :class="$style.top">
      <span>{{ copy.category }}</span>
      <strong data-win-active-preset>{{ current }}</strong>
    </div>
    <div v-if="!isDefault" :class="$style.notice" data-win-output-restriction>
      <p>{{ copy.blocked }}</p>
      <base-btn min :disabled="switching" data-win-default-output @click="useDefault">{{ copy.chooseDefault }}</base-btn>
    </div>
    <div :inert="!isDefault || switching" :class="$style.editor">
      <div :class="$style.toolbar">
        <setting-segmented
          v-model="group" name="win-preset-type" :aria-label="copy.presets" :options="groups"
        />
        <base-btn
          min data-win-audio-preset="flat" :aria-pressed="String(active?.id === 'flat')"
          @click="applyEffect(original)"
        >{{ t('setting_audio_scene_flat') }}</base-btn>
      </div>
      <div :class="$style.presets" role="group" :aria-label="group === 'recipe' ? t('setting_audio_recipe') : t('setting_audio_scene')">
        <button
          v-for="choice in choices" :key="choice.id" type="button"
          :class="[$style.preset, { [$style.selected]: choice === active }]"
          :aria-pressed="String(choice === active)" :data-win-audio-preset="choice.id"
          @click="applyEffect(choice)"
        ><strong>{{ title(choice) }}</strong><span>{{ t(keyFor(choice) + '_desc') }}</span></button>
      </div>
      <p :class="$style.hint">{{ copy.exclusive }}</p>
      <p v-if="vinylActive" :class="$style.hint">{{ t('setting_audio_vinyl_hint') }}</p>
      <details :class="$style.details" data-win-audio-eq @toggle="eqOpen = $event.target.open">
        <summary>{{ copy.eq }}</summary>
        <div v-if="eqOpen" :class="$style.body"><BiquadFilter /></div>
      </details>
      <details :class="$style.details" data-win-audio-advanced @toggle="advancedOpen = $event.target.open">
        <summary>{{ t('setting_audio_advance') }}</summary>
        <div v-if="advancedOpen" :class="$style.body">
          <AudioCharacter /><AudioWidth /><AudioPanner /><AudioConvolution /><PitchShifter />
        </div>
      </details>
    </div>
    <details :class="$style.details" data-win-audio-devices>
      <summary>{{ copy.devices }}</summary>
      <div :class="$style.body">
        <div :inert="!isDefault || switching">
          <div :class="$style.toolbar">
            <h3>{{ t('setting_audio_calib') }}</h3>
            <base-btn min @click="autoCalibrate">{{ t('setting_audio_calib_auto') }}</base-btn>
          </div>
          <div :class="$style.options">
            <base-btn
              v-for="id in calibrationIds" :key="id" min :aria-pressed="String(calibration === id)"
              :class="{ [$style.selected]: calibration === id }" @click="setCalibration(id)"
            >{{ t('setting_audio_calib_' + id) }}</base-btn>
          </div>
        </div>
        <h3>{{ t('setting_audio_system') }}</h3>
        <div :class="$style.options">
          <base-btn v-for="item in systems" :key="item" min @click="openSystem(item)">{{ t('setting_audio_panel_' + item) }}</base-btn>
        </div>
      </div>
    </details>
    <p v-if="status" :class="$style.hint" role="status" aria-live="polite">{{ status }}</p>
  </section>
</template>

<script setup>
import { computed, ref } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { guessToneProfile, setMediaDeviceId } from '@renderer/plugins/player'
import { openAudioPanel } from '@renderer/utils/ipc'
import { CALIB_HINTS, EFFECT_RECIPES, EFFECT_SCENES, isEffectActive, settingOfEffect, stateFromSetting, stateKey } from '@renderer/utils/audio/effects'
import SettingSegmented from '@renderer/views/Setting/components/SettingSegmented.vue'
import BiquadFilter from '@renderer/components/common/SoundEffectBtn/BiquadFilter.vue'
import AudioPanner from '@renderer/components/common/SoundEffectBtn/AudioPanner.vue'
import AudioConvolution from '@renderer/components/common/SoundEffectBtn/AudioConvolution.vue'
import PitchShifter from '@renderer/components/common/SoundEffectBtn/PitchShifter.vue'
import AudioWidth from '@renderer/components/common/SoundEffectBtn/AudioWidth.vue'
import AudioCharacter from '@renderer/components/common/SoundEffectBtn/AudioCharacter.vue'
import { useSettingsLabels } from './labels'

const t = useI18n()
const copy = useSettingsLabels()
const currentState = computed(() => stateKey(stateFromSetting(key => appSetting[key])))
const original = EFFECT_SCENES.find(effect => effect.id === 'flat')
const variants = [...EFFECT_RECIPES, ...EFFECT_SCENES]
const active = computed(() => variants.find(item => isEffectActive(item, currentState.value)))
const group = ref(active.value?.kind === 'scene' && active.value !== original ? 'scene' : 'recipe')
const groups = computed(() => [
  { value: 'recipe', label: t('setting_audio_recipe') },
  { value: 'scene', label: t('setting_audio_scene') },
])
const choices = computed(() => group.value === 'recipe' ? EFFECT_RECIPES : EFFECT_SCENES.filter(item => item !== original))
const keyFor = item => `setting_audio_${item.kind}_${item.id}`
const title = item => t(keyFor(item))
const current = computed(() => active.value ? title(active.value) : t('setting_audio_scene_custom'))
const vinylActive = computed(() => Number(appSetting['player.soundEffect.vinyl.amount']) > 0)
const isDefault = computed(() => appSetting['player.mediaDeviceId'] === 'default')
const eqOpen = ref(false)
const advancedOpen = ref(false)
const switching = ref(false)
const status = ref('')
const systems = ['windows', 'realtek', 'nahimic']
const calibrationIds = ['off', 'speakers', 'headphones', 'external', 'bluetooth', 'tv']
const calibration = computed(() => appSetting['player.soundEffect.calibration.profile'] ?? 'off')

const useDefault = async() => {
  if (isDefault.value || switching.value) return
  switching.value = true
  try {
    await setMediaDeviceId('default')
    updateSetting({ 'player.mediaDeviceId': 'default' })
    status.value = ''
  } catch {
    status.value = copy.value.switchFailed
  } finally { switching.value = false }
}
const applyEffect = item => {
  if (!item || !isDefault.value || switching.value) return
  // One atomic settings patch (not a second DSP pipeline) replaces the previous preset effects.
  updateSetting(settingOfEffect(item))
}
const setCalibration = id => {
  if (!isDefault.value || switching.value || !calibrationIds.includes(id)) return
  const hints = CALIB_HINTS[id] ?? CALIB_HINTS.off
  updateSetting({
    'player.soundEffect.calibration.profile': id,
    'player.soundEffect.bass.amount': hints.bass,
    'player.soundEffect.crossfeed.amount': hints.crossfeed,
  })
}
const autoCalibrate = async() => {
  try {
    const id = await guessToneProfile()
    if (id === 'off') status.value = t('setting_audio_calib_auto_fail')
    else setCalibration(id)
  } catch (err) {
    status.value = t('setting_audio_calib_auto_fail_with', { message: err.message })
  }
}
const openSystem = async item => {
  try {
    await openAudioPanel(item)
    status.value = t('setting_audio_opened')
  } catch (err) {
    status.value = t('setting_audio_open_fail', { message: err.message })
  }
}
</script>

<style lang="less" module>
:global([data-setting='SettingAudio']) { column-span: all; }
.panel { display: grid; min-width: 0; gap: 10px; }
.top, .toolbar, .options { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0; }
.top { justify-content: space-between; color: var(--color-font-label); }
.top strong { color: var(--color-font); }
.toolbar h3 { margin: 0 !important; }
.editor { display: grid; gap: 9px; }
.editor[inert] { opacity: .55; }
.presets { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 154px), 1fr)); gap: 7px; }
.preset {
  display: grid; gap: 2px; text-align: start; min-width: 0; min-height: 42px; padding: 6px 9px;
  border: 1px solid var(--color-line-strong); border-radius: 6px; background: var(--color-raised);
  color: var(--color-font); cursor: pointer; overflow-wrap: anywhere;
}
.preset span { color: var(--color-font-label); font-size: var(--den-fs-label); }
.preset:hover { background: var(--color-hover); }
.selected { box-shadow: inset 0 0 0 1px var(--color-primary); }
.preset:focus-visible, .details summary:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.details { border-top: 1px solid var(--color-line); }
.details summary { padding: 8px 0; cursor: pointer; font-weight: 600; }
.body { display: grid; gap: 10px; padding: 4px 0 10px; min-width: 0; }
.body h3 { margin: 0 !important; }
.notice { padding: 8px 10px; border: 1px solid var(--color-line); background: var(--color-raised); border-radius: 6px; }
.notice p { margin: 0 0 7px; }
.hint { color: var(--color-font-label); margin: 0; font-size: var(--den-fs-label); }
</style>
