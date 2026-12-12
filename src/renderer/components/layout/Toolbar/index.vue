<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <div :class="[$style.toolbar, { [$style.fullscreen]: isFullscreen }, appSetting['common.controlBtnPosition'] == 'left' ? $style.controlBtnLeft : $style.controlBtnRight]">
    <!-- P19 三段式：左簇（品牌 84 + 音源 247 + 搜索 192，固定）／ 弹性空白 ／
         右簇（打开播放界面 26 + 12 + 窗口三点 74，固定）。
         以前中间那段 spacer 在 1116 下宽 586，等于顶栏正中间半条是空的；
         现在左簇整体加宽（品牌槽 60→84、音源段 34→40、搜索 128→192），空白从 586 收到 ~453 -->
    <div :class="$style.brandSlot">
      <control-btns v-if="appSetting['common.controlBtnPosition'] == 'left'" />
      <BrandMark v-else />
    </div>
    <!-- P16：音源分段提到搜索框前（一眼先看到能选哪个平台，再决定搜什么） -->
    <SourceSelect />
    <div :class="$style.searchUnit" data-sonar-home-control="search">
      <SearchInput />
    </div>
    <!-- M7：长列表滚下去后在这里补一行「/ 当前位置」 -->
    <ScrollTitle />
    <!-- 空格吃掉剩余宽度，右簇才不会跟着左簇一起被 space-between 甩到中间 -->
    <div :class="$style.spacer" />
    <control-btns v-if="appSetting['common.controlBtnPosition'] != 'left'" />
  </div>
</template>

<script setup>
import { isFullscreen } from '@renderer/store'
import { appSetting } from '@renderer/store/setting'
import BrandMark from './BrandMark.vue'
import ControlBtns from './ControlBtns.vue'
import SearchInput from './SearchInput.vue'
import ScrollTitle from './ScrollTitle.vue'
import SourceSelect from './SourceSelect.vue'

</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.toolbar {
  display: flex;
  height: var(--den-toolbar-h);
  align-items: center;
  justify-content: flex-start;
  // 顶栏横跨全宽，左端就是窗口左沿：品牌槽自带宽度，不再需要 padding-left
  padding-left: 0;
  -webkit-app-region: drag;
  z-index: 2;
  /* 顶栏与内容卡之间一条 1px 线（P10）。用 inset 阴影而不是 border ——
     加 border 会把 40 撑成 41，把下面整条内容区顶下去 1px */
  box-shadow: inset 0 -1px 0 var(--color-line);

  &.fullscreen {
    -webkit-app-region: no-drag;
    .brandSlot {
      display: none;
    }
  }

  // 窗口键放到左边时，左段变成真正的按钮组（两颗 46px），品牌标让位
  &.controlBtnLeft {
    .brandSlot {
      min-width: 0;
      padding-left: 0;
    }
  }
  &.controlBtnRight {
    justify-content: flex-start;
  }
}

.spacer {
  flex: auto;
  min-width: 8px;
  height: 100%;
}

// P19：搜索框 128 → clamp(192, 14vw, 256)，高 24 → 26。
// 128 宽连「周杰伦 晴天」都显示不全，一进搜索就得先横向滚；192 是「一眼看全一句短查询」的下限，
// 256 是上限（再宽就抢走音源分段的视平线）。14vw 让 828 最小窗口下自动收到 192 而不溢出。
.searchUnit {
  flex: none;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: clamp(192px, 14vw, 256px);
  height: var(--den-bar-ctrl-h);
  margin-left: @space-3;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  -webkit-app-region: no-drag;
  transition: border-color @transition-normal, box-shadow @transition-normal;

  &:focus-within {
    border-color: var(--color-primary-alpha-500);
    box-shadow: 0 0 0 2px var(--color-primary-alpha-700);
  }
}

.brandSlot {
  flex: none;
  box-sizing: border-box;
  // P19：60 → 84。标记 17→20、间距 6→8、词标 11.5→13 后需要约 72，84 留出 12 的余量；
  // 也不再居中，改成左对齐 —— 品牌标贴在窗口左沿，和左栏图标列对齐成一条竖线。
  // P25：84 → 112。词标由两字「音枢」换成 9 字符「Sonar Hub」，13px 下实测 70（10 padding + 20 标记 + 8 gap + 70 字 = 108），112 留 4 的呼吸位
  // P30：词标改回中英并列「音枢 Sonar Hub」，探针实测词标 102（比纯英文 70 宽 32），
  //      槽宽 140 = 10 padding + 20 标记 + 8 gap + 102 字，刚好贴合不留余量
  min-width: 140px;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding-left: @space-25;
}

</style>
