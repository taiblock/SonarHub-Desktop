<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div :class="$style.bar">
    <ul
      ref="dom_lists_list" :aria-label="t('leaderboard')"
      :class="[$style.listsContent, { [$style.scrollable]: canScroll }]"
      :style="{ '--bar-fade-r': atEnd ? '0px' : '36px' }"
      @wheel="handleWheel" @scroll.passive="updateOverflow"
    >
      <li
        v-for="(item, index) in visibleList" :key="item.id"
        @contextmenu="handleRigthClick($event, index)"
      >
        <button
          type="button" :aria-current="item.id == boardId ? 'true' : undefined"
          :class="[$style.listsItem, { [$style.active]: item.id == boardId }, { [$style.clicked]: rightClickItemIndex == index }]"
          @click="handleToggleList(item.id)"
        >{{ item.name }}</button>
      </li>
    </ul>
    <!-- P12：43 个榜单不可能都常用；这里让用户自己决定显示哪些 -->
    <p v-if="noBoardsReason || noticeText" :class="$style.noBoards" role="status">{{ noBoardsReason || noticeText }}</p>
    <button
      v-show="!noBoardsReason" ref="dom_manage" type="button"
      :class="[$style.manage, { [$style.manageOpen]: panelOpen }]"
      :aria-expanded="panelOpen" :title="t('leaderboard__show_boards')"
      @click.stop="togglePanel"
    >
      <svg :class="$style.manageIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 6.5h7M16 6.5h4M4 12h3M12 12h8M4 17.5h9M18 17.5h2" />
        <circle cx="13.5" cy="6.5" r="1.8" />
        <circle cx="9" cy="12" r="1.8" />
        <circle cx="15" cy="17.5" r="1.8" />
      </svg>
      <span :class="$style.manageText">{{ t('leaderboard__show_boards') }}</span>
    </button>
    <div v-if="panelOpen" ref="dom_panel" :class="$style.panel" @click.stop>
      <div :class="$style.panelHead">
        <span :class="$style.panelTitle">{{ t('leaderboard__show_boards') }}</span>
        <span :class="$style.panelCount">{{ visibleList.length }} / {{ list.length }}</span>
      </div>
      <div :class="$style.panelActions">
        <button type="button" :class="$style.panelBtn" :disabled="!list.length" @click="showAll">{{ t('leaderboard__show_all') }}</button>
        <button type="button" :class="$style.panelBtn" :disabled="currentIds().length <= 1" @click="onlyCurrent">{{ t('leaderboard__only_current') }}</button>
      </div>
      <p v-if="!list.length" :class="$style.panelEmpty" role="status">{{ t('loading') }}</p>
      <ul v-else :class="$style.panelList" class="scroll">
        <li v-for="item in list" :key="item.id" :class="$style.panelItem">
          <label :class="[$style.check, { [$style.checkDisabled]: isLastVisible(item.id) }]" :title="isLastVisible(item.id) ? t('leaderboard__keep_one') : item.name">
            <input
              type="checkbox" :class="$style.checkInput"
              :checked="isVisible(item.id)" :disabled="isLastVisible(item.id)"
              @change="toggle(item.id)"
            >
            <span :class="$style.checkBox">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
            </span>
            <span :class="$style.checkName">{{ item.name }}</span>
            <span v-if="item.id == boardId" :class="$style.checkNow">{{ t('leaderboard__current') }}</span>
          </label>
        </li>
      </ul>
    </div>
  </div>
  <base-menu
    v-model="isShowMenu"
    :menus="menus"
    :xy="menuLocation"
    item-name="name"
    @menu-click="handleMenuClick"
  />
</template>

<script setup>
import { computed, watch, shallowReactive, shallowRef, ref, nextTick, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { getBoardsList, setBoard } from '@renderer/store/leaderboard/action'
import { boards, boardNotice } from '@renderer/store/leaderboard/state'
import { getLeaderboardSetting, setLeaderboardSetting } from '@renderer/utils/data'
import { useI18n } from '@renderer/plugins/i18n'
import useMenu from './useMenu'
import { useRouter, useRoute } from '@common/utils/vueRouter'

const props = defineProps({
  source: {
    type: String,
    required: true,
  },
  boardId: {
    type: [String, undefined],
    default: undefined,
  },
})

const emit = defineEmits(['show-menu'])

const t = useI18n()
const router = useRouter()
const route = useRoute()

// 默认不勾选的榜单：外语榜、小众曲风榜、直播/翻唱榜。
// 理由不是「这些榜不好」，而是 42 个榜单一次性铺开时，热歌榜/新歌榜被挤在中间，
// 想找的人要在「显示榜单」里滚三屏。默认只留大盘榜，冷门榜让需要的人自己勾。
// 按 id 而不是按名字判断：榜单名字上游会改（「编辑推荐榜VOL.44 …」这种连卷号都带着），id 不会。
const DEFAULT_HIDDEN_IDS = new Set([
  'wy__745956260', // 韩语榜
  'wy__60198', // 美国Billboard榜
  'wy__3812895', // Beatport全球电子舞曲榜
  'wy__60131', // 日本Oricon榜
  'wy__6732051320', // 俄语榜
  'wy__6732014811', // 越南语榜
  'wy__6886768100', // 中文DJ榜
  'wy__6939992364', // 俄罗斯top hit流行音乐榜
  'wy__7095271308', // 泰语榜
  'wy__7603212484', // LOOK直播歌曲榜
])
const isDefaultHidden = id => DEFAULT_HIDDEN_IDS.has(id)

const list = shallowReactive([])
const rightClickItemIndex = ref(-1)
const dom_lists_list = ref(null)
const dom_manage = ref(null)
const dom_panel = ref(null)

// 显示哪些榜单：null 只出现在「配置还没读完」这一瞬（先按全部渲染，避免闪一屏空表）。
// 读完配置后一定是数组 —— 默认值也是数组，见 watch(source) 里的 defaultIds。
const visibleIds = ref(null)
// 全部音源的选择结果，写回时整份覆盖，避免只写当前源把别家的选择抹掉。
// 用 shallowRef：深层 ref 会把里面每个数组包成响应式 Proxy，写回配置时一路带进 IPC
const savedMap = shallowRef({})
const panelOpen = ref(false)
// 没有榜单目录的音源（如「聚合搜索」）：说清楚原因，而不是留空栏
const noBoardsReason = ref('')
// 从聚合跳回来的一句说明（几条榜单照常显示，只是解释刚才为什么被换源）
const noticeText = ref('')

// 必须返回「新数组」：visibleIds 为 null 时如果直接返回 list 本身，
// computed 的引用永远不变，watch(visibleList) 就再也不触发 —— 切源后不补选榜首、
// 隐藏当前榜单后不换榜，全都静默失效（列表变了，但「值」看着没变）
const visibleList = computed(() => {
  const ids = visibleIds.value
  return ids === null ? [...list] : list.filter(item => ids.includes(item.id))
})

const handleToggleList = (id) => {
  void router.replace({
    path: route.path,
    query: {
      source: props.source,
      boardId: id,
    },
  })
}

const {
  menus,
  menuLocation,
  isShowMenu,
  showMenu,
  menuClick,
} = useMenu({ emit, list })

const handleRigthClick = (event, index) => {
  rightClickItemIndex.value = index
  showMenu(event, index)
}
const handleMenuClick = (action) => {
  if (rightClickItemIndex.value < 0) return
  // 右键菜单按的可能是「可见列表」的下标，但菜单要操作的是完整列表里的那一项：
  // 用户隐藏过几个榜单后，两个下标就对不上了，直接传会把别的榜单播出来
  const item = visibleList.value[rightClickItemIndex.value]
  rightClickItemIndex.value = -1
  if (!item) return
  const index = list.findIndex(board => board.id === item.id)
  if (index < 0) return
  menuClick(action, index, props.source)
}

// 榜单改成横向单行后会有截断：需要知道「还藏着东西」才给两端渐隐提示
const canScroll = ref(false)
const atEnd = ref(false)
const updateOverflow = () => {
  const el = dom_lists_list.value
  if (!el) return
  canScroll.value = el.scrollWidth > el.clientWidth + 1
  // 滚到末尾就撤掉右端渐隐：否则最后几个榜单会一直压在半透明里，
  // 看着像「还没加载完」，而不是「已经到头了」
  atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
}
// 竖滚轮 → 横滚：鼠标没有横向滚轮时这是唯一不别扭的滚法
const handleWheel = (event) => {
  const el = dom_lists_list.value
  if (!el || el.scrollWidth <= el.clientWidth + 1) return
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
  el.scrollLeft += event.deltaY
  event.preventDefault()
}
// 换音源后第一个榜单会被选中，它可能在视野外
const ensureActiveVisible = () => {
  const el = dom_lists_list.value
  const active = el?.querySelector('[aria-current="true"]')
  if (!el || !active) return
  const left = active.offsetLeft
  const right = left + active.offsetWidth
  if (left < el.scrollLeft) el.scrollLeft = Math.max(0, left - 10)
  else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth + 10
}

const isVisible = (id) => visibleIds.value === null || visibleIds.value.includes(id)
const currentIds = () => visibleList.value.map(item => item.id)
const isLastVisible = (id) => isVisible(id) && currentIds().length <= 1

// 配置是用户可改的 JSON，旧版本可能留下非数组值（null / 对象 / 字符串）。
// 直接 [...value] 会在点击事件里抛 TypeError，Vue 的 patch 随之中断 —— 面板外框还在，
// 里面却整块空掉。读配置时统一归一化，脏值当「没存过」处理。
const normalizeIds = (value) => Array.isArray(value) ? value.filter(id => typeof id === 'string') : null

const persist = (ids) => {
  // 不用 delete 动态键（eslint no-dynamic-delete）：先复制出「除当前源以外」的配置，再按需写回
  const map = {}
  for (const [key, value] of Object.entries(savedMap.value)) {
    if (key === props.source) continue
    // 逐个复制成新数组：配置最终要跨 IPC，不能夹带任何被代理过的引用
    const ids2 = normalizeIds(value)
    if (ids2) map[key] = [...ids2]
  }
  map[props.source] = [...ids]
  savedMap.value = map
  visibleIds.value = [...ids]
  // 保存失败是后台的事，不该冒泡成 unhandledrejection 把整块面板带崩
  void setLeaderboardSetting({ visibleBoards: map }).catch((err) => {
    console.warn('[leaderboard] 保存榜单显示设置失败', err)
  })
}
const toggle = (id) => {
  // 一个都不留会把整页变成空表，且没有任何地方能再把它打开
  if (isLastVisible(id)) return
  const ids = currentIds()
  const next = ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]
  // 按原始榜单顺序落库：取消再勾回来不会跑到队尾
  persist(list.filter(item => next.includes(item.id)).map(item => item.id))
}
// 全选就是真的全选（含默认藏起来的那批）：用户点了「全选」还要自己找漏的，那不叫全选
const showAll = () => { persist(list.map(item => item.id)) }
const onlyCurrent = () => {
  const id = list.some(item => item.id === props.boardId) ? props.boardId : currentIds()[0]
  if (id) persist([id])
}

// 「聚合」在榜单页点了以后只改搜索用的源、不改榜单 source，
// 所以不能挂在 watch(source) 里读 boardNotice（那一次 source 没变），单独盯这个 ref
watch(boardNotice, (value) => {
  if (value) noticeText.value = value
  boardNotice.value = ''
}, { immediate: true })

const togglePanel = () => { panelOpen.value = !panelOpen.value }
const handleDocDown = (event) => {
  if (dom_panel.value?.contains(event.target) || dom_manage.value?.contains(event.target)) return
  panelOpen.value = false
}
const handleDocKey = (event) => {
  if (event.key === 'Escape') panelOpen.value = false
}
watch(panelOpen, (open) => {
  if (open) {
    document.addEventListener('mousedown', handleDocDown, true)
    document.addEventListener('keydown', handleDocKey)
  } else {
    document.removeEventListener('mousedown', handleDocDown, true)
    document.removeEventListener('keydown', handleDocKey)
  }
})

watch(() => props.source, async(source) => {
  // 先按「全部显示」渲染，读完配置再收紧 —— 反过来的话会先闪一屏空表
  visibleIds.value = null
  // 两个变量分开：boardList 一旦是 const，eslint 的 require-atomic-updates 不会再把它当成
  // 「await 之后被写回的旧值」（这个 watch 是 async 的，同一源快速切两次会并发进来）
  const cached = boards[source]
  const boardList = cached ?? await getBoardsList(source)
  // P15：像「聚合搜索」这种没有榜单目录的音源，getBoardsList 返回 null。
  // 这里要说清楚为什么空，不能 markRaw(undefined) 抛异常把整页盖成报错浮层，
  // 也不能静默留一条空横栏让用户以为加载失败。
  if (boardList == null || !Array.isArray(boardList.list)) {
    list.splice(0, list.length)
    visibleIds.value = null
    noBoardsReason.value = t('leaderboard__no_boards_for_source')
    return
  }
  noBoardsReason.value = ''
  if (cached == null) setBoard(boardList, source)
  const setting = await getLeaderboardSetting()
  // 同上：先把磁盘上的脏值洗掉再进界面状态，避免下一次点击时被它炸掉
  const boardMap = {}
  for (const [key, value] of Object.entries(setting.visibleBoards ?? {})) {
    const ids = normalizeIds(value)
    if (ids) boardMap[key] = [...ids]
  }
  savedMap.value = boardMap
  // 榜单目录本身会变（上游增删榜单）：存过的 id 里已经不存在的直接丢掉
  const saved = boardMap[source]
  const valid = Array.isArray(saved) ? saved.filter(id => boardList.list.some(item => item.id === id)) : []
  // 默认藏起来的那批排到最后：它们不在默认勾选里，排在前面等于让用户先读到一堆不显示的项
  const ordered = [...boardList.list].sort((a, b) => (isDefaultHidden(a.id) ? 1 : 0) - (isDefaultHidden(b.id) ? 1 : 0))
  list.splice(0, list.length, ...ordered)
  // 没存过配置的用户：除默认隐藏项外全勾上
  visibleIds.value = valid.length
    ? valid
    : ordered.filter(item => !isDefaultHidden(item.id)).map(item => item.id)
}, {
  immediate: true,
})
// 榜首必须有选中项：切音源只带 source 不带 boardId（URL 里的 boardId 会空），
// 同一个源再来一次 watch(source) 不触发，于是整条榜单栏没有任何一项高亮、表格也不加载。
// 补选只能挂在「列表真的变了」这个点上，挂在 watch(source) 里会漏（列表来自缓存时那一次不会再走）。
watch([visibleList, () => props.boardId], ([visibleBoards, boardId]) => {
  // 包括「当前选中的榜单被用户隐藏了」：那种 id 在可见列表里根本不存在
  if (visibleBoards.length && !visibleBoards.some(item => item.id === boardId)) {
    handleToggleList(visibleBoards[0].id)
    return
  }
  void nextTick(() => {
    updateOverflow()
    ensureActiveVisible()
  })
}, { immediate: true })

onMounted(() => {
  window.addEventListener('resize', updateOverflow)
  void nextTick(updateOverflow)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateOverflow)
  document.removeEventListener('mousedown', handleDocDown, true)
  document.removeEventListener('keydown', handleDocKey)
})

defineExpose({ hideMenu: handleMenuClick })

</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

// 榜单行 + 右端的「显示榜单」按钮：横滚只发生在 ul 里，按钮固定不动
.bar {
  position: relative;
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  border-bottom: var(--color-list-header-border-bottom);
}

.noBoards {
  // 必须 flex:none：榜单 ul 是 flex:auto，会把它挤成竖排一串字
  flex: none;
  max-width: 240px;
  margin: 0;
  padding: @space-1 @space-2;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  line-height: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.listsContent {
  position: relative;
  flex: auto;
  min-width: 0;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-1;
  // 不写 width:100%：reset 里不是 border-box，100% 会把 20px 的左右内边距加出去变成横向溢出
  padding: @space-15 @space-15 @space-15 @space-25;
  overflow-x: auto;
  overflow-y: hidden;
  // 26px 高的胶囊下面挂一条 6px 的滑块很脏；滚轮横滚 + 截断提示已经够用
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }

  // 两端渐隐：只在真的还有内容藏着时出现，避免最后一个胶囊被硬切一半。
  // 右侧默认 36px（原来 20px）：紧挨着「显示榜单」按钮，20px 只够把文字压暗一半，
  // 看起来像 bug 而不是「还有」；36px 才能让被切的那个胶囊在按钮前真正淡出。
  // 滚到末尾时 --bar-fade-r 归 0，渐隐自动消失，最后一个榜单完整露出。
  &.scrollable {
    mask-image: linear-gradient(to right, transparent 0, #000 12px, #000 calc(100% - var(--bar-fade-r, 36px)), transparent 100%);
  }
}
.listsItem {
  flex: none;
  display: block;
  border: 0;
  height: 26px;
  padding: 0 @space-25;
  border-radius: @radius-control;
  font-size: var(--den-fs-body);
  line-height: 26px;
  white-space: nowrap;
  background-color: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: .2s ease;
  transition-property: color, background-color;

  &:hover:not(.active) {
    background-color: var(--color-hover);
  }
  .mixin-row-focus();
  &.active {
    background-color: var(--color-primary-background);
    color: var(--color-primary-dark-200);
    font-weight: 500;
  }
  &.clicked {
    background-color: var(--color-hover);
  }
}

// 管理入口刻意做得比胶囊轻一档（小一号、带描边）：它是「配置」不是「内容」
.manage {
  flex: none;
  display: flex;
  align-items: center;
  gap: @space-1;
  height: 22px;
  margin: 0 @space-25 0 @space-05;
  padding: 0 @space-2;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast, border-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
    border-color: var(--color-line-strong);
    color: var(--color-font);
  }
}
.manageOpen {
  background-color: var(--color-selected);
  border-color: var(--color-primary-alpha-500);
  color: var(--color-primary-dark-200);
}
.manageIcon {
  flex: none;
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
}

.panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 10px;
  z-index: 6;
  display: flex;
  flex-flow: column nowrap;
  width: 264px;
  max-height: 372px;
  // 窗口矮的时候（比如 518 高）372 会一路顶到窗口下沿：底部几行看着像被裁掉，
  // 其实是整个面板被窗口边压住了、滚也滚不出来。这里按可视高度收一档，留出呼吸空间
  @media (max-height: 600px) {
    max-height: calc(100vh - 200px);
  }
  background-color: var(--color-raised);
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  box-shadow: @elevation-2;
  // 必须是 clip 而不是 hidden：hidden 仍是可编程滚动的容器。勾选列表底部的项时，
  // 隐藏 input 的聚焦会把「最近的可滚动祖先」滚到底，面板 header / 操作行被推出去，
  // 只剩一张空白卡片（外框还在、里面全空）。clip 彻底禁止面板自身滚动，
  // 滚动只发生在下面的 .panelList 里。
  overflow: clip;
}
.panelHead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: @space-2;
  padding: @space-25 @space-3 @space-15;
}
.panelTitle {
  font-size: var(--den-fs-body);
  font-weight: 600;
  color: var(--color-font);
}
.panelCount {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
  .mixin-tabular-readout();
}
.panelActions {
  display: flex;
  gap: @space-15;
  padding: 0 @space-3 @space-2;
  border-bottom: 1px solid var(--color-line);
}
.panelBtn {
  height: 22px;
  padding: 0 @space-2;
  border: 1px solid var(--color-line);
  border-radius: @radius-sm;
  background-color: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  &:hover:not(:disabled) {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
  &:disabled {
    opacity: .45;
    cursor: default;
  }
}
// 榜单目录还没到 / 切源瞬间的空档：留一句「加载中」，别让整块面板白成一片
.panelEmpty {
  flex: 1 1 auto;
  min-height: 96px;
  margin: 0;
  padding: @space-4 @space-3;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  line-height: 18px;
  text-align: center;
}
.panelList {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  // 滚到底时最后一行要离边框有一点距离，否则「腾讯音乐人原创榜」看着像被切掉半行；
  // 右侧 6px 是给滚动条留位，不然「当前」小标签会被压在后一项的滚动条底下
  padding: @space-1 @space-15 @space-2 @space-1;
  // 列表滚到底以后继续滚滚轮不该带动下面的歌曲表格
  overscroll-behavior: contain;
}
.panelItem {
  // 行高 28 是触控下限的一半，但列表有 40+ 项，再高就要滚三屏
  line-height: 1;
}
.check {
  // 隐藏的 1px input 是 position:absolute；label 不定位时，它的包含块会一路找到 .panel，
  // 聚焦滚动就会滚面板而不是列表。这里让 label 成为包含块，滚动范围收在列表内。
  position: relative;
  display: flex;
  align-items: center;
  gap: @space-2;
  height: 28px;
  padding: 0 @space-2;
  border-radius: @radius-control;
  font-size: var(--den-fs-body);
  color: var(--color-font);
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
}
.checkDisabled {
  cursor: default;
  opacity: .55;

  &:hover {
    background-color: transparent;
  }
}
.checkInput {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
.checkBox {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border: 1px solid var(--color-line-strong);
  border-radius: 3px;
  color: #fff;
  transition: background-color @transition-fast, border-color @transition-fast;

  svg {
    width: 10px;
    height: 10px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0;
    transition: opacity @transition-fast;
  }
}
// 勾选态靠 :checked 兄弟选择器驱动，不用额外状态位
.checkInput:checked + .checkBox {
  background-color: var(--color-primary);
  border-color: var(--color-primary);

  svg {
    opacity: 1;
  }
}
.checkInput:focus-visible + .checkBox {
  box-shadow: 0 0 0 2px var(--color-primary-alpha-700);
}
.checkName {
  flex: auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.checkNow {
  flex: none;
  padding: 0 5px;
  border-radius: @radius-sm;
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-label); // 徽标文字，跟随密度 label 档
  line-height: 16px;
}

</style>
