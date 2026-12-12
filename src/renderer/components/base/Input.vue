<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <input
    ref="dom_input"
    :class="$style.input"
    :type="type"
    :placeholder="placeholder"
    :value="modelValue"
    :disabled="disabled"
    tabindex="0"
    @input="handleInput"
    @change="$emit('change', $event.target.value.trim())"
    @keyup.enter="$emit('submit', $event.target.value.trim())"
    @contextmenu="handleContextMenu"
  >
</template>

<script>
import { readClipboardText } from '@renderer/utils/ipc'

export default {
  props: {
    placeholder: {
      type: String,
      default: '',
    },
    disabled: {
      type: Boolean,
      default: false,
    },
    modelValue: {
      type: [String, Number],
      default: '',
    },
    type: {
      type: String,
      default: 'text',
    },
    trim: {
      type: Boolean,
      default: true,
    },
    stopContentEventPropagation: {
      type: Boolean,
      default: true,
    },
    autoPaste: {
      type: Boolean,
      default: true,
    },
    // bindValue: {
    //   type: Boolean,
    //   default: true,
    // },
  },
  emits: ['update:modelValue', 'submit', 'change'],
  methods: {
    handleInput(event) {
      let value = event.target.value
      if (this.trim) {
        value = value.trim()
        event.target.value = value
      }
      this.$emit('update:modelValue', value)
    },
    focus() {
      this.$refs.dom_input.focus()
    },
    async handleContextMenu(event) {
      if (this.stopContentEventPropagation) event.stopPropagation()
      if (!this.autoPaste) return
      let dom_input = this.$refs.dom_input
      if (dom_input.selectionStart === null) return
      let str = await readClipboardText()
      str = str.trim()
      str = str.replace(/\t|\r\n|\n|\r/g, ' ')
      str = str.replace(/\s+/g, ' ')
      const text = dom_input.value
      // if (dom_input.selectionStart == dom_input.selectionEnd) {
      const value = text.substring(0, dom_input.selectionStart) + str + text.substring(dom_input.selectionEnd, text.length)
      event.target.value = value
      this.$emit('update:modelValue', value)
      // } else {
      //   clipboardWriteText(text.substring(dom_input.selectionStart, dom_input.selectionEnd))
      // }
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.input {
  display: inline-block;
  /* P53：输入框从「主色淡底药丸」改成与顶栏搜索框同一套凹槽控件：
     --color-raised 底 + 1px --color-line 描边 + 4px 小圆角。
     原来 --color-primary-background 是主色的淡派生，在彩色主题（翠竹青 / 琥珀橙 / 胭脂玫…）
     里每一个输入框都是一块彩色药丸，设置页与弹窗一并被染色；中性面则与主界面卡面连续。 */
  box-sizing: border-box;
  border: 1px solid var(--color-line);
  border-radius: @radius-rect;
  padding: 5px 8px;
  min-height: 26px;
  color: var(--color-font);
  outline: none;
  transition: border-color @transition-fast, box-shadow @transition-fast, background-color @transition-fast;
  background-color: var(--color-raised);
  font-size: var(--den-fs-body);

  &::-webkit-outer-spin-button,
  &::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  &[disabled] {
    opacity: .4;
  }

  &::placeholder {
    color: var(--color-font-label);
  }

  &:hover {
    border-color: var(--color-line-strong);
  }
  &:focus {
    border-color: var(--color-primary-alpha-500);
    box-shadow: var(--color-focus-ring);
  }
}

.min {
  padding: 3px 8px;
  font-size: var(--den-fs-body);
}

</style>
