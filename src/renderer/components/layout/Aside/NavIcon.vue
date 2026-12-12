<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <svg
    :class="$style.icon"
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="name === 'compass'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M15.2 8.8 10.4 10.4 8.8 15.2 13.6 13.6Z" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M15.9 15.9 20 20" />
    </template>
    <template v-else-if="name === 'album'">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.2" />
    </template>
    <template v-else-if="name === 'rank'">
      <rect x="4" y="9" width="4.5" height="10" rx="1.5" />
      <rect x="9.75" y="4.5" width="4.5" height="14.5" rx="1.5" />
      <rect x="15.5" y="12.5" width="4.5" height="6.5" rx="1.5" />
    </template>
    <template v-else-if="name === 'folder'">
      <!-- 文件夹：加了两条内页折角，和侧边栏其他图标同为 1.6 线宽 -->
      <path d="M3.6 6.8A1.8 1.8 0 0 1 5.4 5h3.9l2 2.2h7.3a1.8 1.8 0 0 1 1.8 1.8v8.2a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8Z" />
      <path d="M8 12.8h8" />
    </template>
    <template v-else-if="name === 'history'">
      <!-- 时钟 + 回头箭头：表达「往回看的时间」，比单纯的时钟更像历史。
           线宽与其它图标一致（继承 stroke-width 1.6），小尺寸下才不糊成一团 -->
      <path d="M3.6 12a8.4 8.4 0 1 0 2.6-6.1" />
      <path d="M3.3 4.2v4.2h4.2" />
      <path d="M12 8.2V12l2.8 1.7" />
    </template>
    <template v-else-if="name === 'heart'">
      <path d="M12 20.2c-.3 0-.6-.1-.8-.3C7 16.6 4 14.1 4 10.6 4 8 6 6 8.5 6c1.4 0 2.7.7 3.5 1.8C12.8 6.7 14.1 6 15.5 6 18 6 20 8 20 10.6c0 3.5-3 6-7.2 9.3-.2.2-.5.3-.8.3Z" />
    </template>
    <template v-else-if="name === 'download'">
      <path d="M12 4v10" />
      <path d="M8.2 10.4 12 14.2l3.8-3.8" />
      <path d="M5 19.5h14" />
    </template>
    <template v-else-if="name === 'setting'">
      <path d="M4 8.5h8" />
      <path d="M16 8.5h4" />
      <circle cx="14" cy="8.5" r="2" />
      <path d="M4 15.5h4" />
      <path d="M12 15.5h8" />
      <circle cx="10" cy="15.5" r="2" />
    </template>
  </svg>
</template>

<script setup>
// P10 · 侧栏图标改成「等宽描边」一套（Veriscan 用 Segoe MDL2 单线字形）：
// 24 网格 / 1.6px 描边 / 圆头圆角 / 17px 实际尺寸。
// 原来用的是上游那套实心拼贴图标（20px，粗细不一、留白不齐），在 44px 的窄栏里显得又大又重；
// 描边族在同等视觉重量下能塞进更小的格子。
// 颜色一律 currentColor，由父级 .link 的 color 控制（未选中=次要文字，选中=主色）。
// 注意：说明只写在这里 —— 写进 <template> 的注释会被编译成 DOM 注释节点，DevTools 里一排灰字。
defineProps({
  name: {
    type: String,
    required: true,
  },
})
</script>

<style lang="less" module>
.icon {
  display: block;
  // 描边图标不参与 fill 过渡（父级 svg 有 fill 过渡规则）
  flex: none;
}
</style>
