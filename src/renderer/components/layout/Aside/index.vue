<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div :class="[$style.aside, { [$style.fullscreen]: isFullscreen }]">
    <NavBar />
  </div>
</template>

<script setup>
import { isFullscreen } from '@renderer/store'

import NavBar from './NavBar.vue'

// 侧栏只保留图标栏（用户要求）：不再有 hover 抽屉，也不需要 JS 状态或 CSS 变量下发。
// P7 起品牌标与窗口键都搬到顶栏左段——顶栏横跨全宽，侧栏夹在顶栏与播放条之间，
// 侧栏顶部不再有 50px 的 logo 块，图标列表从顶栏下沿直接开始。
// icon 的中文名仍通过 aria-label 提供给读屏，鼠标悬停有原生 title 提示。
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.aside {
  box-sizing: border-box;
  display: flex;
  flex-flow: column nowrap;
  width: var(--den-sidebar-w);
  height: 100%;
  overflow: hidden;
  -webkit-app-region: drag;
  -webkit-user-select: none;
  background-color: var(--color-panel);
}

.aside.fullscreen {
  -webkit-app-region: no-drag;
}

</style>
