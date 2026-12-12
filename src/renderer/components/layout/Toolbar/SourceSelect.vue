<!-- Modified by lx-optimize on 2026-11-23 -->
<template>
  <!-- P23：P15 的「六个分段平铺」改回下拉，但换了个前提。
       P15 当时的理由是「换源是高频动作，多一次展开就多一次打断」，那时源固定六个、两字缩写刚好排满 247。
       现在源是可扩展的（自定义源会继续变多），一排平铺既排不下、也把顶栏左簇顶到 543 宽。
       所以这里不是回到 P15 之前那个「点开再选」的老样子，而是把高频动作压成一次点击的成本：
       触发键上直接显示当前源，菜单一开就聚焦当前项，↑↓ 直达，回车即换。 -->
  <div v-if="sources.length > 1" ref="dom_root" :class="$style.source">
    <button
      ref="dom_trigger"
      type="button"
      :class="[$style.trigger, { [$style.isOpen]: isOpen }]"
      :aria-label="current?.label ? t('source_select') + ' · ' + current.label : t('source_select')"
      :title="current?.label ? t('source_select') + ' · ' + current.label : t('source_select')"
      data-sonar-home-control="source"
      :aria-expanded="isOpen"
      aria-haspopup="listbox"
      data-p19="source-trigger"
      :data-source="source"
      ignore-tip
      @click="toggle"
      @keydown="handleTriggerKey"
    >
      <span :class="$style.label">{{ t('source_label') }}</span>
      <span :class="$style.vline" aria-hidden="true" />
      <!-- 两个字的短名：小蜗音乐 → 小蜗。全名留在 title / aria-label / 菜单行 -->
      <span :class="$style.value">{{ current === null ? '' : current.short }}</span>
      <svg :class="$style.chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6 9.5l6 6 6-6" />
      </svg>
    </button>

    <ul
      v-if="isOpen"
      ref="dom_menu"
      :class="$style.menu"
      role="listbox"
      :aria-label="t('source_select')"
      data-p19="source-menu"
      @keydown="handleMenuKey"
      @focusout="handleFocusOut"
    >
      <li v-for="item in sources" :key="item.id" :class="$style.menuRow">
        <button
          type="button"
          role="option"
          :class="[$style.option, { [$style.selected]: item.id === source }]"
          :aria-selected="item.id === source"
          :data-source="item.id"
          data-p19="source-option"
          ignore-tip
          @click="choose(item.id)"
        >
          <!-- 聚合是「搜索模式」不是音源：用一个小圆点前缀 + 一句「无榜单」把能力差异写在行内，
               既不用悬停才发现，也不至于让它看着像第七个平台 -->
          <span v-if="item.id === 'all'" :class="$style.dot" aria-hidden="true" />
          <span :class="$style.optionText">{{ item.label }}</span>
          <span v-if="item.id === 'all'" :class="$style.note">{{ t('source_aggregate_note') }}</span>
          <svg :class="$style.check" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </button>
      </li>
      <!-- P52：一个音源脚本都没装时的唯一出路。
           这时下拉里 6 个平台名点哪个都不出声 —— 软件装完能看不能听，而设置页那张卡
           要「设置 → 播放 → 音源」三步才找得到。这一行只在这时出现（有源即消失），
           所以它不是常驻噪音，是空状态的兜底。 -->
      <li v-if="!hasSource" :class="$style.guideRow" role="presentation">
        <button
          type="button" :class="$style.guide" data-p19="source-guide" ignore-tip
          @click="goSourceSetting"
        >
          <span :class="$style.guidePlus" aria-hidden="true">+</span>
          <span :class="$style.guideText">{{ t('source_empty_guide') }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { useRoute, useRouter } from '@common/utils/vueRouter'
import { sources as _sources } from '@renderer/store/search/music'
import { sourceNames, userApi } from '@renderer/store'
import { computed, nextTick, ref, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { searchSource } from '@renderer/store/search/state'
import { setSearchSource } from '@renderer/store/search/action'
import { setLeaderboardSetting } from '@renderer/utils/data'
import { boardNotice, sources as boardSources } from '@renderer/store/leaderboard/state'

const route = useRoute()
const router = useRouter()
const t = useI18n()

const dom_root = ref(null)
const dom_trigger = ref(null)
const dom_menu = ref(null)
const isOpen = ref(false)

const sources = computed(() => _sources.map(id => {
  // 聚合走 source_all（聚合搜索）而不是源别名表里的「聚合大会」：菜单行要给的是能力说明，不是昵称
  const label = id === 'all' ? t('source_all') : (sourceNames.value[id] ?? id)
  const short = id === 'all' ? t('source_aggregate_short') : label.replace(/\s*(?:音乐|音樂|Music|뮤직)$/i, '').slice(0, 2)
  return { id, label, short }
}))
// 榜单页跟随当前榜单的源，别处跟随搜索用的源（P14 的语义不变）
const source = computed(() => {
  if (route.name === 'Leaderboard') return route.query.source ?? searchSource.value
  return searchSource.value
})
const current = computed(() => sources.value.find(item => item.id === source.value) ?? null)

// P52：一个自定义源都没装 → 这 6 个平台名其实都不可用，菜单底部给一条安装入口。
// 判据取「用户源列表为空」而不是「common.apiSource 为空」：老存档里 apiSource 可能
// 指向一个已被删掉的 user_api_xxx，字符串非空但照样不能用。
const hasSource = computed(() => userApi.list.length > 0)

const goSourceSetting = () => {
  close(false)
  void router.push({ path: '/setting', query: { name: 'SettingSource' } })
}

const pick = (id) => {
  if (id === source.value) return
  // 聚合只用于搜索；它没有榜单目录，别把 all 写进榜单设置、也别跳到 ?source=all
  if (id === 'all') {
    setSearchSource(id)
    if (route.name === 'Leaderboard') boardNotice.value = t('leaderboard__aggregate_notice')
    return
  }
  setSearchSource(id)
  void setLeaderboardSetting({ source: id })
  if (route.name === 'Leaderboard' && boardSources.includes(id)) {
    void router.replace({ path: route.path, query: { source: id } })
  }
}

const optionEls = () => [...(dom_menu.value?.querySelectorAll('[data-p19="source-option"]') ?? [])]
const focusOption = (index) => {
  const list = optionEls()
  if (!list.length) return
  const target = list[(index + list.length) % list.length]
  target?.focus()
}
const open = (edge) => {
  if (isOpen.value) return
  isOpen.value = true
  void nextTick(() => {
    // 一开就落在当前项上：键盘用户不用先盲走一遍才知道现在用的是哪个源
    const list = optionEls()
    const index = list.findIndex(el => el.getAttribute('aria-selected') === 'true')
    focusOption(edge === 'last' ? list.length - 1 : Math.max(index, 0))
  })
}
const close = (restoreFocus = true) => {
  if (!isOpen.value) return
  isOpen.value = false
  if (restoreFocus) dom_trigger.value?.focus()
}
const toggle = () => {
  if (isOpen.value) close()
  else open('current')
}
const choose = (id) => {
  pick(id)
  close()
}

const handleTriggerKey = (event) => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    open(event.key === 'ArrowUp' ? 'last' : 'current')
  } else if (event.key === 'Escape' && isOpen.value) {
    event.preventDefault()
    close()
  }
}
const handleMenuKey = (event) => {
  const list = optionEls()
  if (!list.length) return
  const index = list.indexOf(document.activeElement)
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusOption(index + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    focusOption(index - 1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    focusOption(0)
  } else if (event.key === 'End') {
    event.preventDefault()
    focusOption(list.length - 1)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Tab') {
    // Tab 是「离开这个控件」，不是「在菜单里走一格」：让焦点按页面顺序走，菜单随即收起
    close(false)
  }
}
// 焦点整体离开「触发键 + 菜单」就收起来：点页面别处、点另一个可聚焦控件都算
const handleFocusOut = (event) => {
  const next = event.relatedTarget
  if (next instanceof Node && dom_root.value?.contains(next)) return
  close(false)
}
const handleDocDown = (event) => {
  if (dom_root.value?.contains(event.target)) return
  close(false)
}
// 面板开着时窗口尺寸变了，触发键会跟着挪，菜单是它的绝对定位子节点、自动跟随；
// 但滚动/切页会留下一个悬在空处的菜单，所以路由一变就关
watch(isOpen, (value) => {
  if (value) document.addEventListener('mousedown', handleDocDown, true)
  else document.removeEventListener('mousedown', handleDocDown, true)
})
watch(() => route.fullPath, () => { close(false) })
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocDown, true)
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

// 「音源 | 当前源 ⌄」一个键：左边是它是什么，右边是它是谁，箭头是它能点。
// 宽度按档位算而不是写死：--den-source-seg-w 是「一个两字源名」的单元宽，
// 这里要装两份（标签 + 值）+ 箭头 + 内边距，所以 ×2 + 16 会跟着密度档一起变。
.source {
  position: relative;
  flex: none;
  margin-left: 8px;
  -webkit-app-region: no-drag;
}

.trigger {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 5px;
  width: calc(var(--den-source-seg-w) * 2 + 16px);
  height: var(--den-bar-ctrl-h);
  font-family: inherit;
  font-size: var(--den-fs-body);
  margin: 0;
  padding: 0 6px 0 8px;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  color: var(--color-font);
  cursor: pointer;
  transition: background-color @transition-fast, border-color @transition-fast;

  &:hover {
    border-color: var(--color-line-strong);
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: none;
    border-color: var(--color-primary-alpha-500);
    box-shadow: 0 0 0 2px var(--color-primary-alpha-700);
  }
}

// 开着的时候触发键要「按住」：底色与描边都提一档，否则菜单张开了、按钮看着还松着
.isOpen {
  background-color: var(--color-selected);
  border-color: var(--color-primary-alpha-500);
}

.label {
  flex: none;
  font-size: var(--den-fs-body);
  line-height: 1;
  color: var(--color-font-label);
  white-space: nowrap;
}

.vline {
  flex: none;
  width: 1px;
  height: 12px;
  background-color: var(--color-line);
}

.value {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--den-fs-body);
  line-height: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chevron {
  flex: none;
  width: 10px;
  height: 10px;
  fill: none;
  stroke: var(--color-font-label);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform @transition-fast, stroke @transition-fast;
}

.isOpen .chevron {
  stroke: var(--color-primary-dark-200);
  transform: rotate(180deg);
}

.menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 6;
  box-sizing: border-box;
  width: 168px;
  max-height: 300px;
  margin: 0;
  padding: 4px;
  list-style: none;
  background-color: var(--color-raised);
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  box-shadow: @elevation-2;
  overflow-y: auto;
  // 菜单滚到底后继续滚，不该带动下面的歌曲表格
  overscroll-behavior: contain;
}

.menuRow {
  margin: 0;
  padding: 0;
}

.option {
  display: flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  width: 100%;
  height: calc(var(--den-hit-h) + 2px);
  margin: 0;
  padding: 0 8px;
  border: none;
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-font);
  font-size: var(--den-fs-body);
  line-height: 1;
  text-align: left;
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: none;
    background-color: var(--color-hover);
  }
}

.selected {
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
  font-weight: 500;

  &:hover {
    background-color: var(--color-selected);
  }
}

.optionText {
  flex: 1 1 auto;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dot {
  flex: none;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background-color: currentColor;
  opacity: .6;
}

// 「无榜单」是能力说明不是标签：小一号、次要色、不抢源名
.note {
  flex: none;
  font-size: var(--den-fs-label); // 「无榜单」能力说明，跟随密度 label 档
  line-height: 1;
  color: var(--color-font-label);
  font-weight: 400;
}

.check {
  flex: none;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
  transition: opacity @transition-fast;
}

// 选中态靠 aria-selected 驱动，不用另存一个「哪项是当前」的状态位
.option[aria-selected='true'] .check {
  opacity: 1;
}

// P52：无音源时的安装入口。与上面的源行之间一条 1px 线分开 ——
// 上面是「在这些源里选一个」，下面是「这里根本没有源」，两件事不能读成一组。
.guideRow {
  margin: 4px 0 0;
  padding: 4px 0 0;
  border-top: 1px solid var(--color-line);
}

.guide {
  display: flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  width: 100%;
  height: calc(var(--den-hit-h) + 2px);
  margin: 0;
  padding: 0 8px;
  border: none;
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-body);
  line-height: 1;
  text-align: left;
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: none;
    background-color: var(--color-hover);
  }
}

// 「+」用 12px 字形的加号而不是 SVG：与源名前那个 4px 圆点是同一量级的小记号
.guidePlus {
  flex: none;
  width: 12px;
  font-size: var(--den-fs-body);
  line-height: 1;
  text-align: center;
}

.guideText {
  flex: 1 1 auto;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
