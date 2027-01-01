<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <button data-sonar-action
    :class="[$style.btn, {[$style.min]: min}, {[$style.outline]: outline}]"
    tabindex="0"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>

<script>
export default {
  props: {
    min: {
      type: Boolean,
    },
    outline: {
      type: Boolean,
      default: false,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.btn {
  display: inline-block;
  border: none;
  border-radius: @form-radius;
  cursor: pointer;
  padding: 8px 15px;
  color: var(--color-button-font);
  outline: none;
  transition: background-color 0.2s ease;
  background-color: var(--color-button-background);
  font-size: var(--den-fs-head);
  &[disabled] {
    // L2：禁用态不再用 opacity 整体压暗（浅灰字压浅灰底，暗色里几乎读不出来），
    // 改用按主题算好的一对 token，见 common/theme/utils.js createButtonDisabledColors。
    // 目标 ≥3:1：读得出内容、又明确不可点。
    color: var(--color-button-font-disabled);
    background-color: var(--color-button-background-disabled);
    cursor: default;
  }

  /* P53：outline 变体原来只是「透明底 + 无边框」，在亮色里等于纯文字、在暗色里等于一行灰字，
     看不出是个按钮。补一条 1px --color-line 的实描边，与输入框/浮层同一套「靠线分层」的语言。 */
  &.outline {
    border: 1px solid var(--color-line);
    background-color: transparent;

    &:hover {
      border-color: var(--color-line-strong);
      background-color: var(--color-hover);
    }
    &:active {
      background-color: var(--color-selected);
    }
  }

  &:hover {
    background-color: var(--color-button-background-hover);
  }
  &:active {
    background-color: var(--color-button-background-active);
  }
}

.min {
  padding: 3px 8px;
  font-size: var(--den-fs-body);
}

</style>
