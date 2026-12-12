<!-- Modified by lx-optimize on 2026-11-23 -->
<template>
  <!-- 品牌标是信息不是装饰：role=img + aria-label 让读屏完整念出品牌名，
       内部 SVG 保持 aria-hidden，避免名字被读两遍 -->
  <div :class="$style.brand" role="img" aria-label="音枢 Sonar Hub" title="音枢 Sonar Hub" data-p19="brand">
    <!-- P25：图形换成「双音符」（见 BrandGlyph.vue）。
         P30：词标改为中英并列「音枢 Sonar Hub」—— 中文主名承 P17 品牌语义，
         英文副名保留 Sonar Hub 的商标辨识度；20px 图形 + 中文主名读成一体。 -->
    <brand-glyph :size="20" />
    <span :class="$style.name">音枢 Sonar Hub</span>
  </div>
</template>

<script setup>
import BrandGlyph from './BrandGlyph.vue'
// 纯展示组件，无 props / 无状态；SVG 与词标同色（currentColor 继承 .brand 的 --color-font），
// 不引入第二个强调色，符合 Veriscan「唯一强调色 #4E74E8」的口径。
</script>

<style lang="less" module>
@import '@renderer/assets/styles/variables.less';
.brand {
  display: flex;
  align-items: center;
  /* P19：6 → 8。标记长到 20px 后，6px 会让图标和字粘在一起，读成「一个图形字」 */
  gap: @space-2;
  /* 词标是品牌名而非次要标签：用正文色，不用 --color-font-label */
  color: var(--color-font);
  user-select: none;
}

.name {
  /* P30：中文主名 + 英文副名并列。13px 沿用 P19/P25，中文主名靠字重读成一体；
     letter-spacing .2 只作用于英文段，中文两字不散开 */
  font-size: var(--den-fs-title);
  font-weight: 600;
  letter-spacing: .2px;
  line-height: 1;
  white-space: nowrap;
}
</style>
