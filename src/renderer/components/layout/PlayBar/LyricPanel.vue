<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <!-- 必须 teleport：#player 上有 contain: strict，面板放在里面会被裁成播放条那块 66 高的盒子 -->
  <teleport to="#root">
    <transition name="lx-panel">
      <div
        v-if="show"
        ref="dom_panel"
        :class="$style.panel"
        :style="panelStyle"
        role="dialog"
        :aria-label="$t('player__lyric_region')"
        :data-p19-offset="offsetTotal"
        data-p19="lyric-panel"
        @keydown="handleKeydown"
      >
        <div :class="$style.sentinel" tabindex="0" @focus="focusLast" />

        <!-- ① 桌面歌词：左两行说明 + 右「锁定 / 开关」 -->
        <div :class="$style.group" data-p19-group="desktop-lyric">
          <div :class="$style.row">
            <div :class="$style.label">{{ $t('player__desktop_lyric') }}</div>
            <div :class="$style.right">
              <button
                type="button"
                :class="[$style.lockBtn, { [$style.lockOn]: isLock }]"
                :aria-label="$t('lyric_panel__desktop_lock')"
                :aria-pressed="isLock ? 'true' : 'false'"
                data-p19="lock"
                @click="toggleLock"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
                  <path v-if="isLock" d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                  <path v-else d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-.9" />
                </svg>
              </button>
              <switch-control
                :model-value="!!appSetting['desktopLyric.enable']"
                :aria-label="$t('player__desktop_lyric')"
                @update:model-value="setDesktopLyric"
              />
            </div>
          </div>
        </div>


        <!-- ② 字号：−/数值/＋/重置 -->
        <div :class="$style.group" data-p19-group="font">
          <div :class="$style.row">
            <div :class="$style.label">{{ $t('lyric_panel__font_size') }}</div>
            <div :class="$style.right">
              <button
                type="button"
                :class="$style.stepBtn"
                :aria-label="$t('lyric_menu__size_dec')"
                data-p19="font-dec"
                @click="fontSizeDown(5)"
                @contextmenu.prevent="fontSizeDown(1)"
              >−</button>
              <span :class="$style.value" data-p19="font-value">{{ appSetting['playDetail.style.fontSize'] }}%</span>
              <button
                type="button"
                :class="$style.stepBtn"
                :aria-label="$t('lyric_menu__size_add')"
                data-p19="font-inc"
                @click="fontSizeUp(5)"
                @contextmenu.prevent="fontSizeUp(1)"
              >＋</button>
              <button
                type="button"
                :class="$style.textBtn"
                :disabled="appSetting['playDetail.style.fontSize'] === 100"
                @click="fontSizeReset"
              >{{ $t('lyric_menu__size_reset') }}</button>
            </div>
          </div>
        </div>


        <!-- ③ 对齐：三分段（居左 / 居中 / 居右）——设置页里这两项原来是被注释掉的 -->
        <div :class="$style.group" data-p19-group="align">
          <div :class="$style.row">
            <div :class="$style.label">{{ $t('lyric_menu__align') }}</div>
            <div :class="$style.segmented" role="group" :aria-label="$t('lyric_menu__align')">
              <button
                v-for="item in aligns"
                :key="item.value"
                type="button"
                :class="[$style.segment, { [$style.segmentOn]: appSetting['playDetail.style.align'] === item.value }]"
                :aria-pressed="appSetting['playDetail.style.align'] === item.value ? 'true' : 'false'"
                :data-p19="'align-' + item.value"
                @click="setAlign(item.value)"
              >{{ $t(item.label) }}</button>
            </div>
          </div>
        </div>


        <!-- ④ 歌词内容：四个全局开关，缺源只在格内标注、不改真值 -->
        <div :class="$style.group" data-p19-group="display">
          <div :class="$style.grid">
            <div v-for="item in displays" :key="item.key" :class="$style.cell">
              <span :class="$style.cellLabel">{{ $t(item.label) }}</span>
              <span
                v-if="missingOf(item)"
                :class="$style.mark"
                aria-hidden="true"
                :data-p19="'missing-' + item.short"
              >{{ $t('player__lyric_source_none') }}</span>
              <switch-control
                :model-value="!!appSetting[item.key]"
                :aria-label="$t(item.label)"
                :aria-description="missingOf(item) ? $t(item.label) + ' ' + $t('player__lyric_source_none') : null"
                :data-p19="'toggle-' + item.short"
                @update:model-value="setDisplay(item, $event)"
              />
            </div>
          </div>
        </div>

        <!-- ⑤ 时间偏移：只动运行时（core/lyric 的 setLyricOffset），不写回歌词文件 -->
        <!-- ④ 时间偏移：只动运行时（core/lyric 的 setLyricOffset），不写回歌词文件（对比 LyricMenu） -->
        <div :class="$style.group" data-p19-group="offset">
          <div :class="$style.row">
            <div :class="$style.label" data-p19="offset-label">
              {{ $t('lyric_menu__offset', { offset: (offsetTotal > 0 ? '+' : '') + offsetTotal }) }}
            </div>
            <button
              type="button"
              :class="$style.textBtn"
              :disabled="!hasMusic || offsetTotal === 0"
              data-p19="offset-reset"
              @click="offsetReset"
            >{{ $t('lyric_menu__offset_reset') }}</button>
          </div>
          <div :class="[$style.row, $style.offsetRow]">
            <button
              v-for="item in offsetSteps"
              :key="item.delta"
              type="button"
              :class="[$style.offsetBtn, { [$style.disabled]: !hasMusic }]"
              :aria-disabled="hasMusic ? null : 'true'"
              :aria-label="item.label ? $t(item.label) : null"
              :data-p19="'offset' + (item.delta > 0 ? '+':'-') + Math.abs(item.delta)"
              @click="stepOffset(item.delta)"
            >{{ item.delta > 0 ? '+' : '−' }}{{ Math.abs(item.delta) }}</button>
          </div>
        </div>


        <!-- ⑥ 底部：全宽「打开播放界面」 -->
        <button
          type="button"
          :class="[$style.primaryBtn, $style.footer, { [$style.disabled]: !hasMusic }]"
          :aria-disabled="hasMusic ? null : 'true'"
          data-p19="open-detail"
          data-p19-group="footer"
          @click="openDetail"
        >{{ $t('player__show_detail') }}</button>

        <div :class="$style.sentinel" tabindex="0" @focus="focusFirst" />
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from '@common/utils/vueTools'
import { appSetting, setPlayDetailLyricAlign, setPlayDetailLyricFont, setLockDesktopLyric, setVisibleDesktopLyric, updateSetting } from '@renderer/store/setting'
import { lyric } from '@renderer/store/player/lyric'
import { isShowPlayerDetail, musicInfo, playMusicInfo } from '@renderer/store/player/state'
import { setShowPlayerDetail } from '@renderer/store/player/action'
import { setLyricOffset } from '@renderer/core/lyric'
import SwitchControl from './SwitchControl.vue'

const props = defineProps({
  show: Boolean,
  // 触发按钮（LRC）：Esc 关闭后焦点必须回到它，否则焦点掉到 body，键盘用户就丢了锚点
  triggerEl: {
    type: Object,
    default: null,
  },
  // P42：歌词文字键与 LRC 图标键共用同一份面板。它是第二触发源——
  // 点它不算「点面板外部」，否则 document 捕获阶段先关、按钮 toggle 又开，
  // 用户连点两下关不掉（焦点回退仍回 triggerEl，保持 P19 的锚点语义）。
  extraTriggerEl: {
    type: Object,
    default: null,
  },
})
const emit = defineEmits(['update:show'])

const dom_panel = ref(null)
// 位置由触发按钮现算（右沿对齐按钮右沿、底边离按钮顶 8）。
// 不写 `right:14px`：那会让面板落在窗口右沿，与 LRC 按钮隔 137px，
// 用户建立不了「从这里弹出」的关联；也不写 calc(var(--frame-pad)...)，
// 引用了不存在的变量会让整条声明失效、面板跑到窗口顶部。
const panelStyle = ref({ left: '0px', top: '0px', visibility: 'hidden' })
const measure = () => {
  const btn = props.triggerEl
  const el = dom_panel.value
  if (!btn || !el) return
  const br = btn.getBoundingClientRect()
  const w = el.offsetWidth || 320
  const h = el.offsetHeight || 318
  const left = Math.max(8, Math.min(br.right - w, window.innerWidth - 8 - w))
  const top = Math.max(8, br.top - 8 - h)
  panelStyle.value = { left: left + 'px', top: top + 'px', visibility: 'visible' }
}

const hasMusic = computed(() => !!playMusicInfo.musicInfo)
// 缺源标记只在「真的能下结论」时出现：
// ① 无歌 / ② 歌词还没解析出来（加载中或失败）都算「未知」，不能说「无」；
// ③ 开关关着时不提示（用户没在看这一路）；④ 只有打开且本首确实没有才标。
// 面板挂出时歌词还在路上，几秒后会自己冒出来，所以这是响应式的，不是一次性判断。
const isLyricReady = computed(() => lyric.lines.length > 0)
const missingOf = (item) => {
  if (!hasMusic.value || !isLyricReady.value) return false
  if (!appSetting[item.key]) return false
  if (item.short === 'zoom') return false
  const src = item.short === 'translation' ? musicInfo.tlrc : item.short === 'roma' ? musicInfo.rlrc : musicInfo.lxlrc
  return !src
}
const isLock = computed(() => !!appSetting['desktopLyric.isLock'])
// 面板显示的是「运行时生效的总偏移」= 文件里的 [offset:] + 面板调出来的临时偏移。
// 只读 lyric.offset 会永远显示文件值（面板调完也不动），看起来像没生效
const offsetTotal = computed(() => lyric.offset + lyric.tempOffset)

const aligns = [
  { value: 'left', label: 'lyric_menu__align_left' },
  { value: 'center', label: 'lyric_menu__align_center' },
  { value: 'right', label: 'lyric_menu__align_right' },
]

const offsetSteps = [
  { delta: -100, label: 'lyric_menu__offset_dec_100' },
  { delta: -10, label: 'lyric_menu__offset_dec_10' },
  { delta: 10, label: 'lyric_menu__offset_add_10' },
  { delta: 100, label: 'lyric_menu__offset_add_100' },
]

const displays = [
  { key: 'player.isShowLyricTranslation', label: 'lyric_panel__translation', short: 'translation' },
  { key: 'player.isShowLyricRoma', label: 'lyric_panel__roma', short: 'roma' },
  { key: 'player.isPlayLxlrc', label: 'lyric_panel__karaoke', short: 'karaoke' },
  { key: 'playDetail.isZoomActiveLrc', label: 'lyric_panel__zoom', short: 'zoom' },
]

const close = (restoreFocus = false) => {
  emit('update:show', false)
  if (!restoreFocus) return
  void nextTick(() => {
    props.triggerEl?.focus?.()
  })
}

const setDesktopLyric = (enabled) => {
  setVisibleDesktopLyric(enabled)
}
const toggleLock = () => {
  setLockDesktopLyric(!isLock.value)
}

const fontSizeUp = (step) => {
  if (appSetting['playDetail.style.fontSize'] >= 200) return
  setPlayDetailLyricFont(Math.min(appSetting['playDetail.style.fontSize'] + step, 200))
}
const fontSizeDown = (step) => {
  if (appSetting['playDetail.style.fontSize'] <= 70) return
  setPlayDetailLyricFont(Math.max(appSetting['playDetail.style.fontSize'] - step, 70))
}
const fontSizeReset = () => {
  setPlayDetailLyricFont(100)
}

const setAlign = (val) => {
  if (appSetting['playDetail.style.align'] === val) return
  setPlayDetailLyricAlign(val)
}

// setLyricOffset 的语义是「绝对值」：它内部算 tempOffset = 入参 - lyric.offset。
// 所以累加要在外面做，调用时传总偏移；±5000ms 之外没有意义，夹住防止一直点
const applyOffset = (total) => {
  const next = Math.max(-5000, Math.min(5000, total))
  setLyricOffset(next)
}
const stepOffset = (delta) => {
  if (!hasMusic.value) return
  applyOffset(offsetTotal.value + delta)
}
const offsetReset = () => {
  if (!hasMusic.value) return
  applyOffset(0)
}

// 前三个开关（翻译 / 罗马音 / 逐字）改的是「怎么解析歌词」，重新解析才会立刻看到效果。
// 这里**不能**在 updateSetting 之后同步调 setLyric()：updateSetting 只发 IPC（store/setting.ts），
// 本地 appSetting 要等主进程广播 settingChanged 才回写，同步调会拿旧值解析一遍、还把运行时偏移清掉。
// core/useApp/usePlayer/useLyric.ts 已经 watch 了这四个键 → 值一到就 setLyric()，这才是「立即重解析」。
const setDisplay = (item, val) => {
  updateSetting({ [item.key]: val })
}

const openDetail = () => {
  if (!hasMusic.value) return
  close()
  setShowPlayerDetail(true)
}

// ---- 焦点闭环 ----
const focusables = () => {
  const list = dom_panel.value?.querySelectorAll('button:not([disabled])')
  return list === undefined ? [] : [...list]
}
const focusFirst = () => {
  ;(focusables()[0] ?? dom_panel.value)?.focus()
}
// 打开时落在第一个「开关」（桌面歌词）上，而不是第一个可聚焦元素（那是锁定按钮）：
// 用户按 LRC 进来是为了调歌词，先落在开关上可以直接空格切
const focusFirstSwitch = () => {
  ;(dom_panel.value?.querySelector('[role="switch"]') ?? focusables()[0] ?? dom_panel.value)?.focus()
}
const focusLast = () => {
  const list = focusables()
  ;(list[list.length - 1] ?? dom_panel.value)?.focus()
}

const handleKeydown = (event) => {
  if (event.key === 'Tab') {
    const list = focusables()
    if (list.length === 0) return
    const first = list[0]
    const last = list[list.length - 1]
    const active = document.activeElement
    if (!dom_panel.value?.contains(active)) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
      return
    }
    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }
}

// Esc 挂在 document 上：焦点在面板里任何一个按钮上都要能关，
// 而且必须先于底座的全局 Esc（useEventListener）把事件吃掉，否则会连带把播放详情/全屏关掉
const handleDocumentKeydown = (event) => {
  if (event.key !== 'Escape' || event.lx_handled) return
  if (!props.show) return
  event.lx_handled = true
  event.preventDefault()
  close(true)
}
// 点外部（含播放条其它按钮）不算「取消」，不回收焦点
const handleDocumentClick = (event) => {
  if (!props.show) return
  if (dom_panel.value?.contains(event.target)) return
  if (props.triggerEl?.contains?.(event.target)) return
  if (props.extraTriggerEl?.contains?.(event.target)) return
  close()
}

onMounted(() => {
  document.addEventListener('keydown', handleDocumentKeydown)
  document.addEventListener('click', handleDocumentClick, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleDocumentKeydown)
  document.removeEventListener('click', handleDocumentClick, true)
})

// 打开：焦点落到第一个开关（桌面歌词）。播放详情层是全屏覆盖，两者不能同时开
// focus 不能在 nextTick 里落一次就算：面板挂在 teleport + <transition> 里，
// 点击 LRC 键时浏览器原生的 mousedown focus 会在 microtask 之后把焦点抢回按钮，
// 结果焦点停在 LRC 键上、面板的 @keydown 圈焦收不到事件 → Tab 一路逃出面板。
// 延迟一帧 + 校验重试，直到焦点真的进面板（或重试耗尽），横竖都能落稳。
const focusIntoPanel = (tries = 4) => {
  focusFirstSwitch()
  if (tries > 0 && !dom_panel.value?.contains(document.activeElement)) {
    setTimeout(() => { focusIntoPanel(tries - 1) }, 40)
  }
}
watch(() => props.show, (val) => {
  if (!val) return
  if (isShowPlayerDetail.value) {
    setShowPlayerDetail(false)
  }
  void nextTick(() => {
    measure()
    setTimeout(() => { focusIntoPanel() }, 0)
  })
})
watch(isShowPlayerDetail, (val) => {
  if (val && props.show) close()
})

defineExpose({ focus: focusFirstSwitch })
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* z-index 9 < 播放详情层 10：面板永远不该盖住详情层。
   定位用 fixed：面板的父级是 #root，但播放条是 contain:strict，
   任何相对播放条的定位都会被裁掉，只能挂窗口坐标 */
.panel {
  position: fixed;
  /* left/top 由 measure() 现算，贴 LRC 按钮右沿、底边离按钮顶 8（见 script 注释） */
  left: 0;
  top: 0;
  z-index: 9;
  box-sizing: border-box;
  width: 320px;
  /* 竖排 gap 10 一步到位：组间距、footer 前的呼吸都走它，不再用逐条 .line 撑高 */
  display: flex;
  flex-flow: column nowrap;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  background-color: var(--color-content-background);
  box-shadow: @elevation-2;
  font-size: var(--den-fs-body);
  color: var(--color-font);

  * {
    box-sizing: border-box;
  }
}

.group {
  display: flex;
  flex-flow: column nowrap;
  gap: 6px;
}

.row {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 28px;
}

.label {
  font-size: var(--den-fs-body);
  color: var(--color-font);
  white-space: nowrap;
}

.right {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: 8px;
}

/* 组间分隔：1px 线，最后一组（打开播放界面按钮）上方也画一条，
   它被 .line 与 .group 的 12 间距夹住，读起来是「页脚」而不是第七组 */
/* ---- 开关 / 锁定 ---- */
.lockBtn {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: @radius-sm;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: color @transition-fast;

  &::before {
    content: '';
    position: absolute;
    inset: -5px;
  }

  &:hover {
    color: var(--color-font);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 3px;
  }
}

.lockOn {
  color: var(--color-primary-dark-200);
}

/* ---- 字号步进 / 文字按钮 ---- */
.stepBtn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  color: var(--color-font);
  font-size: var(--den-fs-head);
  line-height: 1;
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:active {
    transform: scale(.96);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
}

/* 数值槽 48 居中：两边按 −/＋ 时数字不左右跳 */
.value {
  width: 48px;
  text-align: center;
  font-size: var(--den-fs-body);
  font-variant-numeric: tabular-nums;
  color: var(--color-font);
}

.textBtn {
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-body);
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
  &:disabled {
    color: var(--color-font-label);
    opacity: .5;
    cursor: default;
    background: transparent;
  }
}

/* ---- 对齐三分段 ---- */
.segmented {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  /* LRC 面板是冻结的 320×322 浮层：这里故意不读 --den-bar-ctrl-h，
     否则宽松档会把行高从 28 顶到 30，六组高度序列和面板几何一起漂移 */
  height: 26px;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  overflow: hidden;
}

.segment {
  flex: none;
  min-width: 52px;
  padding: 0 8px;
  border: none;
  border-right: 1px solid var(--color-line);
  background: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  &:last-child {
    border-right: none;
  }
  &:hover:not(.segmentOn) {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: -2px;
  }
}

.segmentOn {
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
}

/* ---- 偏移步进 ---- */
.offsetRow {
  gap: 6px;
  justify-content: stretch;
}

.offsetBtn {
  flex: 1 1 0;
  height: 28px;
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  color: var(--color-font);
  font-size: var(--den-fs-body);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:active {
    transform: scale(.97);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
}

/* ---- 显示 2×2 ---- */
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 8px;
  row-gap: 8px;
}

.cell {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 28px;
}

.cellLabel {
  font-size: var(--den-fs-body);
  color: var(--color-font);
  .mixin-ellipsis-1();
}

/* 缺源标记：12px 次要色、不改 opacity、数字用等宽（中文「无」也占稳定宽度） */
.mark {
  flex: none;
  font-size: var(--den-fs-body);
  font-variant-numeric: tabular-nums;
  color: var(--color-font-label);
  white-space: nowrap;
}

/* ---- 页脚主按钮 ---- */
.primaryBtn {
  width: 100%;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: @radius-control;
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-body);
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:active {
    transform: scale(.98);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 2px;
  }
}

.disabled {
  opacity: .45;
  cursor: not-allowed;

  &:hover {
    background-color: var(--color-raised);
  }
  &:active {
    transform: none;
  }
}

.primaryBtn.disabled:hover {
  background-color: var(--color-selected);
}

/* 页脚：40 高整行，上沿一条 1px 线（唯一的线；组间靠 gap 10 分层） */
.primaryBtn.footer {
  height: 40px;
  border-top: 1px solid var(--color-line);
  border-radius: 0 0 @radius-control @radius-control;
}

/* 焦点哨兵：Tab 从最后一项再往前就落在这里，@focus 把焦点甩回首项。
   必须 absolute 脱出 flex 流：留在流里时每个哨兵 1px + 10px 的 flex gap，
   两个就把面板从规格的 321 撑到 344；opacity:0 + 零尺寸仍可 Tab 命中。 */
.sentinel {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  outline: none;
  pointer-events: none;
}

/* 开合：从播放条右上角长出来（transform-origin 贴右下） */
:global(.lx-panel-enter-active),
:global(.lx-panel-leave-active) {
  transition: opacity @transition-fast, transform @transition-fast;
}
:global(.lx-panel-enter-from),
:global(.lx-panel-leave-to) {
  opacity: 0;
  transform: translateY(6px) scale(.98);
}
</style>
