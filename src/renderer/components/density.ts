// Modified by lx-optimize on 2026-11-22
// P5 · 密度三档：唯一数值真相 + CSS 自定义属性生成器。
// 所有 --den-* 声明由这里的数据生成后注入 <style id="p5-density-tokens">，
// 组件里只允许写 var(--den-*)，不允许再抄一份 36/40/66/54 之类的布局字面量。
import { watch } from '@common/utils/vueTools'
import { appSetting } from '@renderer/store/setting'

export type DensityValue = NonNullable<LX.AppSetting['common.density']>

export interface DensityPreset {
  sidebarW: number
  navBox: number
  navRow: number
  toolbarH: number
  barCtrlH: number
  hitH: number
  sourceSegW: number
  playbarH: number
  barCover: number
  timeW: number
  toolBtn: number
  playBtn: number
  dividerH: number
  toolGap: number
  rowFactor: number
  cardGap: number
  cardPad: number
  fsNum: string
  fsBody: string
  fsLabel: string
  fsTitle: string
  /** L2 新增：区块大标题档（设置页 h3、卡片标题）。原四档只到 13，14 号字没有 token。 */
  fsHead: string
}

export const DENSITY_PRESETS: Record<DensityValue, DensityPreset> = {
  compact: {
    sidebarW: 32,
    navBox: 22,
    navRow: 26,
    toolbarH: 36,
    barCtrlH: 24,
    hitH: 26,
    sourceSegW: 36,
    playbarH: 58,
    barCover: 46,
    timeW: 80,
    toolBtn: 26,
    playBtn: 30,
    dividerH: 16,
    toolGap: 4,
    rowFactor: 2,
    cardGap: 8,
    cardPad: 10,
    fsNum: '.625rem',
    fsBody: '.6875rem',
    fsLabel: '.6875rem',
    fsTitle: '.75rem',
    fsHead: '.8125rem',
  },
  standard: {
    sidebarW: 36,
    navBox: 26,
    navRow: 30,
    toolbarH: 40,
    barCtrlH: 26,
    hitH: 28,
    sourceSegW: 40,
    playbarH: 66,
    barCover: 54,
    timeW: 88,
    toolBtn: 28,
    playBtn: 34,
    dividerH: 20,
    toolGap: 6,
    rowFactor: 2.3,
    cardGap: 12,
    cardPad: 14,
    fsNum: '.6875rem',
    fsBody: '.75rem',
    fsLabel: '.75rem',
    fsTitle: '.8125rem',
    fsHead: '.875rem',
  },
  comfortable: {
    sidebarW: 44,
    navBox: 32,
    navRow: 36,
    toolbarH: 48,
    barCtrlH: 30,
    hitH: 32,
    sourceSegW: 44,
    playbarH: 76,
    barCover: 64,
    timeW: 96,
    toolBtn: 32,
    playBtn: 38,
    dividerH: 20,
    toolGap: 8,
    rowFactor: 2.75,
    cardGap: 16,
    cardPad: 18,
    fsNum: '.75rem',
    fsBody: '.875rem',
    fsLabel: '.8125rem',
    fsTitle: '.9375rem',
    fsHead: '1rem',
  },
}

export const DENSITY_OPTIONS: DensityValue[] = ['compact', 'standard', 'comfortable']

// 数值字段的 CSS 输出规则集中在这里，避免覆盖块里再判断一次单位
const PX_KEYS: Array<keyof DensityPreset> = [
  'sidebarW', 'navBox', 'navRow', 'toolbarH', 'barCtrlH', 'hitH', 'sourceSegW',
  'playbarH', 'barCover', 'timeW', 'toolBtn', 'playBtn', 'dividerH', 'toolGap', 'cardGap', 'cardPad',
]
const tokenName = (key: keyof DensityPreset) => '--den-' + key.replace(/[A-Z]/g, m => '-' + m.toLowerCase())
const cssValue = (key: keyof DensityPreset, preset: DensityPreset) => PX_KEYS.includes(key)
  ? `${preset[key]}px`
  : String(preset[key])

const entries = (preset: DensityPreset): Array<[string, string]> =>
  (Object.keys(preset) as Array<keyof DensityPreset>).map(key => [tokenName(key), cssValue(key, preset)])

const block = (selector: string, list: Array<[string, string]>) =>
  `${selector} {\n${list.map(([key, value]) => `  ${key}: ${value};`).join('\n')}\n}`

/** 从唯一数据源生成 CSS；:root 是标准档回落，两个 [data-density] 块只覆盖差异值。 */
export const buildDensityCss = (): string => {
  const standard = new Map(entries(DENSITY_PRESETS.standard))
  const overrides = DENSITY_OPTIONS.filter(value => value !== 'standard').map(value => {
    const changed = entries(DENSITY_PRESETS[value]).filter(([key, css]) => standard.get(key) !== css)
    return block(`html[data-density="${value}"]`, changed)
  })
  return [block(':root', [...standard]), ...overrides].join('\n')
}

/** 在首屏挂载前同步注入，标准档首屏没有任何闪烁；后续切换只改 documentElement 的 dataset。 */
export const installDensityTokens = (): void => {
  if (document.getElementById('p5-density-tokens')) return
  const style = document.createElement('style')
  style.id = 'p5-density-tokens'
  style.textContent = buildDensityCss()
  document.head.appendChild(style)
}

/** 唯一写入链：appSetting → documentElement.dataset.density；UI 禁止直接写 dataset。 */
export const useDensity = (): void => {
  watch(() => appSetting['common.density'], (value) => {
    document.documentElement.dataset.density = value ?? 'standard'
  }, { immediate: true })
}
