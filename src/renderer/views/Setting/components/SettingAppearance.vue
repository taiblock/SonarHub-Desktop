<!-- Modified by lx-optimize on 2026-11-23 -->
<!-- P21：从原「基本设置」拆出的外观类设置。
     窗口尺寸/字号/音源名称/控制按钮位置/进度条样式这五排原本是原生 radio 圆点，
     同一页的密度卡却是分段控件——同一张设置页出现两种「单选」语言。
     统一交给 SettingSegmented（与密度卡同 token、同键盘行为）。 -->
<!-- P56：这张卡顶上的两块原来叫「主题颜色」「图标样式」，都挂在「界面」卡里当普通字段读，
     于是「改主题」和「改窗口尺寸」看起来是同一层级的事。现在分成两段：
     主题风格（色块）与主题图标（图标选择器），各带小标题，与下面的窗口/字号/字体分开读。
     同时删掉「道法自然」自动主题档 —— 亮/暗跟随系统要另配两套主题，实际用的人少，
     却占掉色板最显眼的一格；旧存档里的 auto 由 migrateSetting 落到中性白。 -->
<template lang="pug">
dt#appearance {{ $t('setting__appearance') }}
dd
  h3#basic_theme_style {{ $t('setting__theme_style') }}
  div
    ul(:class="$style.theme" :aria-label="$t('setting__theme_style')")
      li(v-for="theme in allThemes" :key="theme.id" :aria-label="theme.name" :style="theme.styles" :class="[$style.themeItem, {[$style.active]: themeId == theme.id}]" @click="toggleTheme(theme)" @contextmenu="handleEditTheme(theme)")
        div(:class="$style.bg")
        span(:class="$style.label") {{ theme.name }}
      li(:aria-label="$t('theme_add')" :class="[$style.themeItem, $style.add]" @click="handleEditTheme()")
        div(:class="$style.bg")
          div(:class="$style.bgContent")
            svg-icon(:class="$style.icon" name="plus")
        span(:class="$style.label") {{ $t('theme_add') }}

//- P27：图标风格。做成一排「图形选择器」而不是分段控件 —— 各风格的名字
//- （双音符 / 线稿 / 声波 / 唱片 / 单音符 / 撑满）念起来都像，看图才分得清。
//- 与上面的主题选择器同一套视觉：方块 + 选中强调色，预览就是真实组件、真实 22px。
dd
  h3#basic_icon_style {{ $t(applicationIconOnWindows ? 'setting__app_icon' : 'setting__theme_icon') }}
  application-icon-picker(v-if='applicationIconOnWindows')
  div(v-else)
    ul(:class="$style.iconList" role="radiogroup" :aria-label="$t('setting__theme_icon')")
      li(
        v-for="item in iconStyleOptions" :key="item.value"
        :aria-label="item.label" :title="item.label"
        role="radio" :aria-checked="appSetting['common.iconStyle'] == item.value"
        tabindex="0" :data-icon-style="item.value"
        :class="[$style.iconItem, { [$style.active]: appSetting['common.iconStyle'] == item.value }]"
        @click="updateSetting({ 'common.iconStyle': item.value })"
        @keydown.enter.prevent="updateSetting({ 'common.iconStyle': item.value })"
        @keydown.space.prevent="updateSetting({ 'common.iconStyle': item.value })"
      )
        span(:class="$style.iconBox")
          brand-glyph(:size="22" :icon-style="item.value")
        span(:class="$style.iconLabel") {{ item.label }}
    p(:class="$style.lockedHint") {{ $t('setting__icon_style_tip') }}

dd
  h3#basic_window_size {{ $t('setting__basic_window_size') }}
  div
    setting-segmented(
      name="window-size" :aria-label="$t('setting__basic_window_size')"
      :options="windowSizeOptions" :model-value="appSetting['common.windowSizeId']" :disabled="isFullscreen"
      @update:model-value="updateSetting({'common.windowSizeId': $event})")
    p(v-if="isFullscreen" :class="$style.lockedHint") {{ $t('setting__fullscreen_locked') }}

dd
  h3#basic_font_size {{ $t('setting__basic_font_size') }}
  div
    setting-segmented(
      name="font-size" :aria-label="$t('setting__basic_font_size')"
      :options="fontSizeOptions" :model-value="appSetting['common.fontSize']" :disabled="isFullscreen"
      @update:model-value="updateSetting({'common.fontSize': $event})")
    p(v-if="isFullscreen" :class="$style.lockedHint") {{ $t('setting__fullscreen_locked') }}

dd
  h3#basic_font {{ $t('setting__basic_font') }}
  div(style="--selection-width: 12rem;")
    base-selection.gap-left(:list="fontList" :model-value="fonts[0]" item-key="id" item-name="label" @update:model-value="updateFonts($event, fonts[1])")
    base-selection.gap-left(v-if="fonts[0]" :list="fontList" :model-value="fonts[1]" item-key="id" item-name="label" @update:model-value="updateFonts(fonts[0], $event)")

dd
  h3#basic_sourcename {{ $t('setting__basic_sourcename') }}
  div
    setting-segmented(
      name="source-name" :aria-label="$t('setting__basic_sourcename')"
      :options="sourceNameTypes" :model-value="appSetting['common.sourceNameType']"
      @update:model-value="updateSetting({'common.sourceNameType': $event})")

dd
  h3#basic_control_btn_position {{ $t('setting__basic_control_btn_position') }}
  div
    setting-segmented(
      name="control-btn-position" :aria-label="$t('setting__basic_control_btn_position')"
      :options="controlBtnPositionList" :model-value="appSetting['common.controlBtnPosition']"
      @update:model-value="updateSetting({'common.controlBtnPosition': $event})")

dd
  h3#basic_playbar_progress_style {{ $t('setting__basic_playbar_progress_style') }}
  div
    setting-segmented(
      name="playbar-progress-style" :aria-label="$t('setting__basic_playbar_progress_style')"
      :options="progressStyleOptions" :model-value="appSetting['common.playBarProgressStyle']"
      @update:model-value="updateSetting({'common.playBarProgressStyle': $event})")

//- P22：进度条样式管「进度条在哪」，这一排管「传输组在哪」，两者正交。
//- 并成六选一会让语义混在一条控件里，也把分段控件撑到六段。
dd
  h3#basic_playbar_play_btns_position {{ $t('setting__basic_playbar_play_btns_position') }}
  div
    setting-segmented(
      name="playbar-play-btns-position" :aria-label="$t('setting__basic_playbar_play_btns_position')"
      :options="playBtnsPositionOptions" :model-value="appSetting['common.playBarPlayBtnsPosition']"
      @update:model-value="updateSetting({'common.playBarPlayBtnsPosition': $event})")

ThemeEditModal(v-model="isShowThemeEditModal" :theme-id="editThemeId" @submit="handleRefreshTheme")
</template>

<script>
import { computed, ref, watch, shallowReactive } from '@common/utils/vueTools'
import { windowSizeList, isFullscreen, themeId } from '@renderer/store'
import { useI18n } from '@root/lang'
import { getSystemFonts } from '@renderer/utils/ipc'
import { dialog } from '@renderer/plugins/Dialog'

import ThemeEditModal from './ThemeEditModal/index.vue'
import SettingSegmented from './SettingSegmented.vue'
import BrandGlyph from '@renderer/components/layout/Toolbar/BrandGlyph.vue'
import ApplicationIconPicker from './ApplicationIconPicker.vue'
import { isWin } from '@common/utils'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { getThemes, applyTheme, buildBgUrl } from '@renderer/store/utils'

export default {
  name: 'SettingAppearance',
  components: {
    ThemeEditModal,
    SettingSegmented,
    BrandGlyph,
    ApplicationIconPicker,
  },
  setup() {
    const t = useI18n()

    const defaultThemesRaw = shallowReactive([])
    const defaultThemes = computed(() => {
      return defaultThemesRaw.map(theme => ({ ...theme, isDefault: true, name: t('theme_' + theme.id) }))
    })
    const userThemes = shallowReactive([])
    const allThemes = computed(() => {
      return [...defaultThemes.value, ...userThemes]
    })

    let dataPath = ''
    const init = () => {
      getThemes((info) => {
        dataPath = info.dataPath
        defaultThemesRaw.splice(0, defaultThemesRaw.length, ...info.themes.map(t => {
          return {
            id: t.id,
            styles: {
              // P33：色块优先取 extInfo 的 --color-theme —— 中性主题派生出来的值不能用
              // （默认白派生 = 墨黑，默认黑派生 = 中灰，两块摆在一起正好反着）
              '--color-primary-theme': t.config.extInfo['--color-theme'] ?? t.config.themeColors['--color-theme'],
              '--background-image-theme': t.config.extInfo['--background-image'],
            },
          }
        }))
        userThemes.splice(0, userThemes.length, ...info.userThemes.map(t => {
          return {
            id: t.id,
            name: t.name,
            styles: {
              '--color-primary-theme': t.config.themeColors['--color-theme'],
              '--background-image-theme': t.config.extInfo['--background-image'] == 'none'
                ? 'none'
                : buildBgUrl(t.config.extInfo['--background-image'], info.dataPath),
            },
          }
        }))
      })
    }
    const editThemeId = ref('')
    const handleEditTheme = (theme) => {
      if (theme?.isDefault) return
      if (!theme && userThemes.length >= 10) {
        void dialog({
          message: t('theme_max_tip'),
          confirmButtonText: t('alert_button_text'),
        })
        return
      }
      editThemeId.value = theme ? theme.id : ''
      isShowThemeEditModal.value = true
    }
    const handleRefreshTheme = () => {
      init()
    }
    init()
    const toggleTheme = (theme) => {
      if (themeId.value == theme.id) return
      themeId.value = theme.id
      applyTheme(theme.id, appSetting['theme.lightId'], appSetting['theme.darkId'], dataPath)
      updateSetting({ 'theme.id': theme.id })
    }

    watch(() => [appSetting['theme.lightId'], appSetting['theme.darkId']], () => {
      // P56：自动档已从色板上移除，亮/暗主题的预置不再需要重算色块预览；
      // 这里保留监听是为了旧存档（theme.id == 'auto'）仍能在改预置后重绘。
      if (themeId.value != 'auto') return
      getThemes(() => {
        applyTheme('auto', appSetting['theme.lightId'], appSetting['theme.darkId'], dataPath)
      })
    })
    const isShowThemeEditModal = ref(false)

    const systemFontList = ref([])
    const fontList = computed(() => {
      return [{ id: '', label: t('setting__desktop_lyric_font_default') }, ...systemFontList.value]
    })
    void getSystemFonts().then(fonts => {
      systemFontList.value = fonts.map(f => ({ id: f, label: f.replace(/(^"|"$)/g, '') }))
    })

    const fonts = computed(() => {
      if (!appSetting['common.font']) return ['', '']
      let [f1 = '', f2 = ''] = appSetting['common.font'].split(',')
      return [f1.trim(), f2.trim()]
    })
    const updateFonts = (font1, font2) => {
      let font = []
      if (font1) font.push(font1)
      if (font2) font.push(font2)
      updateSetting({ 'common.font': font.join(', ') })
    }

    const windowSizeOptions = computed(() => windowSizeList.map(item => ({
      value: item.id,
      label: t('setting__basic_window_size_' + item.name),
    })))
    const fontSizeOptions = computed(() => [14, 15, 16, 17, 18, 19].map(size => ({
      value: size,
      label: t(`setting__basic_font_size_${size}px`),
    })))
    const sourceNameTypes = computed(() => {
      return [
        { value: 'real', label: t('setting__basic_sourcename_real') },
        { value: 'alias', label: t('setting__basic_sourcename_alias') },
      ]
    })
    const controlBtnPositionList = computed(() => {
      return [
        { value: 'left', label: t('setting__basic_control_btn_position_left') },
        { value: 'right', label: t('setting__basic_control_btn_position_right') },
      ]
    })
    const progressStyleOptions = computed(() => {
      return [
        { value: 'mini', label: t('setting__basic_playbar_progress_style_mini') },
        { value: 'middle', label: t('setting__basic_playbar_progress_style_middle') },
        { value: 'full', label: t('setting__basic_playbar_progress_style_full') },
      ]
    })
    const playBtnsPositionOptions = computed(() => {
      return [
        { value: 'right', label: t('setting__basic_playbar_play_btns_position_right') },
        { value: 'center', label: t('setting__basic_playbar_play_btns_position_center') },
      ]
    })
    // 顺序：前五套是 P27 已有的母题，「撑满」来自托盘候选板。
    // P56 删掉「白底蓝符 / 无描边」：两者在顶栏都是单色 currentColor，
    // 退化成与「双音符 / 线稿」同一副几何，留在选择器里等于两格点了没反应。
    const iconStyleOptions = computed(() => {
      return [
        { value: 'sonar', label: t('setting__icon_style_sonar') },
        { value: 'note', label: t('setting__icon_style_note') },
        { value: 'outline', label: t('setting__icon_style_outline') },
        { value: 'wave', label: t('setting__icon_style_wave') },
        { value: 'disc', label: t('setting__icon_style_disc') },
        { value: 'single', label: t('setting__icon_style_single') },
        { value: 'bold', label: t('setting__icon_style_bold') },
      ]
    })

    return {
      appSetting,
      updateSetting,
      userThemes,
      allThemes,
      fonts,
      updateFonts,
      isShowThemeEditModal,
      fontList,
      isFullscreen,
      toggleTheme,
      themeId,
      handleRefreshTheme,
      editThemeId,
      handleEditTheme,
      windowSizeOptions,
      fontSizeOptions,
      sourceNameTypes,
      controlBtnPositionList,
      progressStyleOptions,
      playBtnsPositionOptions,
      iconStyleOptions,
      applicationIconOnWindows: isWin,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.theme {
  display: flex;
  flex-flow: row wrap;
  margin-bottom: -20px;

  .themeItem {
    display: flex;
    flex-flow: column nowrap;
    align-items: center;
    cursor: pointer;
    margin-right: @space-2;
    transition: .3s ease;
    transition-property: color, opacity;
    margin-bottom: 18px;
    width: 86px;

    &:hover {
      opacity: .7;
    }

    &:last-child {
      margin-right: 0;
    }

    &.active {
      color: var(--color-primary-font-active);
      .bg {
        border-color: var(--color-primary-font-active);
      }

      &:hover {
        opacity: 1;
      }
    }

    .bg {
      display: block;
      width: 36px;
      height: 36px;
      margin-bottom: 5px;
      border: 2Px solid transparent;
      padding: 2Px;
      transition: border-color .3s ease;
      border-radius: @radius-rect;
      &:after {
        display: block;
        content: ' ';
        width: 100%;
        height: 100%;
        border-radius: @radius-rect;
        background-position: center;
        background-size: cover;
        background-repeat: no-repeat;
        background-color: var(--color-primary-theme);
        background-image: var(--background-image-theme);
        // P33：中性主题的色块可能是纯白（默认白），白块压在白卡上没有边界 ——
        // 统一给色块一圈内描边，浅色主题都能立住
        box-shadow: inset 0 0 0 1px var(--color-line-strong);
      }
    }

    .label {
      width: 100%;
      text-align: center;
      height: 1.2em;
    }

    &.add {
      >.bg {
        &:after {
          content: none;
        }
        .bgContent {
          transition: .3s ease;
          transition-property: border, color;
          box-sizing: border-box;
          border: 1Px dashed var(--color-primary-light-100-alpha-300);
          color: var(--color-primary-light-100-alpha-300);
          position: relative;
          height: 100%;
          overflow: hidden;
          border-radius: @radius-rect;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .icon {
          width: 66%;
          height: auto;
        }
      }
      .label {
        color: var(--color-primary-dark-100-alpha-300);
      }
    }

  }
}

/* P27：图标风格选择器。刻意和主题选择器同构（方块 + 下方标签 + 选中强调色），
   但方块里放的是真实 BrandGlyph 组件（22px），预览即所见 —— 20px 顶栏里长什么样，
   这里就长什么样，不用切回主界面验证。 */
.iconList {
  display: flex;
  flex-flow: row wrap;
  gap: @space-1 @space-25;
}

.iconItem {
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  min-width: 64px;
  padding: @space-05 @space-1 0;
  cursor: pointer;
  color: var(--color-font-label);
  border-radius: @radius-control;
  transition: .3s ease;
  transition-property: color, opacity;

  &:hover {
    opacity: .7;
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary-font-active);
    outline-offset: 2px;
  }

  &.active {
    color: var(--color-primary-font-active);

    .iconBox {
      border-color: var(--color-primary-font-active);
      background-color: var(--color-selected);
    }

    &:hover {
      opacity: 1;
    }
  }
}

.iconBox {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  margin-bottom: 5px;
  box-sizing: border-box;
  border: 2Px solid transparent;
  border-radius: @radius-control;
  background-color: var(--color-main-background);
  transition: .3s ease;
  transition-property: border-color, background-color;
}

.iconLabel {
  font-size: var(--den-fs-label);
  line-height: 1.3;
  white-space: nowrap;
}

.lockedHint {
  margin: @space-2 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}
</style>
