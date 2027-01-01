<!-- Modified by Sonar Hub contributors, 2026-12-13. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-23 -->
<template>
  <!-- The mobile tile is generated from the same shape as the Windows icon and tray. -->
  <img v-if="isWin && !iconStyle" :class="$style.mark" :src="src" :width="size" :height="size" alt="" draggable="false" data-sonar-app-mark>
  <svg
    v-else
    :class="$style.mark"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
    :data-icon-style="style"
  >
    <!-- 双音符：两个符头（-18° 椭圆）+ 两根符杆 + 斜梁。
         符头用 fill 不用 stroke：描边符头在 16px 内径不到 1px，缩下去就是两个灰点 -->
    <g v-if="style === 'sonar'" stroke="none">
      <rect width="24" height="24" :rx="sonarBrand.radius" :fill="sonarBrand.tile" />
      <path :d="sonarBrand.path" :fill="sonarBrand.ink" :transform="sonarBrand.matrix" />
    </g>
    <template v-else-if="style === 'note'">
      <ellipse cx="7.6" cy="17.2" rx="3.3" ry="2.85" fill="currentColor" stroke="none" transform="rotate(-18 7.6 17.2)" />
      <ellipse cx="16.5" cy="15.4" rx="3.3" ry="2.85" fill="currentColor" stroke="none" transform="rotate(-18 16.5 15.4)" />
      <path d="M10.7 17.2V5.8" />
      <path d="M19.6 15.4V4" />
      <path d="M10.7 5.8 19.6 4" />
    </template>
    <!-- 同一几何的纯线稿版：20px 以上更轻，16px 会偏灰 -->
    <template v-else-if="style === 'outline'">
      <ellipse cx="7.6" cy="17.2" rx="3.3" ry="2.85" transform="rotate(-18 7.6 17.2)" />
      <ellipse cx="16.5" cy="15.4" rx="3.3" ry="2.85" transform="rotate(-18 16.5 15.4)" />
      <path d="M10.7 17.2V5.8" />
      <path d="M19.6 15.4V4" />
      <path d="M10.7 5.8 19.6 4" />
    </template>
    <!-- 声波：三根圆头竖线，中间最高 -->
    <template v-else-if="style === 'wave'">
      <path d="M6.6 9.6v4.8" />
      <path d="M12 5.4v13.2" />
      <path d="M17.4 9.6v4.8" />
    </template>
    <!-- 唱片：外圈 + 中心孔 -->
    <template v-else-if="style === 'disc'">
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
    </template>
    <!-- 单音符 + 旗 -->
    <template v-else-if="style === 'single'">
      <ellipse cx="9.5" cy="17" rx="3.6" ry="3.1" fill="currentColor" stroke="none" transform="rotate(-18 9.5 17)" />
      <path d="M12.9 17V4.9" />
      <path d="M12.9 4.9c2.9-.9 5.6.7 6.2 3.6" />
    </template>
    <!-- 撑满双音符：整体放大 1.06，符头加大、杆梁外扩 -->
    <template v-else-if="style === 'bold'">
      <g transform="translate(12 12) scale(1.06) translate(-12 -12)">
        <ellipse cx="7.4" cy="17.4" rx="3.5" ry="3.05" fill="currentColor" stroke="none" transform="rotate(-18 7.4 17.4)" />
        <ellipse cx="16.3" cy="15.7" rx="3.5" ry="3.05" fill="currentColor" stroke="none" transform="rotate(-18 16.3 15.7)" />
        <path d="M10.6 17.4V5.6" />
        <path d="M19.5 15.7V4.1" />
        <path d="M10.6 5.6 19.5 4.1" />
      </g>
    </template>
    <!-- 白圆蓝符：顶栏是单色 currentColor，退化成 note 几何；
         它与 note 的差异（白底 + 蓝符）只体现在彩色托盘盘面上，见托盘位图 trayTemplate_* -->
    <template v-else>
      <ellipse cx="7.6" cy="17.2" rx="3.3" ry="2.85" fill="currentColor" stroke="none" transform="rotate(-18 7.6 17.2)" />
      <ellipse cx="16.5" cy="15.4" rx="3.3" ry="2.85" fill="currentColor" stroke="none" transform="rotate(-18 16.5 15.4)" />
      <path d="M10.7 17.2V5.8" />
      <path d="M19.6 15.4V4" />
      <path d="M10.7 5.8 19.6 4" />
    </template>
  </svg>
</template>

<script setup>
import { sonarBrand } from './sonarBrand'
import { isWin } from '@common/utils'
import { applicationIconUrl } from '@common/appIcon'
import { computed } from '@common/utils/vueTools'
import { appSetting } from '@renderer/store/setting'

const props = defineProps({
  size: {
    type: Number,
    default: 20,
  },
  // 设置页要同时并排预览所有风格，此时不允许读当前值（否则全部都长一样）
  iconStyle: {
    type: String,
    default: null,
  },
})

const style = computed(() => props.iconStyle ?? appSetting['common.iconStyle'] ?? 'sonar')
const src = computed(() => applicationIconUrl(appSetting['common.applicationIcon']))
</script>

<style lang="less" module>
.mark {
  flex: none;
  display: block;
  object-fit: contain;
  flex-shrink: 0;
}
</style>
