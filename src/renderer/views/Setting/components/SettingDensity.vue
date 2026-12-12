<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <dl :class="$style.density">
    <dt id="density-setting-label">{{ t('setting_density') }}</dt>
    <dd>
      <div
        role="group" :aria-label="t('setting_density')" aria-describedby="density-hint"
        data-density-control :class="$style.control"
        @keydown="handleKeydown"
      >
        <button
          v-for="option in options" :key="option.value" type="button"
          :class="[$style.segment, { [$style.active]: option.value === density }]"
          :aria-label="t(option.key)" :aria-pressed="String(option.value === density)"
          :data-density-option="option.value"
          @click="choose(option.value)"
        >{{ t(option.key) }}</button>
      </div>
      <p id="density-hint" :class="$style.hint">{{ t('setting_density_hint') }}</p>
    </dd>
  </dl>
</template>

<script>
import { computed, nextTick } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { DENSITY_OPTIONS } from '@renderer/components/density'

const options = [
  { value: 'compact', key: 'setting_density_compact' },
  { value: 'standard', key: 'setting_density_standard' },
  { value: 'comfortable', key: 'setting_density_comfortable' },
]

export default {
  name: 'SettingDensity',
  setup() {
    const t = useI18n()
    const density = computed(() => appSetting['common.density'] ?? 'standard')
    let lastArrowAt = 0

    const focusOption = (value) => {
      const control = document.querySelector('[data-density-control]')
      const target = control?.querySelector(`[data-density-option="${value}"]`)
      void nextTick(() => { target?.focus() })
    }
    const choose = (value) => {
      if (!DENSITY_OPTIONS.includes(value) || value === density.value) return
      // 唯一写入口：设置存储；dataset 由 density.ts 的 watcher 跟随 appSetting
      updateSetting({ 'common.density': value })
      focusOption(value)
    }
    const handleKeydown = (event) => {
      const current = DENSITY_OPTIONS.indexOf(document.activeElement?.dataset.densityOption)
      if (current < 0) return
      let next = -1
      switch (event.key) {
        case 'ArrowRight': next = (current + 1) % DENSITY_OPTIONS.length; break
        case 'ArrowLeft': next = (current + DENSITY_OPTIONS.length - 1) % DENSITY_OPTIONS.length; break
        case 'Home': next = 0; break
        case 'End': next = DENSITY_OPTIONS.length - 1; break
        default: return
      }
      event.preventDefault()
      // 120ms 节流：连击方向键不会连续触发整窗重排
      const now = Date.now()
      if (now - lastArrowAt < 120) return
      lastArrowAt = now
      const value = DENSITY_OPTIONS[next]
      choose(value)
      focusOption(value)
    }

    return { t, options, density, choose, handleKeydown }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.density {
  margin: 0;
}

.control {
  /* P21：与设置页其余分段控件对齐——按内容收宽（三段 64px 起），
     不再拉满整卡；拉满时每段 324px，像三块色板而不是三档选择 */
  display: inline-flex;
  flex-flow: row nowrap;
  align-items: stretch;
  max-width: 100%;
  height: var(--den-bar-ctrl-h);
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  overflow: visible;
}

.segment {
  position: relative;
  flex: 0 1 auto;
  min-width: 64px;
  height: 100%;
  padding: 0 @space-3;
  border: none;
  border-right: 1px solid var(--color-line);
  background-color: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  /* 可见高度跟档位走，命中区单独撑到 26/28/32；透明层不改变基线截图 */
  &::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: var(--den-hit-h);
    transform: translateY(-50%);
  }

  &:last-child {
    border-right: none;
  }
  &:hover:not(.active) {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: -2px;
  }
}

.active {
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
  font-weight: 500;
}

.hint {
  margin: @space-2 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}
</style>
