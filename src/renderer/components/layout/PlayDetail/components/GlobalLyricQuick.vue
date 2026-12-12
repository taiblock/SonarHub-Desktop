<!-- P41：播放详情页内的「全局歌词」快捷面板。
     桌面歌词窗 / 设置页 / 顶栏 / 托盘 / 热键早已读写同一份 setting；这里只补一个就地入口，
     不新建状态、不复制设置页组件。浮层挂 #root：详情页 contain:strict，挂层内会被裁掉。 -->
<template>
  <teleport to="#root">
    <transition name="lx-panel">
      <div
        v-if="show"
        ref="dom_panel"
        :class="$style.panel"
        :style="panelStyle"
        role="dialog"
        :aria-label="t('player__global_lyric_settings')"
        data-p41="global-panel"
        @keydown="handleKeydown"
      >
        <div :class="$style.sentinel" tabindex="0" @focus="focusLast" />

        <div :class="$style.head">
          <div :class="$style.headText">
            <div :class="$style.title">{{ t('player__global_lyric') }}</div>
            <div :class="$style.hint">{{ t('lyric_panel__global_hint') }}</div>
          </div>
          <switch-control
            :model-value="val('desktopLyric.enable')"
            :aria-label="t('player__global_lyric')"
            data-p41="enable"
            @update:model-value="setEnable"
          />
        </div>

        <div :class="$style.group">
          <div :class="$style.row">
            <span :class="$style.label">{{ t('lyric_panel__desktop_lock') }}</span>
            <button
              type="button"
              :class="[$style.iconBtn, { [$style.iconOn]: val('desktopLyric.isLock') }]"
              :aria-label="t('lyric_panel__desktop_lock')"
              :aria-pressed="val('desktopLyric.isLock') ? 'true' : 'false'"
              :title="t('lyric_panel__desktop_lock')"
              data-p41="lock"
              @click="toggleLock"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
                <path v-if="val('desktopLyric.isLock')" d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                <path v-else d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-.9" />
              </svg>
            </button>
          </div>
          <div :class="$style.row">
            <span :class="$style.label">{{ t('lyric_panel__above_all') }}</span>
            <switch-control
              :model-value="val('desktopLyric.isAlwaysOnTop')"
              :aria-label="t('lyric_panel__above_all')"
              data-p41="ontop"
              @update:model-value="patch('desktopLyric.isAlwaysOnTop', $event)"
            />
          </div>
          <div :class="$style.row">
            <span :class="$style.label">{{ t('setting__desktop_lyric_hover_hide') }}</span>
            <switch-control
              :model-value="val('desktopLyric.isHoverHide')"
              :aria-label="t('setting__desktop_lyric_hover_hide')"
              data-p41="hover"
              @update:model-value="patch('desktopLyric.isHoverHide', $event)"
            />
          </div>
        </div>

        <div :class="$style.group">
          <div :class="$style.row">
            <span :class="$style.label">{{ t('lyric_panel__font_size') }}</span>
            <div :class="$style.stepper">
              <button
                type="button"
                :class="$style.stepBtn"
                :aria-label="t('desktop_lyric__font_decrease')"
                :disabled="val('desktopLyric.style.fontSize') <= 10"
                data-p41="font-dec"
                @click="step('desktopLyric.style.fontSize', -2, 10, 80)"
              >−</button>
              <span :class="$style.value" data-p41="font-value">{{ val('desktopLyric.style.fontSize') }}</span>
              <button
                type="button"
                :class="$style.stepBtn"
                :aria-label="t('desktop_lyric__font_increase')"
                :disabled="val('desktopLyric.style.fontSize') >= 80"
                data-p41="font-inc"
                @click="step('desktopLyric.style.fontSize', 2, 10, 80)"
              >＋</button>
            </div>
          </div>
          <div :class="$style.row">
            <span :class="$style.label">{{ t('lyric_panel__opacity') }}</span>
            <div :class="$style.stepper">
              <button
                type="button"
                :class="$style.stepBtn"
                :aria-label="t('desktop_lyric__opacity_decrease')"
                :disabled="val('desktopLyric.style.opacity') <= 6"
                data-p41="opacity-dec"
                @click="step('desktopLyric.style.opacity', -5, 6, 100)"
              >−</button>
              <span :class="$style.value" data-p41="opacity-value">{{ val('desktopLyric.style.opacity') }}%</span>
              <button
                type="button"
                :class="$style.stepBtn"
                :aria-label="t('desktop_lyric__opacity_increase')"
                :disabled="val('desktopLyric.style.opacity') >= 100"
                data-p41="opacity-inc"
                @click="step('desktopLyric.style.opacity', 5, 6, 100)"
              >＋</button>
            </div>
          </div>
        </div>

        <div :class="$style.group">
          <div :class="$style.row">
            <span :class="$style.label">{{ t('setting__desktop_lyric_align') }}</span>
            <div :class="$style.segmented" role="group" :aria-label="t('setting__desktop_lyric_align')">
              <button
                v-for="item in aligns"
                :key="item.value"
                type="button"
                :class="[$style.segment, { [$style.segmentOn]: val('desktopLyric.style.align') === item.value }]"
                :aria-pressed="val('desktopLyric.style.align') === item.value ? 'true' : 'false'"
                :data-p41="'align-' + item.value"
                @click="patch('desktopLyric.style.align', item.value)"
              >{{ t(item.label) }}</button>
            </div>
          </div>
          <div :class="$style.row">
            <span :class="$style.label">{{ t('setting__desktop_lyric_direction') }}</span>
            <div :class="$style.segmented" role="group" :aria-label="t('setting__desktop_lyric_direction')">
              <button
                v-for="item in directions"
                :key="item.value"
                type="button"
                :class="[$style.segment, { [$style.segmentOn]: val('desktopLyric.direction') === item.value }]"
                :aria-pressed="val('desktopLyric.direction') === item.value ? 'true' : 'false'"
                :data-p41="'direction-' + item.value"
                @click="patch('desktopLyric.direction', item.value)"
              >{{ t(item.label) }}</button>
            </div>
          </div>
        </div>

        <div :class="$style.group">
          <div :class="$style.row">
            <span :class="$style.label">{{ t('lyric_menu__offset', { offset: (offsetTotal > 0 ? '+' : '') + offsetTotal }) }}</span>
            <button
              type="button"
              :class="$style.textBtn"
              :disabled="!hasMusic || offsetTotal === 0"
              data-p41="offset-reset"
              @click="applyOffset(0)"
            >{{ t('lyric_menu__offset_reset') }}</button>
          </div>
          <div :class="[$style.row, $style.offsetRow]">
            <button
              v-for="item in offsetSteps"
              :key="item.delta"
              type="button"
              :class="$style.offsetBtn"
              :disabled="!hasMusic"
              :data-p41="'offset' + (item.delta > 0 ? '+' : '-') + Math.abs(item.delta)"
              @click="applyOffset(offsetTotal + item.delta)"
            >{{ item.delta > 0 ? '+' : '−' }}{{ Math.abs(item.delta) }}</button>
          </div>
        </div>

        <div :class="$style.footer">{{ t('lyric_panel__more_settings') }}</div>
        <div :class="$style.sentinel" tabindex="0" @focus="focusFirst" />
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, setLockDesktopLyric, setVisibleDesktopLyric, updateSetting } from '@renderer/store/setting'
import { lyric } from '@renderer/store/player/lyric'
import { playMusicInfo, isShowPlayerDetail } from '@renderer/store/player/state'
import { setLyricOffset } from '@renderer/core/lyric'
import SwitchControl from '../../PlayBar/SwitchControl.vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  triggerEl: { type: Object, default: null },
})
const emit = defineEmits(['update:show'])
const t = useI18n()

const dom_panel = ref(null)
const panelStyle = ref({ left: '0px', top: '0px', visibility: 'hidden' })
const measure = () => {
  const btn = props.triggerEl
  const el = dom_panel.value
  if (!btn || !el) return
  const br = btn.getBoundingClientRect()
  const w = el.offsetWidth || 320
  const h = el.offsetHeight || 400
  const left = Math.max(8, Math.min(br.right - w, window.innerWidth - 8 - w))
  const top = Math.max(8, Math.min(br.bottom + 8, window.innerHeight - 8 - h))
  panelStyle.value = { left: left + 'px', top: top + 'px', visibility: 'visible' }
}

// IPC 回写是异步的；连点 −/＋ 时若只读 appSetting 会拿到旧值，第二下等于没按。
// pending 只做「显示目标值」的乐观覆盖，设置一到就由 watch 清掉，绝不成为第二份状态。
const pending = reactive({})
const TRACKED = [
  'desktopLyric.enable',
  'desktopLyric.isLock',
  'desktopLyric.isAlwaysOnTop',
  'desktopLyric.isHoverHide',
  'desktopLyric.style.fontSize',
  'desktopLyric.style.opacity',
  'desktopLyric.style.align',
  'desktopLyric.direction',
]
const val = (key) => (key in pending ? pending[key] : appSetting[key])
const patch = (key, value) => {
  if (val(key) === value) return
  pending[key] = value
  updateSetting({ [key]: value })
}
watch(
  () => TRACKED.map((key) => appSetting[key]),
  () => {
    for (const key of TRACKED) {
      if (key in pending && pending[key] === appSetting[key]) Reflect.deleteProperty(pending, key)
    }
  },
)

const setEnable = (value) => {
  setVisibleDesktopLyric(value)
}
const toggleLock = () => {
  setLockDesktopLyric(!val('desktopLyric.isLock'))
}
const step = (key, delta, min, max) => {
  patch(key, Math.max(min, Math.min(max, Number(val(key)) + delta)))
}

const aligns = [
  { value: 'left', label: 'setting__desktop_lyric_align_left' },
  { value: 'center', label: 'setting__desktop_lyric_align_center' },
  { value: 'right', label: 'setting__desktop_lyric_align_right' },
]
const directions = [
  { value: 'horizontal', label: 'setting__desktop_lyric_direction_horizontal' },
  { value: 'vertical', label: 'setting__desktop_lyric_direction_vertical' },
]
const offsetSteps = [
  { delta: -100 }, { delta: -10 }, { delta: 10 }, { delta: 100 },
]
const hasMusic = computed(() => !!playMusicInfo.musicInfo)
const offsetTotal = computed(() => lyric.offset + lyric.tempOffset)
const applyOffset = (total) => {
  if (!hasMusic.value) return
  setLyricOffset(Math.max(-5000, Math.min(5000, total)))
}

const close = (restoreFocus = false) => {
  emit('update:show', false)
  if (!restoreFocus) return
  void nextTick(() => props.triggerEl?.focus?.())
}
const focusables = () => {
  const list = dom_panel.value?.querySelectorAll('button:not([disabled])')
  return list === undefined ? [] : [...list]
}
const focusFirst = () => { (focusables()[0] ?? dom_panel.value)?.focus() }
const focusLast = () => { (focusables()[focusables().length - 1] ?? dom_panel.value)?.focus() }
// 与 P19 LyricPanel 同坑：浮层挂在 teleport + <transition> 里，点触发键时浏览器原生
// mousedown focus 会在 microtask 之后把焦点抢回按钮。落一次 nextTick 不够，
// 延迟一帧 + 校验重试，直到焦点真的进面板（或重试耗尽），横竖都能落稳。
const focusIntoPanel = (tries = 4) => {
  ;(dom_panel.value?.querySelector('[role="switch"]') ?? focusables()[0] ?? dom_panel.value)?.focus()
  if (tries > 0 && !dom_panel.value?.contains(document.activeElement)) {
    setTimeout(() => { focusIntoPanel(tries - 1) }, 40)
  }
}

// 浮层是 teleport 到 #root 的，详情页的 Tab 圈定看不到它；这里自己圈。
// stopPropagation 必须做，否则详情页的 keydown 处理器发现 activeElement 不在层内会把焦点抢回去。
const handleKeydown = (event) => {
  event.stopPropagation()
  if (event.key !== 'Tab') return
  const list = focusables()
  if (!list.length) return
  const first = list[0]
  const last = list[list.length - 1]
  const active = document.activeElement
  if (!dom_panel.value?.contains(active)) {
    event.preventDefault()
    ;(event.shiftKey ? last : first).focus()
  } else if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}
// 捕获阶段先吃掉 Esc，别让详情页把它当成「关详情 / 退全屏」。
const handleDocumentKeydown = (event) => {
  if (event.key !== 'Escape' || event.lx_handled || !props.show) return
  event.lx_handled = true
  event.preventDefault()
  event.stopPropagation()
  close(true)
}
const handleDocumentClick = (event) => {
  if (!props.show) return
  if (dom_panel.value?.contains(event.target)) return
  if (props.triggerEl?.contains?.(event.target)) return
  close()
}
const handleResize = () => { if (props.show) measure() }

onMounted(() => {
  document.addEventListener('keydown', handleDocumentKeydown, true)
  document.addEventListener('click', handleDocumentClick, true)
  window.addEventListener('resize', handleResize)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleDocumentKeydown, true)
  document.removeEventListener('click', handleDocumentClick, true)
  window.removeEventListener('resize', handleResize)
})
watch(() => props.show, (show) => {
  if (!show) return
  void nextTick(() => {
    measure()
    setTimeout(() => { focusIntoPanel() }, 0)
  })
})
watch(isShowPlayerDetail, (show) => { if (!show && props.show) close() })
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.panel {
  position: fixed;
  z-index: 12;
  box-sizing: border-box;
  width: 320px;
  max-height: calc(100vh - 16px);
  overflow-y: auto;
  display: flex;
  flex-flow: column nowrap;
  gap: @space-25;
  padding: @space-25;
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  background-color: var(--color-content-background);
  box-shadow: @elevation-2;
  font-size: var(--den-fs-body);
  color: var(--color-font);

  * { box-sizing: border-box; }
}

.head {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: @space-25;
  min-height: 34px;
}
.headText { min-width: 0; }
.title { font-size: var(--den-fs-title); font-weight: 600; }
.hint {
  margin-top: @space-05;
  font-size: var(--den-fs-label);
  line-height: 1.35;
  color: var(--color-font-label);
}

.group {
  display: flex;
  flex-flow: column nowrap;
  gap: @space-15;
}
.row {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: @space-2;
  min-height: 28px;
}
.label {
  font-size: var(--den-fs-body);
  color: var(--color-font);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.iconBtn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  svg {
    width: 17px;
    height: 17px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  &:hover { background-color: var(--color-hover); color: var(--color-font); }
  &:focus-visible { outline: 1px solid var(--color-primary); outline-offset: 1px; }
}
.iconOn { color: var(--color-primary-dark-200); }

.stepper {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: 5px;
}
.stepBtn {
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
  &:hover:not(:disabled) { background-color: var(--color-hover); }
  &:disabled { opacity: .4; cursor: default; }
  &:focus-visible { outline: 1px solid var(--color-primary); outline-offset: 1px; }
}
.value {
  min-width: 42px;
  text-align: center;
  font-size: var(--den-fs-body);
  font-variant-numeric: tabular-nums;
  color: var(--color-font);
}

.segmented {
  flex: none;
  display: flex;
  height: 26px;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  overflow: hidden;
}
.segment {
  min-width: 54px;
  padding: 0 @space-2;
  border: none;
  border-right: 1px solid var(--color-line);
  background: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  white-space: nowrap;
  cursor: pointer;
  &:last-child { border-right: none; }
  &:hover:not(.segmentOn) { background-color: var(--color-hover); color: var(--color-font); }
  &:focus-visible { outline: 1px solid var(--color-primary); outline-offset: -2px; }
}
.segmentOn {
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
}

.textBtn {
  height: 28px;
  padding: 0 @space-2;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-body);
  cursor: pointer;
  &:hover:not(:disabled) { background-color: var(--color-hover); }
  &:disabled { color: var(--color-font-label); opacity: .5; cursor: default; }
  &:focus-visible { outline: 1px solid var(--color-primary); outline-offset: 1px; }
}
.offsetRow { gap: 6px; }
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
  &:hover:not(:disabled) { background-color: var(--color-hover); }
  &:disabled { opacity: .4; cursor: default; }
  &:focus-visible { outline: 1px solid var(--color-primary); outline-offset: 1px; }
}

.footer {
  padding-top: @space-2;
  border-top: 1px solid var(--color-line);
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}

.sentinel {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  outline: none;
  pointer-events: none;
}
</style>
