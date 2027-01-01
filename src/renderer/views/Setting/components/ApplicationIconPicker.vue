<template>
  <details :class="$style.picker" data-app-icon-picker>
    <summary :class="$style.summary">
      <img :src="applicationIconUrl(selected)" alt="" width="34" height="34">
      <span :class="$style.summaryText">
        <strong>{{ $t('setting__app_icon_pick') }}</strong>
        <span :class="$style.current" data-app-icon-current>{{ selectedShape.id }} · {{ name(selectedShape) }} · {{ colorName(selectedColor) }}</span>
      </span>
    </summary>
    <div :class="$style.body">
      <fieldset :class="$style.fieldset">
        <legend>{{ $t('setting__app_icon_shape') }}</legend>
        <div :class="$style.choices" data-app-icon-shapes>
          <label v-for="item in APPLICATION_ICONS" :key="item.id"
            :class="[$style.option, { [$style.selected]: selectedShape.id === item.id }]" :title="name(item)">
            <input type="radio" name="sonar-application-icon-shape" :value="item.id"
              :checked="selectedShape.id === item.id" :data-app-icon-shape="item.id"
              @change="choose(composeApplicationIconId(item.id, selectedColor.id))">
            <img :src="applicationIconUrl(composeApplicationIconId(item.id, selectedColor.id))" alt="" width="25" height="25">
            <span :class="$style.label">{{ item.id }} {{ name(item) }}</span>
          </label>
        </div>
      </fieldset>
      <fieldset :class="$style.fieldset">
        <legend>{{ $t('setting__app_icon_palette') }}</legend>
        <div :class="$style.choices" data-app-icon-colors>
          <label v-for="color in APPLICATION_ICON_COLORS" :key="color.id"
            :class="[$style.option, { [$style.selected]: selectedColor.id === color.id }]" :title="colorName(color)">
            <input type="radio" name="sonar-application-icon-color" :value="color.id"
              :checked="selectedColor.id === color.id" :data-app-icon-color="color.id"
              @change="choose(composeApplicationIconId(selectedShape.id, color.id))">
            <img :src="applicationIconUrl(composeApplicationIconId(selectedShape.id, color.id))" alt="" width="25" height="25">
            <span :class="$style.label">{{ colorName(color) }}</span>
          </label>
        </div>
      </fieldset>
      <button type="button" :class="$style.reset" data-app-icon-reset :disabled="selected === DEFAULT_APPLICATION_ICON"
        @click="choose(DEFAULT_APPLICATION_ICON)">{{ $t('setting__app_icon_reset') }}</button>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed } from '@common/utils/vueTools'
import {
  APPLICATION_ICONS, APPLICATION_ICON_COLORS, DEFAULT_APPLICATION_ICON,
  applicationIconUrl, composeApplicationIconId, getApplicationIcon, getApplicationIconColor, normalizeApplicationIcon,
} from '@common/appIcon'
import type { ApplicationIconId } from '@common/appIcon'
import { appSetting, updateSetting } from '@renderer/store/setting'
const selected = computed(() => normalizeApplicationIcon(appSetting['common.applicationIcon']))
const selectedShape = computed(() => getApplicationIcon(selected.value))
const selectedColor = computed(() => getApplicationIconColor(selected.value))
const name = (item: { label: string, en: string }) => (appSetting['common.langId'] ?? 'zh-cn').startsWith('zh') ? item.label : item.en
const colorName = (item: ReturnType<typeof getApplicationIconColor>) => item.id === 'original' ? name(item) : item.id + ' · ' + name(item)
const choose = (next: ApplicationIconId) => {
  if (next !== selected.value) updateSetting({ 'common.applicationIcon': next })
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.picker { border: 1px solid var(--color-line); border-radius: @radius-control; background: var(--color-raised); }
.summary {
  display: flex; gap: 10px; align-items: center; min-height: 48px; padding: 5px 10px; cursor: pointer;
  font-size: var(--den-fs-body); color: var(--color-font);
  &::after {
    content: ''; width: 7px; height: 7px; border: solid var(--color-font-label);
    border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); margin-left: auto; margin-right: 5px;
  }
  .picker[open] &::after { transform: rotate(225deg); }
  img { flex: none; }
}
.summaryText { min-width: 0; display: grid; gap: 3px; line-height: 1.25; }
.current { font-size: var(--den-fs-label); color: var(--color-font-label); }
.body { border-top: 1px solid var(--color-line); padding: 10px; }
.fieldset {
  min-width: 0; margin: 0; border: 0; padding: 0;
  & + & { margin-top: 10px; }
  legend { padding: 0 0 5px; color: var(--color-font-label); font-size: var(--den-fs-label); font-weight: 600; }
}
.choices {
  display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 125px),1fr)); gap: 5px;
}
.option {
  display: flex; align-items: center; min-height: 42px; min-width: 0; gap: 6px; padding: 3px 6px;
  border: 1px solid var(--color-line); border-radius: @radius-control; cursor: pointer; color: var(--color-font);
  &:hover { background: var(--color-hover); }
  &:has(input:focus-visible) { outline: 2px solid var(--color-action-focus); outline-offset: -2px; }
  input { appearance: auto; accent-color: var(--color-action); flex: none; width: 13px; height: 13px; margin: 0; }
  img { flex: none; }
}
.selected { background: var(--color-selected); border-color: var(--color-action); }
.label { font-size: var(--den-fs-label); min-width: 0; line-height: 1.2; overflow-wrap: anywhere; }
.reset {
  margin-top: 10px; min-height: 32px; border: 1px solid var(--color-line-strong); border-radius: @radius-control;
  background: transparent; padding: 0 8px; color: var(--color-font); cursor: pointer;
  &:disabled { color: var(--color-button-font-disabled); cursor: default; }
}
.reset:focus-visible, .summary:focus-visible { outline: 2px solid var(--color-action-focus); outline-offset: -2px; }
</style>
