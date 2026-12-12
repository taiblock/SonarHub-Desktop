<!-- M7 · 顶栏「当前位置」。页面滚下去后页面自己的大标题看不见了，
     这里在顶栏补一行小字，避免长列表滚到一半忘了自己在哪。 -->
<template>
  <transition name="scroll-title">
    <div v-if="state.visible" :class="$style.title" data-scroll-title :title="state.title">
      <span :class="$style.slash">/</span>
      <span :class="$style.text">{{ state.title }}</span>
    </div>
  </transition>
</template>

<script setup>
import { scrollTitleState as state } from '@renderer/store/scrollTitle'
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.title {
  display: flex;
  flex: none;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  max-width: 220px;
  height: 100%;
  margin-left: @space-2;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  white-space: nowrap;
  -webkit-app-region: no-drag;
}

.slash {
  color: var(--color-line);
  font-size: var(--den-fs-head);
}

.text {
  overflow: hidden;
  text-overflow: ellipsis;
}

.scroll-title-enter-active,
.scroll-title-leave-active {
  transition: opacity @duration-1 ease, transform @duration-1 ease;
}
.scroll-title-enter-from,
.scroll-title-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
