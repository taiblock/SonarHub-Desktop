<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div id="container" class="view-container">
    <!-- 顶栏横跨全宽、左栏夹在顶栏与播放条之间（对齐 t96 稿：top / rail / player 同为「窗口框」） -->
    <layout-toolbar id="toolbar" />
    <div id="stage">
      <layout-aside id="left" />
      <div id="right">
        <layout-view id="view" />
      </div>
    </div>
    <layout-play-bar id="player" />
    <layout-icons />
    <layout-sync-mode-modal />
    <layout-sync-auth-code-modal />
    <!-- M4：快捷键浮层提示。内部 teleport 到 body，不参与这里的布局 -->
    <common-hotkey-toast />
    <layout-play-detail />
  </div>
</template>

<script setup>
import { onMounted } from '@common/utils/vueTools'
// import BubbleCursor from '@common/utils/effects/cursor-effects/bubbleCursor'
// import '@common/utils/effects/snow.min'
import useApp from '@renderer/core/useApp'
import { installDensityTokens, useDensity } from '@renderer/components/density'

installDensityTokens()
useDensity()
useApp()

onMounted(() => {
  document.getElementById('root').style.display = 'block'

  // const styles = getComputedStyle(document.documentElement)
  // window.lxData.bubbleCursor = new BubbleCursor({
  //   fillStyle: styles.getPropertyValue('--color-primary-alpha-900'),
  //   strokeStyle: styles.getPropertyValue('--color-primary-alpha-700'),
  // })
})

// onBeforeUnmount(() => {
//   window.lxData.bubbleCursor?.destroy()
// })

</script>


<style lang="less">
@import './assets/styles/index.less';
@import './assets/styles/layout.less';

html {
  height: 100vh;
}
html, body {
  // overflow: hidden;
  box-sizing: border-box;
}

body {
  user-select: none;
  height: 100%;
}
#root {
  height: 100%;
  position: relative;
  overflow: hidden;
  color: var(--color-font);
  background: var(--background-image) var(--background-image-position) no-repeat;
  background-size: var(--background-image-size);
  transition: background-color @transition-normal;
  background-color: var(--color-content-background);
  box-sizing: border-box;
}

.disableAnimation * {
  transition: none !important;
  animation: none !important;
}

/* P5：减弱动态偏好下把所有过渡/动画归零（含选中态与既有 scale 反馈） */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0s !important;
    animation-duration: 0s !important;
  }
}

.transparent {
  background: transparent;
  padding: @shadow-app;
  // #waiting-mask {
  //   border-radius: @radius-border;
  //   left: @shadow-app;
  //   right: @shadow-app;
  //   top: @shadow-app;
  //   bottom: @shadow-app;
  // }
  #body {
    border-radius: @radius-window;
  }
  #root {
    // P10：外框圆角 4 → 14（Veriscan 容器档）。阴影从「一圈均匀晕」改成「往下落」，
    // 均匀晕在浅色桌面上会把窗口边缘糊成一条灰带
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.42); // 特例：窗口投影（窗口 chrome，不属于组件层级），不收敛
    border-radius: @radius-window;
  }
  // #container {
    // border-radius: @radius-border;
    // background-color: transparent;
  // }
}
.disableTransparent {
  background-color: var(--color-content-background);

  &.linux #body {
    border: 1px solid var(--color-primary-light-500);
  }
  &.windows:not(.windows-11, .fullscreen) #body {
    border-top: 1px solid var(--color-line);
  }

  #right {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }

  // #view { // 偏移5px距离解决非透明模式下右侧滚动条无法拖动的问题
  //   margin-right: 5Px;
  // }
}
.fullscreen {
  background-color: var(--color-content-background);

  #right {
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }
}

#container {
  position: relative;
  display: flex;
  flex-flow: column nowrap;
  height: 100%;
  background-color: var(--color-panel);
}

/* 顶栏与播放条横跨全宽，左栏只占中段：三段同用 --color-panel（窗口框），
   内容区是中间那张卡。原来左栏通到顶/底，顶栏和播放条都要让出 56px，窗口一窄就挤。 */
#stage {
  display: flex;
  flex: auto;
  min-height: 0;
}

#toolbar {
  /* 同播放条：框色可能透明（月里嫦娥等带底图的主题），垫一层主背景，避免顶栏透出 #root 的主题底图 */
  background-image:
    linear-gradient(var(--color-panel), var(--color-panel)),
    linear-gradient(var(--color-canvas), var(--color-canvas));
}

/* 窗口框与内容卡之间只留一条 1px 线（P10）：Veriscan 靠描边分层，
   不靠内外不同明度的两块灰——那样在浅色主题里永远像两张没对齐的纸 */
#left {
  flex: none;
  width: var(--den-sidebar-w);
}
#right {
  flex: auto;
  display: flex;
  flex-flow: column nowrap;
  transition: background-color @transition-normal;
  background-color: var(--color-canvas);

  border-top-left-radius: @radius-card;
  border-bottom-left-radius: @radius-card;
  border-left: 1px solid var(--color-line);
  overflow: hidden;
  // 卡片只有一层极轻投影；层级主要由描边和圆角表达
  box-shadow: @elevation-1;
}
#toolbar, #player {
  flex: none;
}
#view {
  position: relative;
  flex: auto;
  // display: flex;
  min-height: 0;
}

.view-container {
  transition: opacity @transition-normal;
}
#root.show-modal > .view-container {
  opacity: .9;
}
#view.show-modal > .view-container {
  opacity: .2;
}

</style>

