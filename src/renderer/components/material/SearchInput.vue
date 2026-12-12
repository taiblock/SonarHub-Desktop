<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize, 2026-11-21; Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div :class="[$style.container, {[$style.bare]: bare}]">
    <div :class="[$style.search, {[$style.active]: focus}, {[$style.big]: big}, {[$style.small]: small}]">
      <div :class="$style.form">
        <input
          ref="dom_input"
          v-model.trim="text"
          class="ignore-esc"
          role="combobox" aria-autocomplete="list" autocomplete="off"
          :aria-expanded="suggestionsVisible"
          :aria-controls="suggestionsVisible ? 'sonar-search-suggestions' : undefined"
          :aria-activedescendant="suggestionsVisible && selectIndex >= 0 ? 'sonar-suggestion-' + selectIndex : undefined"
          :placeholder="placeholder || $t('search_input_tip')"
          :aria-label="placeholder || $t('search_input_tip')"
          :title="bare ? (placeholder || $t('search_input_tip')) : undefined"
          @focus="handleFocus"
          @blur="handleBlur"
          @input="!$event.isComposing && $emit('update:modelValue', text)"
          @change="sendEvent('change')"
          @keydown="handleKey"
          @contextmenu="handleContextMenu"
        >
        <transition enter-active-class="animated zoomIn" leave-active-class="animated zoomOut">
          <button
            v-show="text" type="button"
            :aria-label="$t('setting__odc_clear_search_input')" :title="$t('setting__odc_clear_search_input')"
            @click="handleClearList"
          >
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 24 24" space="preserve">
              <use xlink:href="#icon-window-close" />
            </svg>
          </button>
        </transition>
        <button type="button" :aria-label="$t('search')" :title="$t('search')" @click="handleSearch">
          <slot>
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 30.239 30.239" space="preserve">
              <use xlink:href="#icon-search" />
            </svg>
          </slot>
        </button>
      </div>
      <div v-show="suggestionsVisible" :class="$style.list">
        <ul id="sonar-search-suggestions" ref="dom_list" role="listbox" class="scroll" :aria-label="$t('search')" @mouseleave="selectIndex = -1">
          <li
            v-for="(item, index) in list"
            :id="'sonar-suggestion-' + index" :key="item" role="option"
            :aria-selected="selectIndex === index"
            :class="{[$style.select]: selectIndex === index }"
            @mouseenter="selectIndex = index"
            @mousedown.prevent
            @click="sendEvent('listClick', index)"
          >
            <span>{{ item }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script>
import { readClipboardText } from '@renderer/utils/ipc'
import { HOTKEY_COMMON } from '@common/hotKey'
import { appSetting } from '@renderer/store/setting'

export default {
  props: {
    placeholder: {
      type: String,
      // 空串时回落到 i18n 文案，避免中文界面出现英文占位（P0 报告第 4 条）
      default: '',
    },
    list: {
      type: Array,
      default() {
        return []
      },
    },
    visibleList: {
      type: Boolean,
      default: false,
    },
    modelValue: {
      type: String,
      default: '',
    },
    big: {
      type: Boolean,
      default: false,
    },
    small: {
      type: Boolean,
      default: false,
    },
    // P12：裸框 —— 只保留输入行本身，外框（描边/底色/圆角）交给外面的组合控件。
    // 顶栏要把「搜索框 + 音源下拉」并成一块，两个各自带边框的控件并排放会读出两条边
    bare: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue', 'event'],
  data() {
    return {
      text: this.modelValue,
      selectIndex: -1,
      focus: false,
    }
  },
  computed: {
    suggestionsVisible() {
      return !!(this.focus && this.visibleList && this.list.length)
    },
  },
  watch: {
    list() {
      this.selectIndex = -1
      if (this.$refs.dom_list) this.$refs.dom_list.scrollTop = 0
    },
    modelValue(n) {
      this.text = n
    },
    suggestionsVisible(open) {
      if (!open) this.selectIndex = -1
    },
  },
  mounted() {
    if (appSetting['search.isFocusSearchBox']) this.handleFocusInput()
    this.handleRegisterEvent('on')
  },
  beforeUnmount() {
    this.handleRegisterEvent('off')
  },
  methods: {
    handleRegisterEvent(action) {
      let eventHub = window.key_event
      let name = action == 'on' ? 'on' : 'off'
      // eslint-disable-next-line @typescript-eslint/unbound-method
      eventHub[name](HOTKEY_COMMON.focusSearchInput.action, this.handleFocusInput)
    },
    handleFocusInput() {
      this.$refs.dom_input.focus()
    },
    handleFocus() {
      this.focus = true
      this.sendEvent('focus')
    },
    handleBlur() {
      this.focus = false
      this.selectIndex = -1
      this.sendEvent('blur')
    },
    handleSearch() {
      if (this.suggestionsVisible && this.selectIndex >= 0) this.sendEvent('listClick', this.selectIndex)
      else this.sendEvent('submit')
    },
    sendEvent(action, data) {
      this.$emit('event', { action, data })
    },
    handleKey(event) {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Enter') {
        event.preventDefault()
        if (!event.repeat) this.handleSearch()
        return
      }
      if (event.key === 'Escape') {
        event.stopPropagation()
        event.preventDefault()
        this.sendEvent(this.suggestionsVisible ? 'dismiss' : 'escape')
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      if (!this.suggestionsVisible) {
        if (this.text) this.sendEvent('suggest')
        return
      }
      event.preventDefault()
      const count = this.list.length
      const step = event.key === 'ArrowDown' ? 1 : -1
      const start = this.selectIndex < 0 && step < 0 ? 0 : this.selectIndex
      this.selectIndex = (start + step + count) % count
      // Only scroll the menu, never the surrounding toolbar or the active page.
      const menu = this.$refs.dom_list
      const item = menu.children[this.selectIndex]
      const row = item.getBoundingClientRect()
      const view = menu.getBoundingClientRect()
      if (row.top < view.top) menu.scrollTop += row.top - view.top
      else if (row.bottom > view.bottom) menu.scrollTop += row.bottom - view.bottom
    },
    async handleContextMenu() {
      let str = await readClipboardText()
      str = str.trim()
      str = str.replace(/\t|\r\n|\n|\r/g, ' ')
      str = str.replace(/\s+/g, ' ')
      let dom_input = this.$refs.dom_input
      this.text = this.text.substring(0, dom_input.selectionStart) + str + this.text.substring(dom_input.selectionEnd, this.text.length)
      this.$emit('update:modelValue', this.text)
    },
    handleClearList() {
      this.text = ''
      this.$emit('update:modelValue', this.text)
      this.sendEvent('submit')
      this.handleFocusInput()
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.container {
  position: relative;
  width: 35%;
  // 顶栏左端就是窗口左沿：留 12px，搜索框不贴着图标栏边界
  margin-left: @space-3;
  // 26 是输入行高，+2 是上下各 1px 描边（.search 用 border-box 撑满这个盒）
  height: @height-search + 2px;
  -webkit-app-region: no-drag;

  /* P12 · 裸框模式：描边、底色、圆角、焦点环都由外层组合控件给（顶栏把搜索框和音源下拉并成一块）。
     这里只保留输入行本体，下拉改成浮层——外框不再裁切它，列表才能挂在整块外面往下掉 */
  &.bare {
    width: 100%;
    height: 100%;
    margin: 0;
    /* P5：外框随顶栏档位 24/26/30，但搜索输入行恒 22+2=24（SortTab 消费同一个 @height-search） */
    display: flex;
    align-items: center;

    .search {
      position: relative;
      width: 100%;
      height: 100%;
      border: none;
      border-radius: 0;
      background-color: transparent;
      overflow: visible;

      // 焦点环归外框管，这里再画一圈会变成双层描边
      &.active {
        border-color: transparent;
        box-shadow: none;
      }
    }

    .form {
      height: 100%;
      input {
        font-size: var(--den-fs-body);
        line-height: normal;
        &::placeholder { font-size: inherit; }
      }
      button {
        padding: @space-1 @space-15;
      }
    }

    .list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      // 与外框留一点缝，否则浮层像外框自己长出来的一截
      margin-top: @space-1;
      background-color: var(--color-raised);
      border: 1px solid var(--color-line);
      border-radius: @radius-control;
      box-shadow: @elevation-2;
      z-index: 6;
    }
  }
}

.search {
  position: absolute;
  width: 100%;
  box-sizing: border-box;
  /* P10 · Veriscan「凹槽控件」：与卡片同色 + 1px 描边 + 8px 圆角。
     原来是主题色淡底（每套彩色主题里搜索框都是一块彩色药丸），既不中性也压不住内容 */
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  // 下拉在同一个盒子里往下长：裁到圆角，末项自带下圆角才不会被方角顶出来
  overflow: hidden;
  transition: box-shadow .4s ease, border-color @transition-normal, background-color @transition-normal;
  display: flex;
  flex-flow: column nowrap;
  background-color: var(--color-raised);

  &.active {
    border-color: var(--color-primary-alpha-500);
    // 焦点环：只有获得焦点时才出现，键盘 Tab 也能看见
    box-shadow: var(--color-focus-ring);
    .form {
      input {
        border-bottom-left-radius: 0;

      }
      button {
        border-bottom-right-radius: 0;
      }
    }
  }
  .form {
    display: flex;
    height: @height-search;
    position: relative;
    input {
      flex: auto;
      border-top-left-radius: @radius-control - 1px;
      border-bottom-left-radius: @radius-control - 1px;
      background-color: transparent;
      // border-bottom: 2px solid var(--color-primary);
      // border-color: var(--color-primary);
      border: none;
      min-width: 0;

      outline: none;
      // height: @height-toolbar * .7;
      padding: 0 @space-15;
      overflow: hidden;
      font-size: var(--den-fs-body);
      line-height: @height-search;
      &::placeholder {
        color: var(--color-font-label);
        font-size: .98em;
      }
    }
    button {
      flex: none;
      border: none;
      // background-color: @color-search-form-background;
      background-color: transparent;
      outline: none;
      cursor: pointer;
      height: 100%;
      padding: 5px 7px;
      color: var(--color-font-label);
      border-radius: @radius-sm;
      transition: background-color .2s ease, color .2s ease;

      &:last-child {
        border-top-right-radius: @radius-control - 1px;
        border-bottom-right-radius: @radius-control - 1px;
      }

      &:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: -2px;
      }
      &:hover {
        background-color: var(--color-hover);
        color: var(--color-font);
      }
      &:active {
        background-color: var(--color-selected);
      }
    }
  }
  .list {
    // P10：下拉不再需要自己画面与描边 —— .search 现在有 1px 描边并 overflow:hidden，
    // 列表在同一个盒子里往下长，外框自然把它包住（原来靠 .search 的通栏底色"连成一体"）
    font-size: var(--den-fs-body);
    overflow: hidden;

    ul {
      box-sizing: border-box;
      max-height: min(45vh, 320px);
      overscroll-behavior: contain;
      overflow-y: auto;
      padding: 3px;
    }
    li {
      border-radius: @radius-sm;
      cursor: pointer;
      padding: @space-2 @space-15;
      transition: background-color .2s ease;
      line-height: 1.3;
      span {
        .mixin-ellipsis-2();
      }

      &.select {
        color: var(--color-font);
        background-color: var(--color-selected);
        box-shadow: inset 2px 0 var(--color-primary);
      }
      &:last-child {
        border-bottom-left-radius: @radius-control - 1px;
        border-bottom-right-radius: @radius-control - 1px;
      }
    }
  }
}

.big {
  width: 100%;
  // input {
  //   line-height: 30px;
  // }
  .form {
    height: 30px;
    button {
      padding: @space-15 @space-25;
    }
  }
}


</style>
