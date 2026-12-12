<template>
  <details data-win-local-names :class="$style.advanced" @toggle="open = $event.target.open">
    <summary>{{ copy.account }}</summary>
    <LocalNames v-if="open" />
  </details>
</template>

<script setup>
import { ref } from '@common/utils/vueTools'
import LocalNames from '@renderer/views/Setting/components/SettingAccount.vue'
import { useSettingsLabels } from './labels'
const copy = useSettingsLabels()
const open = ref(false)
</script>

<style lang="less" module>
.advanced summary { padding-bottom: 6px; cursor: pointer; color: var(--color-font); }
.advanced summary:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
</style>
