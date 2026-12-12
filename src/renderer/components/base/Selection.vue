<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div class="content" :class="[$style.select, show ? $style.active : '']">
    <button ref="dom_btn" type="button" :disabled="!list.length" :aria-expanded="show" aria-haspopup="listbox" class="label-content" :class="$style.label" @click="show ? show = false : handleShow()" @keydown.down.prevent="handleShow" @keydown.esc.stop="show = false">
      <span class="label">{{ label }}</span>
      <span aria-hidden="true" class="icon" :class="$style.icon">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 451.847 451.847" space="preserve">
          <use xlink:href="#icon-down" />
        </svg>
      </span>
    </button>
    <ul v-if="show" ref="dom_list" role="listbox" :aria-label="String(label)" class="selection-list scroll" :class="$style.list" :style="listStyles" @keydown.esc.prevent.stop="closeList" @focusout="onFocusOut">
      <li
        v-for="(item, index) in list" :key="index" :class="[$style.listItem, (itemKey ? item[itemKey] : item) == modelValue ? $style.active : null]"
        role="option" tabindex="-1" :aria-selected="index === activeIndex" :aria-label="itemName ? item[itemName] : item" @keydown.down.prevent="focusItem(index + 1)" @keydown.up.prevent="focusItem(index - 1)" @keydown.enter.prevent="handleClick(item)"
        @keydown.space.prevent="handleClick(item)" @click="handleClick(item)"
      >
        {{ itemName ? item[itemName] : item }}
      </li>
    </ul>
  </div>
</template>

<script>

export default {
  props: {
    list: {
      type: Array,
      default() {
        return []
      },
    },
    modelValue: {
      type: [String, Number],
      required: true,
    },
    itemName: {
      type: String,
      default: '',
    },
    itemKey: {
      type: String,
      default: '',
    },
  },
  emits: ['update:modelValue', 'change'],
  data() {
    return {
      show: false,
      listStyles: {
        transform: 'scaleY(0) translateY(0)',
      },
    }
  },
  computed: {
    activeIndex() {
      if (this.modelValue == null) return -1
      if (!this.itemName) return this.list.indexOf(this.modelValue)
      return this.list.findIndex(l => l[this.itemKey] == this.modelValue)
    },
    label() {
      if (this.modelValue == null) return ''
      if (!this.itemName) return this.modelValue
      const item = this.list[this.activeIndex]
      if (!item) return ''
      return item[this.itemName]
    },
  },
  mounted() {
    document.addEventListener('click', this.handleHide, true)
  },
  beforeUnmount() {
    document.removeEventListener('click', this.handleHide, true)
  },
  methods: {
    closeList() {
      this.show = false
      this.$refs.dom_btn.focus()
    },
    focusItem(index) {
      const items = this.$refs.dom_list.children
      if (items.length) items[(index + items.length) % items.length].focus()
    },
    onFocusOut(e) {
      if (!this.$el.contains(e.relatedTarget)) this.show = false
    },
    handleHide(e) {
      if (!this.show) return
      if (!this.$el.contains(e.target)) this.show = false
    },
    handleClick(item) {
      this.closeList()
      if (item === this.modelValue) return
      this.$emit('update:modelValue', this.itemKey ? item[this.itemKey] : item)
      this.$emit('change', item)
    },
    handleShow() {
      this.show = true
      this.$nextTick(() => {
        const button = this.$refs.dom_btn
        this.listStyles.left = button.offsetLeft + 'px'
        this.listStyles.width = button.offsetWidth + 'px'
        this.listStyles.transform = `scaleY(1) translateY(${this.handleGetOffset()}px)`

        this.focusItem(Math.max(0, this.activeIndex))
        const activeItem = this.$refs.dom_list.children[this.activeIndex]
        if (activeItem) this.$refs.dom_list.scrollTop = activeItem.offsetTop - this.$refs.dom_list.clientHeight * 0.38
      })
    },
    handleGetOffset() {
      const listHeight = this.$refs.dom_list.clientHeight
      const dom_select = this.$refs.dom_list.offsetParent
      const dom_container = dom_select.offsetParent
      const containerHeight = dom_container.clientHeight
      if (containerHeight < listHeight) return 0
      const offsetHeight = (dom_container.scrollTop + containerHeight) - (dom_select.offsetTop + dom_select.offsetHeight + listHeight)
      if (offsetHeight > 0) return 0
      return offsetHeight - 5
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

@selection-height: 26px;

.select {
  display: inline-block;
  font-size: var(--den-fs-body);
  position: relative;
  max-width: 100%;
  vertical-align: middle;
  width: var(--selection-width, 300px);

  &.active {
    .label {
      border-color: var(--color-primary-alpha-500);
      box-shadow: var(--color-focus-ring);
    }
    .list {
      opacity: 1;
    }
    .icon {
      svg{
        transform: rotate(180deg);
      }
    }
  }
}

.label {
  /* P53：与输入框 / 搜索框同一套凹槽语言（raised 底 + 1px 描边 + 4px 圆角），
     26px 高与 --den 控件档对齐；原来主色淡底 28 高、6px 圆角，在弹窗里比标题还高。 */
  box-sizing: border-box;
  border: 1px solid var(--color-line);
  background-color: var(--color-raised);
  padding: 0 8px;
  transition: border-color @transition-fast, box-shadow @transition-fast, background-color @transition-fast;
  min-height: @selection-height;
  width: 100%;
  text-align: start;
  font: inherit;
  line-height: 1.5;
  color: var(--color-font);
  border-radius: @radius-rect;
  cursor: pointer;
  display: flex;
  align-items: center;

  span {
    flex: auto;
    .mixin-ellipsis-1();
  }
  .icon {
    flex: none;
    margin-left: 7px;
    line-height: 0;
    svg {
      display: block;
      width: 1em;
      height: 1em;
      transition: transform .2s ease;
      transform: rotate(0);
    }
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
  &:hover {
    border-color: var(--color-line-strong);
  }
}

.list {
  position: absolute;
  box-sizing: border-box;
  top: 100%;
  left: 0;
  width: 100%;
  background-color: var(--color-raised);
  opacity: 0;
  transform: scaleY(0) translateY(0);
  transform-origin: 0 (@selection-height / 2) 0;
  transition: .25s ease;
  transition-property: transform, opacity;
  z-index: 10;
  border: 1px solid var(--color-line);
  border-radius: @radius-rect;
  box-shadow: @elevation-2;
  overflow: auto;
  max-height: 200px;
}
.listItem {
  cursor: pointer;
  padding: 0 10px;
  line-height: @selection-height;
  outline: none;
  transition: background-color @transition-fast;
  background-color: transparent;
  box-sizing: border-box;
  .mixin-ellipsis-1();

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
  &:hover {
    background-color: var(--color-hover);
  }
  &.active {
    background-color: var(--color-selected);
    color: var(--color-font);
  }
}


</style>
