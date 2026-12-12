<!-- 音效面板的统一外壳：分隔虚线 + 标题行 + 内容 + 可选脚注。
     改造前五个面板各写一份外壳与标题行，样式近乎逐字相同——连拼写错误
     `.contnet` 都一起复制了三份，改一次间距要改五处。 -->
<template>
  <section :class="[$style.section, { [$style.divided]: divided }]" :data-effect-section="name">
    <div v-if="title !== null" :class="$style.header">
      <h3 :class="$style.title">
        {{ title }}
        <svg-icon v-if="tip" class="help-icon" name="information-slab-circle-outline" :aria-label="tip" />
      </h3>
      <div v-if="$slots.aside" :class="$style.aside">
        <slot name="aside" />
      </div>
    </div>
    <slot />
    <p v-if="$slots.hint" :class="$style.hint"><slot name="hint" /></p>
  </section>
</template>

<script setup>
defineOptions({ name: 'SoundEffectSection' })

defineProps({
  /** 面板标识，落到 data-effect-section 供探针定位 */
  name: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    default: null,
  },
  /** 标题后的问号提示，悬停与读屏共用 */
  tip: {
    type: String,
    default: null,
  },
  /** 顶部分隔虚线。浮层里的第一项上方就是弹窗边缘，不画 */
  divided: {
    type: Boolean,
    default: true,
  },
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.section {
  position: relative;
  display: flex;
  flex-flow: column nowrap;
  flex: none;
  /* 行距统一 12px。改造前四块各用一套（12 / 15 / 15 / 8），
     同一屏里由内容长短决定疏密，看起来像没对齐。 */
  gap: @space-3;
  min-height: 0;

  /* 改造前这段虚线在五个文件里各写一遍，位置写法还有差异（有的在 padding-top
     之后画、有的先画再顶 padding）——统一成「画在自己盒子顶边内侧」。 */
  &.divided {
    padding-top: @space-4;

    &:before {
      .mixin-after();
      position: absolute;
      top: 0;
      height: 1px;
      width: 100%;
      border-top: 1px dashed var(--color-primary-light-100-alpha-700);
    }
  }
}

.header {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-3;
}

/* 标题字号原来靠 index.vue 里一条 :global 规则给，而那条规则只挂到了
   「header 的 div 上」而不是 h3 上 —— 于是 AudioCharacter 那一块继承到的是
   正文字号，五个面板的标题其实不一样大。现在写在组件自己的 .title 里。 */
.title {
  flex: auto;
  margin: 0;
  font-size: var(--den-fs-head);
  line-height: 1.3;
}

.aside {
  display: flex;
  flex-flow: row nowrap;
  flex: none;
  align-items: center;
  gap: @space-25;
}

.hint {
  margin: @space-05 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}
</style>
