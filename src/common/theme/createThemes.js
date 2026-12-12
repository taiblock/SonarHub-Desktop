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
      primary: 'rgb(28, 31, 36)',
      font: 'rgb(24, 27, 32)',
      '--color-app-background': 'rgb(246, 246, 247)',
      '--color-main-background': 'rgb(255, 255, 255)',
      '--color-panel': 'rgb(241, 242, 244)',
      '--color-canvas': 'rgb(255, 255, 255)',
      '--color-raised': 'rgb(255, 255, 255)',
      '--color-hover': 'rgb(243, 244, 246)',
      '--color-selected': 'rgb(232, 233, 236)',
      '--color-line': 'rgb(232, 233, 236)',
      '--color-line-strong': 'rgb(212, 214, 219)',
      '--color-nav-font': 'rgb(96, 100, 108)',
      '--color-primary-background': 'rgb(232, 233, 236)',
      '--color-primary-background-hover': 'rgb(243, 244, 246)',
      '--color-primary-background-active': 'rgb(223, 225, 229)',
      '--color-button-background': 'rgba(28, 31, 36, 0.06)',
      '--color-button-background-hover': 'rgba(28, 31, 36, 0.10)',
      '--color-button-background-active': 'rgba(28, 31, 36, 0.14)',
      '--color-button-background-selected': 'rgb(28, 31, 36)',
      '--color-button-font': 'rgb(28, 31, 36)',
      '--color-button-font-selected': 'rgb(255, 255, 255)',
      '--color-primary-font-active': 'rgb(17, 19, 22)',
      // 主题卡上的色块：中性白主题给白块（卡片侧的 .bg 已有 1px 内描边兜住边界），
      // 派生出的 --color-theme 会取 primary（墨色）——那会让「默认白」在列表里显示成一颗黑块
      '--color-theme': 'rgb(255, 255, 255)',
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary)',
      '--color-badge-secondary': 'rgb(107, 114, 128)',
      '--color-badge-tertiary': 'rgb(156, 163, 175)',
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
      primary: 'rgb(236, 238, 242)',
      font: 'rgb(238, 239, 242)',
      '--color-app-background': 'rgb(10, 10, 11)',
      '--color-main-background': 'rgb(22, 22, 24)',
      '--color-panel': 'rgb(13, 13, 14)',
      '--color-canvas': 'rgb(22, 22, 24)',
      '--color-raised': 'rgb(28, 28, 31)',
      '--color-hover': 'rgb(34, 34, 38)',
      '--color-selected': 'rgb(42, 42, 47)',
      '--color-line': 'rgb(40, 40, 44)',
      '--color-line-strong': 'rgb(58, 58, 64)',
      '--color-nav-font': 'rgb(160, 162, 168)',
      '--color-primary-background': 'rgba(255, 255, 255, 0.10)',
      '--color-primary-background-hover': 'rgba(255, 255, 255, 0.14)',
      '--color-primary-background-active': 'rgba(255, 255, 255, 0.18)',
      '--color-button-background': 'rgba(255, 255, 255, 0.10)',
      '--color-button-background-hover': 'rgba(255, 255, 255, 0.16)',
      '--color-button-background-active': 'rgba(255, 255, 255, 0.22)',
      '--color-button-background-selected': 'rgb(236, 238, 242)',
      '--color-button-font': 'rgb(238, 239, 242)',
      '--color-button-font-selected': 'rgb(16, 16, 18)',
      '--color-primary-font-active': 'rgb(255, 255, 255)',
      '--color-theme': 'rgb(16, 16, 18)',
      '--background-image': 'none',
      '--background-image-position': 'center',
      '--background-image-size': 'cover',

      '--color-btn-hide': '#3bc2b2',
      '--color-btn-min': '#85c43b',
      '--color-btn-close': '#fab4a0',

      '--color-badge-primary': 'var(--color-primary)',
      '--color-badge-secondary': 'rgb(180, 183, 190)',
      '--color-badge-tertiary': 'rgb(130, 134, 141)',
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
      primary: 'rgb(122, 152, 240)',
      font: 'rgb(228, 230, 234)',
      '--color-app-background': 'rgb(20, 22, 26)',
      '--color-main-background': 'rgb(30, 33, 38)',
      '--color-panel': 'rgb(20, 22, 26)',
      '--color-canvas': 'rgb(30, 33, 38)',
      '--color-raised': 'rgb(30, 33, 38)',
      '--color-hover': 'rgb(43, 47, 54)',
      '--color-selected': 'rgb(35, 44, 72)',
      '--color-line': 'rgb(51, 54, 61)',
      '--color-line-strong': 'rgb(63, 67, 76)',
      // 深色下 --color-font-label 会被推到 rgb(158,158,158) 左右，侧栏图标用它偏亮，
      // 这里直接给 Veriscan 的次要文字 #9AA2AD
      '--color-nav-font': 'rgb(154, 162, 173)',
      // 选中胶囊底色：主色 16% 压深底（等价 Veriscan 的 AccentMuted #232C48）
      '--color-primary-background': 'rgba(122, 152, 240, 0.16)',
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

