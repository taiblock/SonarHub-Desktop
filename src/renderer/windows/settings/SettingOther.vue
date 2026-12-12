<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div :class="$style.maintenance">
    <div :class="$style.versionRow">
      <span data-win-version>{{ $t('setting__update_current_label') }}{{ version }}</span>
      <button
        type="button" data-win-releases :class="$style.release"
        :title="releaseUrl" :disabled="opening"
        @click="openReleasePage"
      >
        {{ $t('sonar_release_action') }}
        <svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M6 4H3.5Q2.5 4 2.5 5V12.5Q2.5 13.5 3.5 13.5H11Q12 13.5 12 12.5V10M8 8L13.5 2.5M9 2.5H13.5V7" />
        </svg>
      </button>
    </div>
    <div :class="$style.destination">
      <span>{{ $t('sonar_release_address') }}</span>
      <span data-win-release-address :class="$style.address">{{ releaseUrl }}</span>
    </div>
    <p v-if="failed" role="alert" :class="$style.failure">{{ $t('sonar_release_error') }}</p>
    <details data-win-maintenance @toggle="open = $event.target.open">
      <summary>{{ copy.maintenance }}</summary>
      <div v-if="open" :class="$style.original"><OtherSettings /></div>
    </details>
  </div>
</template>

<script setup>
import { ref } from '@common/utils/vueTools'
import { openUrl } from '@common/utils/electron'
import OtherSettings from '@renderer/views/Setting/components/SettingOther.vue'
import pkg from '../../../../package.json'
import { useSettingsLabels } from './labels'
const copy = useSettingsLabels()
const version = pkg.version
const open = ref(false)
const opening = ref(false)
const failed = ref(false)
const releaseUrl = 'https://github.com/taiblock/SonarHub-Desktop/releases'
async function openReleasePage() {
  if (opening.value) return
  opening.value = true
  failed.value = false
  try {
    await openUrl(releaseUrl)
  } catch {
    failed.value = true
  } finally {
    opening.value = false
  }
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.maintenance { display: grid; min-width: 0; gap: 8px; }
.maintenance summary { padding-bottom: 6px; cursor: pointer; color: var(--color-font); }
.maintenance summary:focus-visible, .release:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.versionRow, .destination { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; min-width: 0; }
.versionRow { justify-content: space-between; }
.release {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  color: var(--color-primary-dark-200);
  background-color: var(--color-raised);
  font-size: var(--den-fs-label);
  cursor: pointer;
  &:hover { background-color: var(--color-hover); }
}
.destination, .failure { color: var(--color-font-label); font-size: var(--den-fs-label); line-height: 1.5; }
.address { word-break: break-all; user-select: text; cursor: text; }
.failure { margin: 0; color: var(--color-danger-fg); }
.original :global([data-setting-version]) { display: none; }
</style>
