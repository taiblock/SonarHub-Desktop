<template>
  <button
    type="button" :class="$style.button" :aria-label="$t('player__sound_effect')"
    data-win-audio-shortcut @click="open"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true"><use xlink:href="#icon-tune-variant" /></svg>
  </button>
</template>

<script setup>
import { useRouter } from '@common/utils/vueRouter'
import { setShowPlayerDetail } from '@renderer/store/player/action'
const router = useRouter()
const open = async() => {
  await router.push({ path: '/setting', query: { name: 'SettingAudio' } })
  if (router.currentRoute.value.query.name === 'SettingAudio') setShowPlayerDetail(false)
}
</script>

<style lang="less" module>
.button {
  display: grid; place-items: center; width: 24px; height: 24px; color: var(--color-font);
  padding: 0; border: 0; background: transparent; cursor: pointer;
}
.button svg { width: 85%; height: 85%; }
.button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
</style>
