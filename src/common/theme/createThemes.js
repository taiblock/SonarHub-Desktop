// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by lx-optimize on 2026-11-21: 新增 azure 主题、调整暗色主题主色与导航取色（ADR-001）
//! 更新默认主题配置后，需要执行 npm run build:theme 重新构建index.json

const fs = require('fs')
const path = require('path')
const { createThemeColors } = require('./utils')

const defaultThemes = [
  {
    // P33：用户清掉了 6 张装饰主题（绿意盎然 / 蓝田生玉 / 橙黄橘绿 / 月里嫦娥 / 木叶之村 / 新年快乐），
    // 换成一张真正的中性白。主色给「墨」而不是彩色 —— 这套界面里 primary 同时承担
    // 强调色 / 选中描边 / 进度条，中性主题一旦给彩色就不再中性；墨色在白底上 16.5:1。
    // 派生出来的 button-* 是给「彩底 + 白字」设计的，中性主题必须逐项改掉，
    // 否则浅色 primary 会把按钮文字一起推成浅色（白字压白底）。
    id: 'default_white',
    name: '默认白',
    isDark: false,
    isDarkFont: false,
    config: {
      primary: 'rgb(64, 60, 54)',
      font: 'rgb(37, 35, 31)',
      '--color-app-background': '#F0EEEB',
      '--color-main-background': '#FBFAF8',
      '--color-panel': '#EBE9E5',
      '--color-canvas': '#FBFAF8',
      '--color-raised': '#F2F0EC',
      '--color-hover': '#F0EDE8',
      '--color-selected': '#E8E4DE',
      '--color-line': '#E1DDD6',
      '--color-line-strong': '#BCB5AC',
      '--color-nav-font': '#5D5851',
      '--color-primary-background': '#EFEBE6',
      '--color-primary-background-hover': '#F3F0EC',
      '--color-primary-background-active': '#EAE5DE',
      '--color-button-background': '#EEECE8',
      '--color-button-background-hover': '#E7E3DD',
      '--color-button-background-active': '#DFD9D1',
      '--color-button-background-selected': '#47413B',
      '--color-button-font': '#302D28',
      '--color-button-font-selected': '#FAF7F1',
      '--color-primary-font-active': '#26231F',
      // 主题卡上的色块：中性白主题给白块（卡片侧的 .bg 已有 1px 内描边兜住边界），
      // 派生出的 --color-theme 会取 primary（墨色）——那会让「默认白」在列表里显示成一颗黑块
      '--color-theme': '#F7F4EE',
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary)',
      '--color-badge-secondary': 'rgb(107, 114, 128)',
      '--color-badge-tertiary': 'rgb(156, 163, 175)',
      '--color-font-label': '#5D5851',
      '--color-content-background': '#FBFAF8',
      '--color-button-font-disabled': '#756F66',
      '--color-button-background-disabled': '#F0EEEB',
      '--color-action': '#854B2E',
      '--color-action-hover': '#704025',
      '--color-action-ink': '#FFFAF2',
      '--color-action-focus': '#9B5C38',
      '--color-focus-ring': '0 0 0 2px #9B5C38',
    },
  },
  {
    // P33：中性黑。暗色下 dark-* 才是更亮的一档，浅色 primary 派生出来的按钮 token 全要反向改：
    // 选中按钮 = 近白底 + 深字，未选中 = 10% 白蒙层，不再是「彩底 + 白字」。
    id: 'default_black',
    name: '曜石黑',
    isDark: true,
    isDarkFont: false,
    config: {
      primary: 'rgb(192, 183, 171)',
      font: 'rgb(232, 228, 220)',
      '--color-app-background': '#161718',
      '--color-main-background': '#212223',
      '--color-panel': '#191A1B',
      '--color-canvas': '#212223',
      '--color-raised': '#282929',
      '--color-hover': '#2C2D2E',
      '--color-selected': '#343434',
      '--color-line': '#393A3B',
      '--color-line-strong': '#535453',
      '--color-nav-font': '#BBB4AA',
      '--color-primary-background': '#333230',
      '--color-primary-background-hover': '#2D2D2D',
      '--color-primary-background-active': '#3A3937',
      '--color-button-background': '#2B2C2D',
      '--color-button-background-hover': '#363738',
      '--color-button-background-active': '#404040',
      '--color-button-background-selected': '#D5CABE',
      '--color-button-font': '#E7E0D6',
      '--color-button-font-selected': '#272523',
      '--color-primary-font-active': '#F3EEE6',
      '--color-theme': '#272726',
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary)',
      '--color-badge-secondary': 'rgb(180, 183, 190)',
      '--color-badge-tertiary': 'rgb(130, 134, 141)',
      '--color-font-label': '#B9B1A5',
      '--color-content-background': '#212223',
      '--color-button-font-disabled': '#9C958C',
      '--color-button-background-disabled': '#2B2B2B',
      '--color-action': '#DDA772',
      '--color-action-hover': '#EDB681',
      '--color-action-ink': '#271C13',
      '--color-action-focus': '#EAB078',
      '--color-focus-ring': '0 0 0 2px #EAB078',
    },
  },
  {
    // 默认主题（P1 引入，P10 换成 Veriscan 配色）：主色 #4E74E8，白底对比 4.10、深色描边与选中态用 -dark-300
    // P10：页面/面板 #F7F8FA、卡面 #FFFFFF、描边 #E6E8EB —— 卡片与控件同色，层级全交给 1px 线
    id: 'azure',
    name: '雾海蓝',
    isDark: false,
    isDarkFont: false,
    config: {
      primary: 'rgb(78, 116, 232)',
      font: 'rgb(26, 29, 35)',
      '--color-app-background': 'rgb(247, 248, 250)',
      '--color-main-background': 'rgb(255, 255, 255)',
      // P11：窗口框再压深一档（247→239）。原来 #F7F8FA 与白卡只差 8 个亮度，
      // 侧栏/顶栏和内容卡几乎糊成一片；Veriscan 浅色是 Canvas #F1F1F4 + Surface #FFF 的关系
      '--color-panel': 'rgb(239, 241, 244)',
      '--color-canvas': 'rgb(255, 255, 255)',
      '--color-raised': 'rgb(255, 255, 255)',
      '--color-hover': 'rgb(242, 244, 247)',
      '--color-selected': 'rgb(231, 238, 251)',
      '--color-line': 'rgb(230, 232, 235)',
      '--color-line-strong': 'rgb(213, 217, 222)',
      // 侧栏图标未选中用次要文字（#5F6672），选中才升主色
      '--color-nav-font': 'rgb(95, 102, 114)',
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary)',
      '--color-badge-secondary': '#3aa8c8',
      '--color-badge-tertiary': '#c8912f',
    },
  },
  {
    id: 'grey',
    name: '岩雾灰',
    isDark: false,
    isDarkFont: false,
    config: {
      primary: 'rgb(108, 122, 137)',
      font: 'rgb(33, 33, 33)',
      '--color-app-background': 'var(--color-primary-light-600-alpha-700)',
      '--color-main-background': 'rgba(255, 255, 255, 1)',
      '--color-nav-font': 'var(--color-primary)',
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary)',
      '--color-badge-secondary': '#b19b9f',
      '--color-badge-tertiary': '#b19b9f',
    },
  },
  {
    id: 'black',
    name: '深夜蓝',
    isDark: true,
    isDarkFont: false,
    config: {
      // P1：原来主色是灰色 rgb(150,150,150)，整套界面在暗色下没有任何强调色，
      // 选中态/进度条/图标全部退化成灰阶；这里换成偏亮的蓝，白字底上对比 ≈6.7:1
      // P10：换 Veriscan 的「近黑 + 蓝灰中性面」——页面 #14161A / 面板 #1E2126 /
      // 悬停 #2B2F36 / 选中 #232C48 / 描边 #33363D。
      // 主色保留 P1 的亮端 rgb(122,152,240)：Veriscan 在深色下也是「亮端做文字/描边
      // (#86A8FF)，深档 #4A6EE0 才配白墨做实心按钮」——深色底上直接用 #4E74E8 压 12px 文字只有 4.28:1
      primary: 'rgb(192, 183, 171)',
      font: 'rgb(232, 228, 220)',
      '--color-app-background': '#161718',
      '--color-main-background': '#212223',
      '--color-panel': '#191A1B',
      '--color-canvas': '#212223',
      '--color-raised': '#282929',
      '--color-hover': '#2C2D2E',
      '--color-selected': '#343434',
      '--color-line': '#393A3B',
      '--color-line-strong': '#535453',
      // 深色下 --color-font-label 会被推到 rgb(158,158,158) 左右，侧栏图标用它偏亮，
      // 这里直接给 Veriscan 的次要文字 #9AA2AD
      '--color-nav-font': '#BBB4AA',
      // 选中胶囊底色：主色 16% 压深底（等价 Veriscan 的 AccentMuted #232C48）
      '--color-primary-background': '#333230',
      // 去掉 landingMoon 底图：这套语言是平涂近黑，照片会把「只差一条描边」的层级全盖掉
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary-dark-200)',
      '--color-badge-secondary': 'var(--color-primary)',
      '--color-badge-tertiary': 'var(--color-primary-dark-300)',
      '--color-font-label': '#B9B1A5',
      '--color-content-background': '#212223',
      '--color-primary-background-hover': '#2D2D2D',
      '--color-primary-background-active': '#3A3937',
      '--color-button-background': '#2B2C2D',
      '--color-button-background-hover': '#363738',
      '--color-button-background-active': '#404040',
      '--color-button-background-selected': '#D5CABE',
      '--color-button-font': '#E7E0D6',
      '--color-button-font-selected': '#272523',
      '--color-button-font-disabled': '#9C958C',
      '--color-button-background-disabled': '#2B2B2B',
      '--color-primary-font-active': '#F3EEE6',
      '--color-theme': '#272726',
      '--color-action': '#DDA772',
      '--color-action-hover': '#EDB681',
      '--color-action-ink': '#271C13',
      '--color-action-focus': '#EAB078',
      '--color-focus-ring': '0 0 0 2px #EAB078',
    },
  },
]

const themes = defaultThemes.map(({ config: { primary, font, ...extInfo }, ...themeInfo }) => {
  // P1：`--color-nav-font` 原先是直接取 `var(--color-primary)`，导致绿主题在浅绿侧栏上
  // 只有 2.53:1（图形下限 3:1）、暗色主题只有 2.96:1。统一改成一阶深/浅色，
  // 已显式指定过的主题（azure / black）不覆盖。
  if (extInfo['--color-nav-font'] === 'var(--color-primary)') {
    extInfo['--color-nav-font'] = themeInfo.isDark
      ? 'var(--color-primary-dark-200)' // 暗色主题里 dark-* 才是更亮的一档
      : 'var(--color-primary-dark-300)'
  }
  return {
    ...themeInfo,
    isCustom: false,
    config: {
      themeColors: createThemeColors(primary, font, themeInfo.isDark),
      extInfo,
    },
  }
})

fs.writeFileSync(path.join(__dirname, 'index.json'), JSON.stringify(themes, null, 2))

