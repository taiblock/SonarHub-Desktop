<!-- 音效面板里的一行：标签 + 滑块 + 数值。
     改造前这一行在五个面板里有三个名字（.eqItem / .sliderItem / .item），
     标签宽度与数值对齐方式各不相同（44 / 48 / 40px，right / center），
     但它们说的是同一件事，差异只在内容长短。 -->
<template>
  <div :class="$style.row" :data-effect-row="name" :style="cssVars">
    <span :class="$style.label" :title="hint ?? undefined">{{ label }}</span>
    <base-slider-bar
      v-bind="$attrs"
      :class="$style.slider"
      :value="modelValue"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      @change="$emit('change', $event)"
    />
    <span v-if="display !== null" :class="[$style.value, { [$style.active]: active }]" :data-effect-value="name" v-bind="valueAttrs">{{ display }}</span>
  </div>
</template>

<script setup>
import { computed } from '@common/utils/vueTools'

defineOptions({
  name: 'SoundEffectRow',
  // 探针按 `[data-audio-*-slider] > div > div` 读滑块填充比例，所以 attrs
  // 必须精确落在滑块上，不能让 Vue 同时糊到根元素上（那样会选出两个节点）。
  inheritAttrs: false,
})

const props = defineProps({
  /** 行标识，落到 data-effect-row / data-effect-value */
  name: {
    type: String,
    required: true,
  },
  label: {
    type: String,
    required: true,
  },
  /** 标签的悬停说明 */
  hint: {
    type: String,
    default: null,
  },
  modelValue: {
    type: Number,
    required: true,
  },
  min: {
    type: Number,
    required: true,
  },
  max: {
    type: Number,
    required: true,
  },
  step: {
    type: Number,
    default: 1,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  /** 右侧显示值；null 表示这一行不显示数值（比如变调那行把倍率写进了标签） */
  display: {
    type: [String, Number],
    default: null,
  },
  /** 显示值是否高亮 —— 偏离默认值时给它上主色 */
  active: {
    type: Boolean,
    default: false,
  },
  /** 标签固定宽度；不传则按内容自适应（环绕那几行标签长短不一） */
  labelWidth: {
    type: String,
    default: null,
  },
  /** 数值固定宽度，多行之间才能右对齐 */
  valueWidth: {
    type: String,
    default: '40px',
  },
  /** 额外挂到数值上的属性，保留既有的 data-audio-*-value 探针契约 */
  valueAttrs: {
    type: Object,
    default: () => ({}),
  },
})

defineEmits(['change'])

const cssVars = computed(() => ({
  '--row-label-w': props.labelWidth ?? 'auto',
  '--row-value-w': props.valueWidth,
}))
</script>

<style lang="less" module>
@import '@renderer/assets/styles/variables.less';
.row {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  width: 100%;
}

.label {
  flex: none;
  width: var(--row-label-w, auto);
  font-size: var(--den-fs-body);
  line-height: 1.4;
}

.slider {
  flex: auto;
  min-width: 0;
}

/* 数值一律右对齐 + 等宽数字：五行的读数纵向成一列，
   比原来「有的居中有的右对齐」更容易扫读。 */
.value {
  flex: none;
  width: var(--row-value-w, 40px);
  color: var(--color-font);
  font-size: var(--den-fs-body);
  font-variant-numeric: tabular-nums;
  text-align: right;

  &.active {
    color: var(--color-primary-font);
  }
}
</style>
