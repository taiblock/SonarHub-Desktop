<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div v-show="!isFullscreen" :class="$style.control">
    <button type="button" :class="[$style.btn, $style.min]" :aria-label="$t('min')" ignore-tip :title="$t('min')" @click="minWindow">
      <span :class="$style.dot" />
    </button>
    <button type="button" :class="[$style.btn, $style.max]" :aria-label="$t('max')" ignore-tip :title="$t('max')" @click="maxWindowToggle">
      <span :class="$style.dot" />
    </button>
    <button type="button" :class="[$style.btn, $style.close]" :aria-label="$t('close')" ignore-tip :title="$t('close')" @click="closeWindow">
      <span :class="$style.dot" />
    </button>
  </div>
</template>

<script setup>
import { minWindow, maxWindowToggle, closeWindow } from '@renderer/utils/ipc'
import { isFullscreen } from '@renderer/store'

// P11：窗口键从两颗 46px 方块（图标 + 悬停铺底）换成三颗圆点（黄=最小化 / 绿=最大化切换 / 红=关闭）。
// 参考工程 Veriscan 就是右上角三点：窗口控制是「系统级」控件，靠颜色和位置识别，不该跟着主题变。
// 彩色圆点在小尺寸下比描边图标更容易点中，也把顶栏右端从「两个大色块」变回一条干净的边。
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.control {
  display: flex;
  align-items: center;
  // P15：三颗圆点靠紧成一组（原来 6px 间距显得散）
  // P33：用户反馈右上角太小 —— 圆点 11 → 13、命中区 18 → 24、间距 2 → 3、右端距 10 → 12。
  // 13px 是 macOS 原生圆点的尺寸档，再大就会盖过顶栏右侧的搜索/图标视觉重心。
  // 用户反馈右上角三点之间「离得远」：命中区 24 → 20、间距 3 → 2，
  // 圆点保持 13（macOS 尺寸档），视觉间隙 14px → 9px。
  gap: 2px;
  padding: 0 @space-3 0 @space-2;
  // 窗口键顶满整个顶栏高度（32）：贴住窗口右上角，别在顶栏里浮着一条
  align-self: stretch;
  -webkit-app-region: no-drag;

  .btn {
    display: flex;
    align-items: center;
    justify-content: center;
    // 命中区 20×20（圆点 13 + 3.5 余量），配合 gap 2 让三点收成更紧的一组
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    background: none;
    outline: none;
    cursor: pointer;
    border-radius: 50%;
    transition: background-color @transition-fast;

    .dot {
      display: block;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      // 内描边而不是外描边：不改变 13px 的占位，浅色点（黄）压在浅灰顶栏上也能咬住边界
      box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .16);
      transition: filter @transition-fast, box-shadow @transition-fast;
    }

    // 悬停：圆点提亮一点 + 一圈同色淡环，不用铺背景色块（内描边要一起带上，否则会被覆盖掉）
    &:hover .dot {
      filter: brightness(1.12);
      box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .16), 0 0 0 3px var(--color-win-ring);
    }
    &:active .dot {
      filter: brightness(0.92);
    }
    &:focus-visible {
      box-shadow: var(--color-focus-ring);
    }
  }
  .min .dot {
    background-color: var(--color-win-min);
  }
  .max .dot {
    background-color: var(--color-win-max);
  }
  .close .dot {
    background-color: var(--color-win-close);
  }
}

</style>
