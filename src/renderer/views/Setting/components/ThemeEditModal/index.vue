<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-26 -->
<!-- P50：整块重排。改造前的四个毛病都出在「格子宽度是拍出来的」这件事上：
     ① .item 固定 74px，而「应用背景颜色 / 内容区域背景颜色 / 侧栏按钮颜色」有 7–8 个字，
        在 74px 里必然折成「××××颜 / 色」，六个色块下面的标签高度参差（133 / 101 / 118 四种）；
     ② 色块本身 74×74、间距 15px，六个占满一行还溢出，背景图片那块又单独 150px 宽，
        于是第二行只剩一个孤零零的「+」；
     ③ 三组之间没有分隔线也没有组名（标签颜色 / 控制按钮颜色两组挤在同一行左右并排），
        眼睛找不到「这几个是一伙的」；
     ④ 页脚一行塞了输入框、三个复选框、两颗按钮，窗口一窄就互相挤，而且没有取消键 ——
        关闭只能点右上角那颗 18px 条上的小叉。
     现在：六等分栅格（色块 64、标签固定两行高、单行省略带 title），三组各带标题与分隔线，
     后两组并排占半行把整块压到两段（约 390px 高，一屏看完不用滚），
     页脚拆成「名称 / 开关 / 按钮」三段并补回取消。 -->
<template>
  <material-modal :show="modelValue" max-width="820px" max-height="86%" teleport="#view" :close-btn="false" @close="handleCancel">
    <main :class="$style.main">
      <!-- P51：顶栏与主界面顶栏同源（高 var(--den-toolbar-h) / 底 --color-app-background /
           底边一条 --color-line / 右端 13px 三点）。原来这里是 material-modal 默认的 18px header：
           一条主色淡调的色带，只装一颗叉，高度、底色、按钮尺寸都跟顶栏对不上。
           标题并进这条栏，顺手省掉原来单独占的 48px 标题行。 -->
      <header :class="$style.bar">
        <h2 :class="$style.title">{{ themeId ? $t('theme_edit_modal__title_edit') : $t('theme_edit_modal__title_add') }}</h2>
        <!-- 前两颗是窗口动作，与主界面顶栏完全一致；红点关的是这一层浮层而不是窗口 ——
             播放详情页顶带就是同样的取舍（覆盖层不复刻窗口语义）。
             P52：全屏时整组收起 —— 主顶栏这时也把三颗点藏了（ControlBtns 的 v-show），
             弹窗留着三颗「最小化/最大化」会与全屏状态自相矛盾。关闭这一层仍有页脚「取消」，
             不是唯一出口，所以藏掉不会把人锁在弹窗里。 -->
        <div v-show="!isFullscreen" :class="$style.dots">
          <button type="button" :class="[$style.winBtn, $style.winMin]" :title="$t('min')" :aria-label="$t('min')" ignore-tip @click="minWindow">
            <span :class="$style.winDot" />
          </button>
          <button type="button" :class="[$style.winBtn, $style.winMax]" :title="$t('max')" :aria-label="$t('max')" ignore-tip @click="maxWindowToggle">
            <span :class="$style.winDot" />
          </button>
          <button type="button" :class="[$style.winBtn, $style.winClose]" :title="$t('close')" :aria-label="$t('close')" ignore-tip @click="handleCancel">
            <span :class="$style.winDot" />
          </button>
        </div>
      </header>
      <div class="scroll" :class="$style.content">
        <section :class="$style.section">
          <header :class="$style.sectionHead">
            <span :class="$style.sectionTitle">{{ $t('theme_edit_modal__interface') }}</span>
          </header>
          <div :class="$style.grid">
            <div :class="$style.item" :title="$t('theme_edit_modal__primary')">
              <div ref="primary_color_ref" :class="$style.color" />
              <div :class="$style.label">{{ $t('theme_edit_modal__primary') }}</div>
            </div>
            <div :class="$style.item" :title="$t('theme_edit_modal__font')">
              <div ref="font_color_ref" :class="$style.color" />
              <div :class="$style.label">{{ $t('theme_edit_modal__font') }}</div>
            </div>
            <div :class="$style.item" :title="$t('theme_edit_modal__app_bg')">
              <div ref="app_bg_color_ref" :class="$style.color" />
              <div :class="$style.label">{{ $t('theme_edit_modal__app_bg') }}</div>
            </div>
            <div :class="$style.item" :title="$t('theme_edit_modal__aside_color')">
              <div ref="aside_font_color_ref" :class="$style.color" />
              <div :class="$style.label">{{ $t('theme_edit_modal__aside_color') }}</div>
            </div>
            <div :class="$style.item" :title="$t('theme_edit_modal__main_bg')">
              <div ref="main_bg_color_ref" :class="$style.color" />
              <div :class="$style.label">{{ $t('theme_edit_modal__main_bg') }}</div>
            </div>
            <div :class="$style.item" :title="$t('theme_edit_modal__bg_image')">
              <div :class="[$style.bgImg, {[$style.hasBg]: !!bgImg}]" @click="selectBgImg">
                <img v-if="bgImg" loading="lazy" decoding="async" :class="$style.img" :src="bgImg" alt="Background Image">
                <svg-icon v-else :class="$style.icon" name="plus" />
                <button :class="$style.removeBtn" type="button" @click.stop="removeBgImg">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 212.982 212.982" space="preserve">
                    <use xlink:href="#icon-delete" />
                  </svg>
                </button>
              </div>
              <div :class="$style.label">{{ $t('theme_edit_modal__bg_image') }}</div>
            </div>
          </div>
        </section>

        <!-- 标签色与窗口按钮色各 3 块，竖着排就是两个半空的区 —— 并排各占半行，
             整块弹窗从三段（约 610px，超过 662 高窗口的 86% 上限，第三段被切掉）
             压到两段（约 390px），一屏看完不用滚。 -->
        <div :class="$style.pair">
          <section :class="$style.section">
            <header :class="$style.sectionHead">
              <span :class="$style.sectionTitle">{{ $t('theme_edit_modal__badge') }}</span>
              <!-- 三枚徽标就是右边那三个色块的上屏效果：改色块时这三枚同步变，
                   不用切回主界面确认。 -->
              <span :class="$style.sample">
                <span class="badge badge-theme-primary">{{ $t('tag__lossless') }}</span>
                <span class="badge badge-theme-secondary">{{ $t('tag__high_quality') }}</span>
                <span class="badge badge-theme-tertiary">kw</span>
              </span>
            </header>
            <div :class="[$style.grid, $style.gridHalf]">
              <div :class="$style.item" :title="$t('theme_edit_modal__badge_primary')">
                <div ref="badge_primary_color_ref" :class="$style.color" />
                <div :class="$style.label">{{ $t('theme_edit_modal__badge_primary') }}</div>
              </div>
              <div :class="$style.item" :title="$t('theme_edit_modal__badge_secondary')">
                <div ref="badge_secondary_color_ref" :class="$style.color" />
                <div :class="$style.label">{{ $t('theme_edit_modal__badge_secondary') }}</div>
              </div>
              <div :class="$style.item" :title="$t('theme_edit_modal__badge_tertiary')">
                <div ref="badge_tertiary_color_ref" :class="$style.color" />
                <div :class="$style.label">{{ $t('theme_edit_modal__badge_tertiary') }}</div>
              </div>
            </div>
          </section>

          <section :class="$style.section">
            <header :class="$style.sectionHead">
              <span :class="$style.sectionTitle">{{ $t('theme_edit_modal__control_btn') }}</span>
              <!-- 三颗圆钮是标题栏上那三颗按钮的实物预览：底色取的就是下面三个色块 -->
              <span :class="$style.sample">
                <span :class="$style.controlBtn">
                  <button type="button" :class="$style.hide">
                    <svg :class="$style.controlBtnIcon" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="80%" viewBox="0 0 30.727 30.727" space="preserve">
                      <use xlink:href="#icon-window-hide" />
                    </svg>
                  </button>
                  <button type="button" :class="$style.min">
                    <svg :class="$style.controlBtnIcon" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="100%" viewBox="0 0 24 24" space="preserve">
                      <use xlink:href="#icon-window-minimize" />
                    </svg>
                  </button>
                  <button type="button" :class="$style.close">
                    <svg :class="$style.controlBtnIcon" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="100%" viewBox="0 0 24 24" space="preserve">
                      <use xlink:href="#icon-window-close" />
                    </svg>
                  </button>
                </span>
              </span>
            </header>
            <div :class="[$style.grid, $style.gridHalf]">
              <div :class="$style.item" :title="$t('theme_edit_modal__close_btn')">
                <div ref="close_btn_color_ref" :class="$style.color" />
                <div :class="$style.label">{{ $t('theme_edit_modal__close_btn') }}</div>
              </div>
              <div :class="$style.item" :title="$t('theme_edit_modal__min_btn')">
                <div ref="min_btn_color_ref" :class="$style.color" />
                <div :class="$style.label">{{ $t('theme_edit_modal__min_btn') }}</div>
              </div>
              <div :class="$style.item" :title="$t('theme_edit_modal__hide_btn')">
                <div ref="hide_btn_color_ref" :class="$style.color" />
                <div :class="$style.label">{{ $t('theme_edit_modal__hide_btn') }}</div>
              </div>
            </div>
          </section>
        </div>
      </div>
      <footer :class="$style.footer">
        <base-input v-model="themeName" :class="$style.name" :placeholder="$t('theme_selector_modal__theme_name')" />
        <div :class="$style.toggles">
          <base-checkbox id="theme_edit_modal__dark" v-model="isDark" :class="$style.checkbox" :label="$t('theme_edit_modal__dark')" @change="handleDark" />
          <base-checkbox id="theme_edit_modal__dark_font" v-model="isDarkFont" :class="$style.checkbox" :label="$t('theme_edit_modal__dark_font')" @change="handleDarkFont" />
          <base-checkbox id="theme_edit_modal__preview" v-model="preview" :class="$style.checkbox" :label="$t('theme_edit_modal__preview')" @change="handlePreview" />
        </div>
        <div :class="$style.footerBtns">
          <!-- 移除 / 另存只在编辑已有主题时出现，都用描边按钮：页脚只留一颗实心键（保存），
               免得「另存」和「保存」长得一样却做不同的事。 -->
          <base-btn v-if="themeId" outline :class="$style.btn" @click="handleRemove">{{ $t('theme_edit_modal__remove') }}</base-btn>
          <base-btn v-if="themeId" outline :class="$style.btn" @click="handleSaveNew">{{ $t('theme_edit_modal__save_new') }}</base-btn>
          <base-btn outline :class="$style.btn" @click="handleCancel">{{ $t('btn_cancel') }}</base-btn>
          <base-btn :class="$style.btn" @click="handleSubmit">{{ $t('btn_save') }}</base-btn>
        </div>
      </footer>
    </main>
  </material-modal>
</template>

<script>
import { joinPath, extname, copyFile, checkPath, createDir, removeFile, moveFile, basename } from '@common/utils/nodejs'
import { nextTick, ref, watch } from '@common/utils/vueTools'
import { applyTheme, buildThemeColors, getThemes, copyTheme } from '@renderer/store/utils'
import { isUrl, encodePath } from '@common/utils/common'
// import { appSetting, updateSetting } from '@renderer/store/setting'
// import { applyTheme, getThemes } from '@renderer/store/utils'
import { createThemeColors } from '@common/theme/utils'
import useMainColor from './useMainColor'
import useFontColor from './useFontColor'
import useAppBgColor from './useAppBgColor'
import useMainBgColor from './useMainBgColor'
import useAsideFontColor from './useAsideFontColor'
import useBadgePrimaryColor from './useBadgePrimaryColor'
import useBadgeSecondaryColor from './useBadgeSecondaryColor'
import useBadgeTertiaryColor from './useBadgeTertiaryColor'
import useCloseBtnColor from './useCloseBtnColor'
import useMinBtnColor from './useMinBtnColor'
import useHideBtnColor from './useHideBtnColor'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { removeTheme, saveTheme, showSelectDialog, minWindow, maxWindowToggle } from '@renderer/utils/ipc'
import { dialog } from '@renderer/plugins/Dialog'
import { isFullscreen, themeInfo } from '@renderer/store'


export default {
  name: 'ThemeSelectorModal',
  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
    themeId: {
      type: String,
      default: '',
    },
  },
  emits: ['update:modelValue', 'submit'],
  setup(props, { emit }) {
    const themeName = ref('')
    const isDark = ref(false)
    const isDarkFont = ref(false)
    const preview = ref(false)
    const bgImg = ref('')
    let bgImgRaw = ''
    let originBgName = ''
    let currentBgPath = ''

    let theme

    const getColor = (color, theme) => {
      return color.startsWith('var')
        ? theme.config.themeColors[color.replace(/var\((.+)\)/, '$1')]
        : color
    }

    const createPreview = () => {
      if (!preview.value) return
      window.setTheme(buildThemeColors(theme, themeInfo.dataPath))
    }

    // '--color-app-background': string
    // '--color-main-background': string
    // '--color-nav-font': string
    // '--background-image': string
    // '--background-image-position': string
    // '--background-image-size': string

    // // 关闭按钮颜色
    // '--color-btn-hide': string
    // '--color-btn-min': string
    // '--color-btn-close': string

    // // 徽章颜色
    // '--color-badge-primary': string
    // '--color-badge-secondary': string
    // '--color-badge-tertiary': string
    const { primary_color_ref, initMainColor, destroyMainColor } = useMainColor()
    const { font_color_ref, initFontColor, destroyFontColor } = useFontColor()
    const { app_bg_color_ref, initAppBgColor, destroyAppBgColor, setAppBgColor } = useAppBgColor()
    const { aside_font_color_ref, initAsideFontColor, destroyAsideFontColor, setAsideFontColor } = useAsideFontColor()
    const { main_bg_color_ref, initMainBgColor, destroyMainBgColor, setMainBgColor } = useMainBgColor()
    const { badge_primary_color_ref, initBadgePrimaryColor, destroyBadgePrimaryColor, setBadgePrimaryColor } = useBadgePrimaryColor()
    const { badge_secondary_color_ref, initBadgeSecondaryColor, destroyBadgeSecondaryColor, setBadgeSecondaryColor } = useBadgeSecondaryColor()
    const { badge_tertiary_color_ref, initBadgeTertiaryColor, destroyBadgeTertiaryColor, setBadgeTertiaryColor } = useBadgeTertiaryColor()
    const { close_btn_color_ref, initCloseBtnColor, destroyCloseBtnColor, setCloseBtnColor } = useCloseBtnColor()
    const { min_btn_color_ref, initMinBtnColor, destroyMinBtnColor, setMinBtnColor } = useMinBtnColor()
    const { hide_btn_color_ref, initHideBtnColor, destroyHideBtnColor, setHideBtnColor } = useHideBtnColor()

    let appBgColorOrigin
    let appBgColor
    let asideFontColorOrigin
    let asideFontColor
    let mainBgColorOrigin
    let mainBgColor
    let badgePrimaryColorOrigin
    let badgePrimaryColor
    let badgeSecondaryColorOrigin
    let badgeSecondaryColor
    let badgeTertiaryColorOrigin
    let badgeTertiaryColor
    let closeBtnColorOrigin
    let closeBtnColor
    let minBtnColorOrigin
    let minBtnColor
    let hideBtnColorOrigin
    let hideBtnColor

    const applyPrimaryColor = (color, fontColor, isDark, isDarkFont) => {
      theme.config.themeColors = createThemeColors(color, fontColor, isDark, isDarkFont)
      if (theme.config.extInfo['--color-app-background'].startsWith('var')) setAppBgColor(getColor(appBgColorOrigin, theme))
      if (theme.config.extInfo['--color-nav-font'].startsWith('var')) setAsideFontColor(getColor(asideFontColorOrigin, theme))
      if (theme.config.extInfo['--color-main-background'].startsWith('var')) setMainBgColor(getColor(mainBgColorOrigin, theme))
      if (theme.config.extInfo['--color-badge-primary'].startsWith('var')) setBadgePrimaryColor(getColor(badgePrimaryColorOrigin, theme))
      if (theme.config.extInfo['--color-badge-secondary'].startsWith('var')) setBadgeSecondaryColor(getColor(badgeSecondaryColorOrigin, theme))
      if (theme.config.extInfo['--color-badge-tertiary'].startsWith('var')) setBadgeTertiaryColor(getColor(badgeTertiaryColorOrigin, theme))
      if (theme.config.extInfo['--color-btn-close'].startsWith('var')) setCloseBtnColor(getColor(closeBtnColorOrigin, theme))
      if (theme.config.extInfo['--color-btn-min'].startsWith('var')) setMinBtnColor(getColor(minBtnColorOrigin, theme))
      if (theme.config.extInfo['--color-btn-hide'].startsWith('var')) setHideBtnColor(getColor(hideBtnColorOrigin, theme))

      createPreview()
    }

    const initColors = (_theme) => {
      theme = _theme
      // console.log(theme)
      themeName.value = theme.name
      isDark.value = theme.isDark
      isDarkFont.value = theme.isDarkFont ?? false
      currentBgPath = ''
      if (theme.config.extInfo['--background-image'] == 'none') {
        bgImg.value = ''
        bgImgRaw = ''
        originBgName = ''
      } else {
        bgImgRaw = isUrl(theme.config.extInfo['--background-image'])
          ? theme.config.extInfo['--background-image']
          : joinPath(themeInfo.dataPath, theme.config.extInfo['--background-image'])
        bgImg.value = encodePath(bgImgRaw)
        originBgName = theme.config.extInfo['--background-image']
      }
      appBgColorOrigin = theme.config.extInfo['--color-app-background']
      appBgColor = getColor(appBgColorOrigin, theme)
      asideFontColorOrigin = theme.config.extInfo['--color-nav-font']
      asideFontColor = getColor(asideFontColorOrigin, theme)
      mainBgColorOrigin = theme.config.extInfo['--color-main-background']
      mainBgColor = getColor(mainBgColorOrigin, theme)
      badgePrimaryColorOrigin = theme.config.extInfo['--color-badge-primary']
      badgePrimaryColor = getColor(badgePrimaryColorOrigin, theme)
      badgeSecondaryColorOrigin = theme.config.extInfo['--color-badge-secondary']
      badgeSecondaryColor = getColor(badgeSecondaryColorOrigin, theme)
      badgeTertiaryColorOrigin = theme.config.extInfo['--color-badge-tertiary']
      badgeTertiaryColor = getColor(badgeTertiaryColorOrigin, theme)
      closeBtnColorOrigin = theme.config.extInfo['--color-btn-close']
      closeBtnColor = getColor(closeBtnColorOrigin, theme)
      minBtnColorOrigin = theme.config.extInfo['--color-btn-min']
      minBtnColor = getColor(minBtnColorOrigin, theme)
      hideBtnColorOrigin = theme.config.extInfo['--color-btn-hide']
      hideBtnColor = getColor(hideBtnColorOrigin, theme)

      initMainColor(theme.config.themeColors['--color-primary'], (color) => {
        applyPrimaryColor(color, theme.config.themeColors['--color-1000'], theme.isDark, theme.isDarkFont)
      })
      initFontColor(theme.config.themeColors['--color-1000'] ?? (isDark ? 'rgb(229, 229, 229)' : 'rgb(33, 33, 33)'), (color) => {
        applyPrimaryColor(theme.config.themeColors['--color-primary'], color, theme.isDark, theme.isDarkFont)
      })
      initAppBgColor(appBgColor, (color) => {
        // console.log('appBgColor', color)
        theme.config.extInfo['--color-app-background'] = color == appBgColor ? appBgColorOrigin : color
        createPreview()
      }, () => { setAppBgColor(getColor(appBgColorOrigin, theme)) })
      initAsideFontColor(asideFontColor, (color) => {
        theme.config.extInfo['--color-nav-font'] = color == asideFontColor ? asideFontColorOrigin : color
        createPreview()
      }, () => { setAsideFontColor(getColor(asideFontColorOrigin, theme)) })
      initMainBgColor(mainBgColor, (color) => {
        theme.config.extInfo['--color-main-background'] = color == mainBgColor ? mainBgColorOrigin : color
        createPreview()
      }, () => { setMainBgColor(getColor(mainBgColorOrigin, theme)) })
      initBadgePrimaryColor(badgePrimaryColor, (color) => {
        theme.config.extInfo['--color-badge-primary'] = color == badgePrimaryColor ? badgePrimaryColorOrigin : color
        createPreview()
      }, () => { setBadgePrimaryColor(getColor(badgePrimaryColorOrigin, theme)) })
      initBadgeSecondaryColor(badgeSecondaryColor, (color) => {
        theme.config.extInfo['--color-badge-secondary'] = color == badgeSecondaryColor ? badgeSecondaryColorOrigin : color
        createPreview()
      }, () => { setBadgeSecondaryColor(getColor(badgeSecondaryColorOrigin, theme)) })
      initBadgeTertiaryColor(badgeTertiaryColor, (color) => {
        theme.config.extInfo['--color-badge-tertiary'] = color == badgeTertiaryColor ? badgeTertiaryColorOrigin : color
        createPreview()
      }, () => { setBadgeTertiaryColor(getColor(badgeTertiaryColorOrigin, theme)) })
      initCloseBtnColor(closeBtnColor, (color) => {
        theme.config.extInfo['--color-btn-close'] = color == closeBtnColor ? closeBtnColorOrigin : color
        createPreview()
      }, () => { setCloseBtnColor(getColor(closeBtnColorOrigin, theme)) })
      initMinBtnColor(minBtnColor, (color) => {
        theme.config.extInfo['--color-btn-min'] = color == minBtnColor ? minBtnColorOrigin : color
        createPreview()
      }, () => { setMinBtnColor(getColor(minBtnColorOrigin, theme)) })
      initHideBtnColor(hideBtnColor, (color) => {
        theme.config.extInfo['--color-btn-hide'] = color == hideBtnColor ? hideBtnColorOrigin : color
        createPreview()
      }, () => { setHideBtnColor(getColor(hideBtnColorOrigin, theme)) })

      createPreview()
    }
    const destroyColors = () => {
      destroyMainColor()
      destroyFontColor()
      destroyAppBgColor()
      destroyAsideFontColor()
      destroyMainBgColor()
      destroyBadgePrimaryColor()
      destroyBadgeSecondaryColor()
      destroyBadgeTertiaryColor()
      destroyCloseBtnColor()
      destroyMinBtnColor()
      destroyHideBtnColor()
    }

    watch(() => props.modelValue, (visible) => {
      void nextTick(() => {
        getThemes(({ themes, userThemes }) => {
          if (visible) {
            if (props.themeId) {
              const theme = userThemes.find(t => t.id == props.themeId)
              if (theme) {
                initColors(copyTheme(theme))
                return
              }
            }
            const theme = copyTheme(themes[0])
            theme.id = 'user_theme_' + Date.now()
            theme.name = ''
            theme.isCustom = true
            initColors(theme)
          } else {
            destroyColors()
            // 移除临时保存的背景
            if (currentBgPath) removeFile(currentBgPath).catch(_ => _)
          }
        })
      })
    })

    const selectBgImg = async() => {
      const result = await showSelectDialog({
        title: window.i18n.t('theme_edit_modal__select_bg_file'),
        properties: ['openFile'],
        filters: [
          {
            name: 'Image File',
            extensions: [
              'jpg', 'jpeg', 'jfif', 'pjpeg',
              'pjp', 'png', 'apng', 'avif', 'gif', 'svg',
              'webp', 'bmp'],
          },
        ],
      })
      if (result.canceled) return
      const path = result.filePaths[0]
      const fileName = `${theme.id}_${Date.now()}${extname(path)}`
      const tempDir = joinPath(themeInfo.dataPath, 'temp')
      const bgPath = joinPath(tempDir, fileName)
      if (!await checkPath(tempDir)) await createDir(tempDir)
      await copyFile(path, bgPath)
      currentBgPath = bgImgRaw = bgPath
      bgImg.value = encodePath(bgImgRaw)
      theme.config.extInfo['--background-image'] = 'temp/' + fileName

      createPreview()
    }
    const removeBgImg = async() => {
      if (currentBgPath) {
        void removeFile(currentBgPath)
        currentBgPath = ''
      }
      bgImg.value = ''
      bgImgRaw = ''
      theme.config.extInfo['--background-image'] = 'none'
      createPreview()
    }
    const handleDark = (val) => {
      theme.isDark = val
      applyPrimaryColor(theme.config.themeColors['--color-primary'], theme.config.themeColors['--color-1000'], theme.isDark, theme.isDarkFont)
    }
    const handleDarkFont = (val) => {
      theme.isDarkFont = val
      applyPrimaryColor(theme.config.themeColors['--color-primary'], theme.config.themeColors['--color-1000'], theme.isDark, theme.isDarkFont)
    }
    /**
     * 预览主题
     * @param {*} val 是否预览当前编辑的主题
     */
    const handlePreview = (val) => {
      if (val) {
        createPreview()
      } else {
        applyTheme(appSetting['theme.id'], appSetting['theme.lightId'], appSetting['theme.darkId'], themeInfo.dataPath)
      }
    }
    const handleCancel = () => {
      handlePreview(false)
      emit('update:modelValue', false)
    }
    // 保存
    const handleSubmit = async() => {
      if (!themeName.value) return
      theme.name = themeName.value.substring(0, 20)
      // 保存新背景
      if (currentBgPath && !isUrl(currentBgPath)) {
        const name = basename(currentBgPath)
        await moveFile(currentBgPath, joinPath(themeInfo.dataPath, name))
        theme.config.extInfo['--background-image'] = name
      }
      // 移除旧背景
      if (originBgName &&
        theme.config.extInfo['--background-image'] != originBgName &&
        !isUrl(theme.config.extInfo['--background-image'])) void removeFile(joinPath(themeInfo.dataPath, originBgName))
      if (props.themeId) {
        const index = themeInfo.userThemes.findIndex(t => t.id == theme.id)
        if (index > -1) themeInfo.userThemes.splice(index, 1, theme)
      } else themeInfo.userThemes.push(theme)
      handlePreview(false)
      await saveTheme(theme)
      emit('submit')
      emit('update:modelValue', false)
    }
    // 删除
    const handleRemove = async() => {
      const confirm = await dialog.confirm({
        message: window.i18n.t('theme_edit_modal__remove_tip'),
        cancelButtonText: window.i18n.t('cancel_button_text'),
        confirmButtonText: window.i18n.t('confirm_button_text'),
      })
      if (!confirm) return
      let isRequireUpdateSetting = false
      const newSetting = {}
      if (appSetting['theme.id'] == props.themeId) {
        newSetting['theme.id'] = 'green'
        isRequireUpdateSetting = true
      }
      if (theme.isDark) {
        if (appSetting['theme.darkId'] == props.themeId) {
          newSetting['theme.darkId'] = 'black'
          isRequireUpdateSetting = true
        }
      } else {
        if (appSetting['theme.lightId'] == props.themeId) {
          newSetting['theme.lightId'] = 'green'
          isRequireUpdateSetting = true
        }
      }
      if (isRequireUpdateSetting) updateSetting(newSetting)
      if (originBgName) void removeFile(joinPath(themeInfo.dataPath, originBgName))
      await removeTheme(props.themeId)
      const index = themeInfo.userThemes.findIndex(t => t.id == theme.id)
      console.log(index)
      if (index > -1) themeInfo.userThemes.splice(index, 1)
      handlePreview(false)
      emit('submit')
      emit('update:modelValue', false)
    }
    // 另存为
    const handleSaveNew = async() => {
      if (!themeName.value) return
      theme.name = themeName.value.substring(0, 20)
      theme.id = 'user_theme_' + Date.now()
      // 保存新背景
      if (!isUrl(currentBgPath)) {
        if (currentBgPath) {
          const name = basename(currentBgPath)
          await moveFile(currentBgPath, joinPath(themeInfo.dataPath, name))
          theme.config.extInfo['--background-image'] = name
        } else if (bgImgRaw) {
          const fileName = `${theme.id}_${Date.now()}${extname(bgImgRaw)}`
          await copyFile(bgImgRaw, joinPath(themeInfo.dataPath, fileName))
          theme.config.extInfo['--background-image'] = fileName
        }
      }
      themeInfo.userThemes.push(theme)
      handlePreview(false)
      await saveTheme(theme)
      emit('submit')
      emit('update:modelValue', false)
    }

    return {
      themeName,
      bgImg,
      isDark,
      handleDark,
      isDarkFont,
      handleDarkFont,
      preview,
      handlePreview,
      handleCancel,
      handleSubmit,
      handleRemove,
      handleSaveNew,
      selectBgImg,
      removeBgImg,

      // P51：顶栏右端两点与主界面顶栏同动作，红点交给 handleCancel
      minWindow,
      maxWindowToggle,
      // P52：全屏时整组点收起，与主顶栏一致
      isFullscreen,

      primary_color_ref,
      font_color_ref,
      app_bg_color_ref,
      main_bg_color_ref,
      aside_font_color_ref,
      badge_primary_color_ref,
      badge_secondary_color_ref,
      badge_tertiary_color_ref,
      close_btn_color_ref,
      min_btn_color_ref,
      hide_btn_color_ref,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P50：弹窗本体。宽度写死在 .main 上而不是走 material-modal 的 max-width ——
   那个属性只给 max，窗口一宽内层就被内容撑成「够用就好」，六列色块挤在左边一块。
   这里给定宽 + min-height:0，让 .content 自己吃掉剩余高度并滚动，页脚永远贴在底。
   （改造前没有 min-height:0，内容超出时是三段一起被压扁，标签被页脚切掉半行。） */
.main {
  display: flex;
  flex-flow: column nowrap;
  box-sizing: border-box;
  width: min(760px, 84vw);
  max-height: 100%;
  min-width: 0;
  min-height: 0;
}

/* P51：顶栏读的是主界面顶栏那一组常量，不再借 material-modal 的 header ——
   高 var(--den-toolbar-h)（与 Toolbar 同值，密度切换时一起变）、底 --color-app-background
   （顶栏本身透明，透出的就是这个色）、底边一条 --color-line（用 inset 阴影，加 border 会把 40 撑成 41）。
   整条可拖拽，和顶栏一样：弹窗盖住了窗口顶栏，手上还该有个能拖的地方。 */
.bar {
  flex: none;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  height: var(--den-toolbar-h);
  padding-left: 22px;
  background-color: var(--color-app-background);
  box-shadow: inset 0 -1px 0 var(--color-line);
  -webkit-app-region: drag;
}

/* 标题进顶栏：左对齐、省掉原来那一行独占的 48px（15 上 + 21 字 + 13 下 + 1px 线）。
   弹窗因此从 442 降到约 434，比改造前的 610 矮一大截。 */
.title {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--color-font);
  font-size: var(--den-fs-head);
  font-weight: 600;
  line-height: 1.3;
  text-align: left;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 与 Toolbar/ControlBtns、PlayDetail/DetailHeader 同一套视觉常量：
   圆点 13 / 命中 24 / 间距 3 / 端距 12。三处写的是同一组数字，改一处就要三处一起改。 */
.dots {
  display: flex;
  align-items: center;
  align-self: stretch;
  gap: 3px;
  padding: 0 @space-3 0 @space-15;
  margin-left: auto;
  -webkit-app-region: no-drag;

  .winBtn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 50%;
    outline: none;
    background: none;
    cursor: pointer;
    transition: background-color @transition-fast;

    .winDot {
      display: block;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      // 内描边而不是外描边：不改变 13px 的占位，浅色点压在浅色顶栏上也能咬住边界
      box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .16);
      transition: filter @transition-fast, box-shadow @transition-fast;
    }

    &:hover .winDot {
      filter: brightness(1.12);
      box-shadow: inset 0 0 0 .5px rgba(0, 0, 0, .16), 0 0 0 3px var(--color-win-ring);
    }
    &:active .winDot {
      filter: brightness(0.92);
    }
    &:focus-visible {
      box-shadow: var(--color-focus-ring);
    }
  }

  .winMin .winDot {
    background-color: var(--color-win-min);
  }
  .winMax .winDot {
    background-color: var(--color-win-max);
  }
  .winClose .winDot {
    background-color: var(--color-win-close);
  }
}

.content {
  flex: 1 1 auto;
  min-height: 0;
  padding: 0 22px 4px;
  overflow-y: auto;
}

/* 三组各占一段，靠 1px 线分开。改造前三组是三个 flex 容器互相嵌套，
   标签颜色与控制按钮颜色两组被 flex-wrap 排到同一行左右并排，看起来像四列。 */
.section {
  padding: 14px 0;
  border-bottom: 1px solid var(--color-line);

  &:last-child {
    padding-bottom: @space-1;
    border-bottom: none;
  }
}

/* 后两组各 3 块，并排占半行：竖排两段会多出 150px 高，
   在 662 高的窗口里正好被 86% 的上限切掉第三段（改造前截图里那半截标签）。 */
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;

  .section {
    padding: 14px 0;
    border-bottom: none;

    /* 两半之间用竖线分，而不是靠 18px 的空隙 —— 并排的两组必须看得出是两组 */
    & + .section {
      padding-left: 18px;
      border-left: 1px solid var(--color-line);
    }
  }
}

.sectionHead {
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: @space-15 @space-25;
  min-height: 20px;
  margin-bottom: @space-25;
}

.sectionTitle {
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  font-weight: 500;
  letter-spacing: .02em;
}

/* 徽标 / 窗口按钮的实物预览：跟着组名，用一条竖线与组名分开 ——
   它不是一组色块的一部分，而是「上面那三个色块长什么样」的答案。 */
.sample {
  display: inline-flex;
  align-items: center;
  gap: @space-1;
  padding-left: @space-25;
  border-left: 1px solid var(--color-line);
}

/* 六等分。原来是 74px 定宽 + flex-wrap，六个正好溢出到第二行，
   而背景图片那块又单独 150px 宽，于是第二行只剩一个孤零零的「+」。
   六等分让 6 个元素稳在一行，且第二、三组的三个色块与第一组前三个对齐。 */
.grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px 8px;
}

@media (max-width: 720px) {
  .grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  /* 窄窗下两半并排会把色块压到 60 以内，退回上下排 */
  .pair {
    display: block;

    .section + .section {
      padding-left: 0;
      border-left: none;
      border-top: 1px solid var(--color-line);
    }
  }
}

/* 半行里的格子：3 列。宽度与整行的 1/6 接近，两半的色块大小与上半段一致 */
.gridHalf {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.item {
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  gap: @space-2;
  min-width: 0;
}

/* 色块：内一圈深描边让浅色（默认白主题的取色）在白卡上也有边界，
   外一圈 line-strong 让它在深色主题里不糊进背景 */
.color {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  background-color: var(--pcr-color);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .12), 0 0 0 1px var(--color-line-strong);
  cursor: pointer;
  transition: @transition-fast;
  transition-property: background-color, opacity, box-shadow;

  &:hover {
    opacity: .8;
  }
}

/* 标签：固定两行高（2.8em = 2 × 1.4），长标签截到两行加省略号。
   改造前标签不限行、宽度又只有 74px，「应用背景颜色」折成「应用背景颜 / 色」，
   六个色块下的标签高度在 101–133 之间四种，第二行的元素跟着上下错位。 */
.label {
  display: -webkit-box;
  width: 100%;
  min-height: 2.8em;
  overflow: hidden;
  color: var(--color-font);
  font-size: var(--den-fs-body);
  line-height: 1.4;
  text-align: center;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.bgImg {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  /* .item 是 align-items:center 的列 flex，不给 stretch 的话这块会被
     「+」的宽度决定，缩成 40px 宽的小方块，和旁边 64px 的色块不成比例 */
  align-self: stretch;
  width: 100%;
  height: 64px;
  overflow: hidden;
  /* 虚线用主色的低透明度档，不用 --color-line-strong：后者在深色主题里是
     rgb(58,58,64)，压在卡片底 rgb(24,24,27) 上根本看不见框，整块只剩一个「+」浮着。
     主题卡片列表里那个「添加主题」方块用的也是这一档，两处保持一致。 */
  border: 1px dashed var(--color-primary-light-100-alpha-300);
  border-radius: 8px;
  color: var(--color-primary-light-100-alpha-300);
  cursor: pointer;
  transition: @transition-fast;
  transition-property: border-color, color, opacity, background-color;

  &:hover {
    border-color: var(--color-primary);
    color: var(--color-primary);
    background-color: var(--color-hover);
  }

  &.hasBg {
    border: 1px solid var(--color-line-strong);

    .removeBtn {
      display: flex;
    }
  }

  .img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .icon {
    width: auto;
    height: 36%;
  }
  .removeBtn {
    position: absolute;
    top: 3px;
    right: 3px;
    display: none;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: none;
    border-radius: 50%;
    outline: none;
    background-color: rgba(0, 0, 0, .6);
    color: rgba(255, 255, 255, .9);
    line-height: 0;
    cursor: pointer;
    transition: background-color @transition-fast;

    svg {
      height: 8px;
    }

    &:hover {
      background-color: rgba(0, 0, 0, .8);
    }
  }
}

/* 三颗窗口按钮的实物预览。改造前它带着 @control-btn-size 的左右 padding 和 opacity .5，
   在标题行里既不居中也不清楚；现在收成 14px 圆点、不再半透明。 */
.controlBtn {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: 5px;

  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: @control-btn-size;
    height: @control-btn-size;
    padding: 1px;
    border: none;
    border-radius: 50%;
    outline: none;
    color: var(--color-font);
    cursor: default;

    &.hide {
      background-color: var(--color-btn-hide);
    }
    &.min {
      background-color: var(--color-btn-min);
    }
    &.close {
      background-color: var(--color-btn-close);
    }
  }
}

.controlBtnIcon {
  opacity: .8;
}

/* 页脚三段：名称 / 开关 / 按钮。改造前是一行里嵌两行 flex-wrap，
   窗口一窄复选框就钻到输入框下面，而按钮又和它们挤在同一格。 */
.footer {
  flex: none;
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 12px 22px 14px;
  border-top: 1px solid var(--color-line);
}

.name {
  flex: 0 1 190px;
  width: 190px;
  max-width: 100%;
}

.toggles {
  display: flex;
  flex: 1 1 auto;
  flex-flow: row wrap;
  align-items: center;
  gap: @space-2 @space-4;
  min-width: 0;
}

.checkbox {
  flex: none;
}

.footerBtns {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  margin-left: auto;
}

/* P53：页脚按钮收到全站弹窗统一档（28 高 / 12 号字 / 4px 圆角），
   与其它弹窗页脚等高；P50 时它还是 36 高的默认按钮。 */
.btn {
  .mixin-dialog-btn();
  min-width: 76px;
}
</style>
