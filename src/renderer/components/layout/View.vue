<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <div :class="$style.view">
    <router-view v-slot="{ Component }">
      <!-- <transition enter-active-class="animated-fast fadeIn" leave-active-class="animated-fast fadeOut"> -->
      <component :is="Component" class="view-container" />
      <!-- </transition> -->
    </router-view>
    <!-- P13：搜索浮层盖在内容区上，页面本身不换，关掉就回到原处 -->
    <search-panel />
  </div>
</template>

<script setup>
import SearchPanel from './SearchPanel.vue'
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.view {
  position: relative;
  z-index: 1;
  > :global(.view-container) {
    position: absolute !important;
    left: 0;
    top: 0;
    height: 100%;
    width: 100%;
  }
  // background: #fff;
  // overflow: hidden;
}

</style>
