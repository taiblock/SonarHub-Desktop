<!-- Modified by lx-optimize on 2026-11-23 -->
<!-- P21：设置页里「2~7 选一」的项统一成分段控件，与 P5 密度卡同一套 token 与交互。
     原来这些项是一排 base-checkbox（原生 radio 圆点），和外框更重的分段控件混在一起，
     同一张卡片里出现两种「单选」语言。这里只负责展示与键盘，写值仍由父组件调 updateSetting。 -->
<template>
  <div
    role="group" :aria-label="ariaLabel"
    :class="[$style.control, { [$style.locked]: disabled }]"
    :data-segmented="name"
    @keydown="handleKeydown"
  >
    <button
      v-for="option in options" :key="option.value" type="button"
      :class="[$style.segment, { [$style.active]: option.value === modelValue }]"
      :aria-label="option.label" :aria-pressed="String(option.value === modelValue)"
      :disabled="disabled" :data-segment-option="option.value"
      @click="choose(option.value)"
    >{{ option.label }}</button>
  </div>
</template>

<script>
import { nextTick } from '@common/utils/vueTools'

export default {
  name: 'SettingSegmented',
  props: {
    // 唯一标识：落到 data-segmented，判据与调试按它取，不依赖哈希类名
    name: {
      type: String,
      required: true,
    },
    ariaLabel: {
      type: String,
      default: '',
    },
    options: {
      type: Array,
      required: true,
    },
    modelValue: {
      type: [String, Number],
      default: '',
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    let lastArrowAt = 0

    const focusOption = (value) => {
      const target = document.querySelector(`[data-segmented="${props.name}"] [data-segment-option="${value}"]`)
      void nextTick(() => { target?.focus() })
    }
    const choose = (value) => {
      if (props.disabled || value === props.modelValue) return
      emit('update:modelValue', value)
      // 焦点跟到新档位：键盘连续操作时不会因为重排掉回 body
      focusOption(value)
    }
    const handleKeydown = (event) => {
      if (props.disabled) return
      const values = props.options.map(option => option.value)
      // dataset 一定是字符串，而窗口尺寸/字号的值是数字，按 String 比才不会整条判失败
      const focused = document.activeElement?.dataset?.segmentOption
      const current = values.findIndex(value => String(value) === focused)
      if (current < 0) return
      let next = -1
      switch (event.key) {
        case 'ArrowRight': next = (current + 1) % values.length; break
        case 'ArrowLeft': next = (current + values.length - 1) % values.length; break
        case 'Home': next = 0; break
        case 'End': next = values.length - 1; break
        default: return
      }
      event.preventDefault()
      // 窗口尺寸档会真的改窗口大小，连击方向键时按 150ms 节流，避免一连串 resize
      const now = Date.now()
      if (now - lastArrowAt < 150) return
      lastArrowAt = now
      choose(values[next])
    }

    return { choose, handleKeydown }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.control {
  /* 不像原来那样拉满整卡（974px 七个段，每个 139px，看着像表格而不是控件）：
     按内容宽度收住，段最小 64px，凑齐「一排能点的小块」的样子 */
  display: inline-flex;
  flex-flow: row nowrap;
  align-items: stretch;
  max-width: 100%;
  height: var(--den-bar-ctrl-h);
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  overflow: hidden;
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

/* 全屏时这几项真的不可改：整条压暗且不响应悬停，而不是只剩几个灰字 */
.locked {
  opacity: .5;

  .segment {
    cursor: default;

    &:hover {
      background-color: transparent;
      color: var(--color-font-label);
    }
  }
  .active {
    background-color: var(--color-selected);
    color: var(--color-primary-dark-200);
  }
}
</style>
