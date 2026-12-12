// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
const { RGB_Linear_Shade, RGB_Alpha_Shade } = require('./colorUtils')

exports.createThemeColors = (rgbaColor, fontRgbaColor, isDark, isDarkFont) => {
  const colors = {
    '--color-primary': rgbaColor,
  }

  let preColor = rgbaColor
  for (let i = 1; i < 11; i += 1) {
    preColor = RGB_Linear_Shade(isDark ? 0.2 : -0.1, preColor)
    colors[`--color-primary-dark-${i * 100}`] = preColor
    for (let j = 1; j < 10; j += 1) {
      colors[`--color-primary-dark-${i * 100}-alpha-${j * 100}`] = RGB_Alpha_Shade(0.1 * j, preColor)
      colors[`--color-primary-alpha-${j * 100}`] = RGB_Alpha_Shade(0.1 * j, rgbaColor)
    }
  }
  preColor = rgbaColor
  for (let i = 1; i < 10; i += 1) {
    preColor = RGB_Linear_Shade(isDark ? -0.1 : 0.2, preColor)
    colors[`--color-primary-light-${i * 100}`] = preColor
    for (let j = 1; j < 10; j += 1) {
      colors[`--color-primary-light-${i * 100}-alpha-${j * 100}`] = RGB_Alpha_Shade(0.1 * j, preColor)
    }
  }
  preColor = RGB_Linear_Shade(isDark ? -0.35 : 1, preColor)
  colors[`--color-primary-light-${1000}`] = preColor
  for (let j = 1; j < 10; j += 1) {
    colors[`--color-primary-light-${1000}-alpha-${j * 100}`] = RGB_Alpha_Shade(0.1 * j, preColor)
  }

  colors['--color-theme'] = isDark ? colors['--color-primary-light-900'] : rgbaColor

  return { ...colors, ...createFontColors(fontRgbaColor, isDark, isDarkFont) }
}

const createFontColors = (rgbaColor, isDark, isDarkFont) => {
  // rgb(238, 238, 238)
  // let prec = 'rgb(255, 255, 255)'
  rgbaColor ??= isDark ? 'rgb(229, 229, 229)' : 'rgb(33, 33, 33)'
  if (isDark) return createFontDarkColors(rgbaColor, isDarkFont)

  let colors = {
    '--color-1000': rgbaColor,
  }
  let step = (isDarkFont ? 0.02 : 0.05) * (isDark ? -1 : 1)
  for (let i = 1; i < 21; i += 1) {
    colors[`--color-${String(1000 - 50 * i).padStart(3, '0')}`] = RGB_Linear_Shade(step * i, rgbaColor)
  }
  // console.log(colors)
  return colors
}

// ─────────────────────────────────────────────────────────────────────────────
// 语义状态色（L2 设计规范新增）
//
// 为什么必须在这里生成、而不是写死在 less 里：
//   1. 一个色值不可能同时压得住白底和近黑底 —— 同一个红在 #fff 上是 5.9:1，
//      在 #1b1e23 上只有 2.4:1。主题有明暗两套，状态色就必须跟着主题算。
//   2. 用户能自建主题（ThemeEditModal），extInfo 里没有这两个键，
//      写在 createThemes.js 里只覆盖 11 套内置主题，自建主题会掉回 less 兜底。
//      放进 buildThemeColors 的合成链，内置 / 自建 / 未来新增一视同仁。
//
// 每个状态给 5 个键，覆盖「文字 / 软底 / 描边 / 实心按钮 / 实心按钮上的字」：
//   -fg        文字与图标（对 --color-canvas / --color-raised / --color-panel 都 ≥ 4.5:1）
//   -bg        提示条、徽标的软底（12~16% 透明，压在任何表面上都读得出「这是告警」）
//   -border    软底的描边（32~40%，够分界但不抢眼）
//   -solid     实心按钮 / 圆点（需要「一眼看到」的位置）
//   -on-solid  -solid 上的文字（白或近白，实测 ≥ 4.5:1）
//
// 实测对比度（L2 校验脚本 tools/design/contrast.mjs，标准档）：
//   浅色 danger #B3392B → 5.94 / 5.50 / 5.30（白 / app-bg / panel）
//   浅色 warning #8A6100 → 5.54 / 5.13 / 4.95
//   浅色 success #1B7A46 → 5.36 / 4.96 / 4.78
//   浅色 info    #1F63C4 → 5.77 / 5.34 / 5.15
//   深色四色对 #1b1e23 / #232529 / #2f3236 均 ≥ 5.1
// 换色前先跑那个脚本，别凭眼睛定。
const STATE_COLORS_LIGHT = {
  danger: '#B3392B',
  warning: '#8A6100',
  success: '#1B7A46',
  info: '#1F63C4',
}
const STATE_COLORS_DARK = {
  danger: '#FF8A80',
  warning: '#FFC66D',
  success: '#6EE7A0',
  info: '#8AB8FF',
}

const hexToRgb = (hex) => {
  const raw = hex.replace('#', '')
  return [0, 2, 4].map(i => parseInt(raw.slice(i, i + 2), 16))
}

exports.createStateColors = (isDark) => {
  const palette = isDark ? STATE_COLORS_DARK : STATE_COLORS_LIGHT
  // 软底在深色底上要更浓一点才看得出来（同样是 1px 的差值，暗部的感知量更小）
  const bgAlpha = isDark ? 0.16 : 0.12
  const borderAlpha = isDark ? 0.40 : 0.32
  const colors = {}
  for (const [state, hex] of Object.entries(palette)) {
    const [r, g, b] = hexToRgb(hex)
    colors[`--color-${state}-fg`] = hex
    colors[`--color-${state}-bg`] = `rgba(${r}, ${g}, ${b}, ${bgAlpha})`
    colors[`--color-${state}-border`] = `rgba(${r}, ${g}, ${b}, ${borderAlpha})`
    colors[`--color-${state}-solid`] = hex
    colors[`--color-${state}-on-solid`] = isDark ? 'rgb(24, 26, 30)' : 'rgb(255, 255, 255)'
  }
  return colors
}

// ─────────────────────────────────────────────────────────────────────────────
// 按钮禁用态（L2 · 补 §九「已知不足」）
//
// 旧做法是 Btn[disabled] { opacity: .4 } —— 把文字和底一起压掉，
// 结果是「浅灰字压浅灰底」，暗色里文字混进底色几乎读不出来。
// 这里不再用透明度，而是给一对按明暗模式算好的 token：
//   亮：字 rgb(107,110,115)，实测 4.65:1（按钮底 ≈ rgb(244,244,244)）、白 panel 上 5.12:1；底压淡到 .05
//   暗：字 rgb(126,130,138)，实测 3.92:1（按钮底 ≈ rgb(38,38,40)）、canvas #1b1e23 上 4.33:1；底抬到 .07
//   旧 opacity .4 在暗色的理想底上只有 3.34:1，实际主题底色更杂时更低 —— 这就是「几乎读不出来」的来源。
// 目标 ≥ 3:1（WCAG 对禁用控件豁免 4.5:1，但可读性下限按 AA 图形/控件标准走）。
// 禁用要「读得出但明确不可点」：与常态（11:1）拉开差距，又不至于消失。
// 改值先跑 tools/design/contrast.mjs。
exports.createButtonDisabledColors = (isDark) => ({
  '--color-button-font-disabled': isDark ? 'rgb(126, 130, 138)' : 'rgb(107, 110, 115)',
  '--color-button-background-disabled': isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(28, 31, 36, 0.05)',
})

const createFontDarkColors = (rgbaColor, isDarkFont) => {
  // rgb(238, 238, 238)
  // let prec = 'rgb(255, 255, 255)'

  let colors = {
    '--color-1000': rgbaColor,
  }
  const step = isDarkFont ? -0.015 : -0.05
  let preColor = rgbaColor
  for (let i = 1; i < 21; i += 1) {
    preColor = RGB_Linear_Shade(step, preColor)
    colors[`--color-${String(1000 - 50 * i).padStart(3, '0')}`] = preColor
  }

  // console.log(colors)
  return colors
}

// console.log(createFontColors('rgb(33, 33, 33)', false))
// console.log(createFontColors('rgb(255, 255, 255)', true))

// console.log(createFontDarkColors('rgb(255, 255, 255)'))

