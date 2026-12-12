<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue ? 'true' : 'false'"
    :aria-label="ariaLabel"
    :class="[$style.track, { [$style.on]: modelValue }]"
    @click="$emit('update:modelValue', !modelValue)"
  >
    <span :class="$style.knob" />
  </button>
</template>

<script setup>
// 歌词面板里的开关。轨道 32×18 是视觉尺寸，命中靠 ::before 外扩到 28 高 ——
// 18 高的轨道在手里太小，但把它画成 28 会把 2×2 网格撑成一行一个。
//
// 注意：模板里根节点只能有一个（就是这颗 button），不要在 <template> 顶层再写注释 ——
// 注释也会算一个根节点，组件就变成 fragment，父级传下来的 data-p19 之类属性会整包丢掉。
defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  ariaLabel: {
    type: String,
    required: true,
  },
})
defineEmits(['update:modelValue'])
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.track {
  position: relative;
  flex: none;
  width: 32px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: @radius-pill;
  background-color: var(--color-line);
  cursor: pointer;
  transition: background-color @transition-fast;

  // 命中外扩：18 → 28（上下各 5），宽度已经 32，不需要横向扩
  &::before {
    content: '';
    position: absolute;
    inset: -5px 0;
  }

  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 3px;
  }
}

.knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background-color: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .25); // 特例：开关旋钮「实体感」阴影，非层级语义，不收敛
  transition: transform @transition-fast;
}

.on {
  background-color: var(--color-primary);

  .knob {
    // 32 - 2×2 - 14 = 14 的行程
    transform: translateX(14px);
  }
}
</style>
