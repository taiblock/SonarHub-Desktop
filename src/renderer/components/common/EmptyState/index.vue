<!-- M6 · 统一空态。
     改造前至少四种写法：Download/MusicList 是全高居中 + 24px 大字，
     History/LocalMusic 是区块内两行小字，Setting 各处还有自己的一段。
     同一个「这里没有东西」在四个页面长得不一样，切页时像换了套软件。

     这个组件只负责「没有数据时长什么样」，不决定何时显示 ——
     判断仍是各页自己的事，这样替换时不会动到业务逻辑。 -->
<template>
  <div
    :class="[$style.empty, $style[variant]]"
    data-empty-state
    :data-empty-state-variant="variant"
  >
    <svg
      v-if="icon"
      :class="$style.icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <template v-if="icon === 'music'">
        <path d="M9 17.5V6.6l10-2v10.9" />
        <ellipse cx="6.6" cy="17.6" rx="2.4" ry="1.8" />
        <ellipse cx="16.6" cy="15.6" rx="2.4" ry="1.8" />
      </template>
      <template v-else-if="icon === 'list'">
        <path d="M9 6.5h11M9 12h11M9 17.5h11" />
        <path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" stroke-width="2.4" />
      </template>
      <template v-else-if="icon === 'folder'">
        <path d="M3.6 6.8A1.8 1.8 0 0 1 5.4 5h3.9l2 2.2h7.3a1.8 1.8 0 0 1 1.8 1.8v8.2a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8Z" />
        <path d="M8 12.8h8" />
      </template>
      <template v-else-if="icon === 'history'">
        <path d="M3.6 12a8.4 8.4 0 1 0 2.6-6.1" />
        <path d="M3.3 4.2v4.2h4.2" />
        <path d="M12 8.2V12l2.8 1.7" />
      </template>
      <template v-else-if="icon === 'search'">
        <circle cx="10.8" cy="10.8" r="6.2" />
        <path d="M15.4 15.4 20 20" />
      </template>
    </svg>

    <p :class="$style.title" data-empty-state-title>{{ title || $t('no_item') }}</p>
    <p v-if="hint" :class="$style.hint" data-empty-state-hint>{{ hint }}</p>
    <div v-if="$slots.default" :class="$style.action">
      <slot />
    </div>
  </div>
</template>

<script setup>
// 本项目 .vue 的 <script setup> 走 JS（不是 lang="ts"），
// 所以 props 只能用运行时声明 —— defineProps<T> 会让 vue-loader 直接编译失败。
defineProps({
  title: { type: String, default: '' },
  hint: { type: String, default: '' },
  /** page = 整页居中；section = 区块内留白。不传图标就只有文字 */
  variant: { type: String, default: 'section' },
  icon: { type: String, default: '' },
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.empty {
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.section {
  padding: @space-8 @space-4;
}

.page {
  width: 100%;
  height: 100%;
  min-height: 180px;
}

.icon {
  flex: none;
  width: 40px;
  height: 40px;
  margin-bottom: @space-3;
  color: var(--color-font-label);
  opacity: .7;
}

.title {
  margin: 0;
  color: var(--color-font);
  font-size: var(--den-fs-body);
  line-height: 1.5;
}

.hint {
  margin: @space-1 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}

.action {
  margin-top: @space-4;
}
</style>
