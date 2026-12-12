<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-23; preview text by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- P26：这一卡原来是「三项开关 + 对齐三选一」，改造成完整的「歌词显示」——
     参照 Folia 的歌词样式页：先给一块实时预览，再按字体 / 字号 / 行距 / 切行过渡 /
     对齐 / 显示项逐条排。预览块与播放详情页歌词共用同一套 CSS 变量名（--pv-* 与
     --playDetail-lrc-* 一一对应），所以预览不是另画一张示意图，而是同一套规则的小号实例：
     改哪一档，预览立刻跟着变，不用切到播放页反复对照。
     注意本文件是 CSS Modules（$style），pug 里的静态 class 不会被映射，只能写 :class。
     原来那张卡的三个开关（缩放当前行 / 延迟滚动 / 拖拽进度）都还在，并进「显示项」折列。 -->
<template lang="pug">
dt#play_detail {{ $t('setting__play_detail') }}

//- The header and settings panel use the same layout labels and stored value.
dd
  h3#play_detail_layout {{ $t('setting__play_detail_layout') }}
  div
    setting-segmented(
      name="play-detail-layout" :aria-label="$t('setting__play_detail_layout')"
      :options="layoutOptions" :model-value="selectedLayout"
      @update:model-value="updateSetting({'playDetail.layout': $event})")
    p(:class="$style.lockedHint") {{ $t('setting__play_detail_layout_tip') }}
    div(v-if="selectedLayout === 'vinyl'" :class="$style.spinSetting" :title="$t('setting__play_detail_vinyl_spin_tip')")
      base-checkbox(
        id="setting_play_detail_vinyl_spin" :model-value="appSetting['playDetail.vinyl.spin']"
        :label="$t('setting__play_detail_vinyl_spin')"
        @update:model-value="updateSetting({'playDetail.vinyl.spin': $event})")

//- The optional lyric stage remains independent of the page layout.
dd
  h3#lyric_stage {{ $t('setting_lyric_stage') }}
  div
    setting-segmented(
      name="lyric-stage" :aria-label="$t('setting_lyric_stage')"
      :options="stageOptions" :model-value="appSetting['playDetail.stage.mode']"
      @update:model-value="updateSetting({'playDetail.stage.mode': $event})")
    p(:class="$style.lockedHint") {{ $t('setting_lyric_stage_tip') }}

//- ⓪-3 舞台动效：和上面的舞台模式正交 —— mode 决定字怎么排，fx 决定画面里还有什么在动
dd
  h3#lyric_stage_fx {{ $t('setting_lyric_stage_fx') }}
  div
    setting-segmented(
      name="lyric-stage-fx" :aria-label="$t('setting_lyric_stage_fx')"
      :options="stageFxOptions" :model-value="appSetting['playDetail.stage.fx']"
      @update:model-value="updateSetting({'playDetail.stage.fx': $event})")
    p(:class="$style.lockedHint") {{ $t('setting_lyric_stage_fx_tip') }}

//- ① 实时预览：上一行 / 当前行 + 副行 / 下一行
dd
  h3#lyric_preview {{ $t('setting_lyric_preview') }}
  div
    div(:class="$style.preview" data-lyric-preview :style="previewStyle")
      div(:class="$style.pvRow")
        div 黄昏在玻璃上落座
      div(:class="[$style.pvRow, $style.pvActive]")
        div 风把晚霞吹成了和弦
        div(:class="$style.pvSub") 風が夕焼けを和音に変える
      div(:class="$style.pvRow")
        div 一盏灯接住了余音

//- ② 字体
dd
  h3#lyric_font {{ $t('setting_lyric_font') }}
  div
    setting-segmented(
      name="lyric-font" :aria-label="$t('setting_lyric_font')"
      :options="fontOptions" :model-value="appSetting['playDetail.style.font']"
      @update:model-value="updateSetting({'playDetail.style.font': $event})")

//- ③ 字号：70–200%，与 LRC 面板、详情页右键菜单共用同一个键
dd
  h3#lyric_size {{ $t('lyric_panel__font_size') }}
  div
    div(:class="$style.stepRow")
      button(:class="$style.stepBtn" type="button" :aria-label="$t('lyric_menu__size_dec')" data-lyric-size="dec" @click="fontSizeDown(5)" @contextmenu.prevent="fontSizeDown(1)") −
      span(:class="$style.value" data-lyric-size-value) {{ appSetting['playDetail.style.fontSize'] }}%
      button(:class="$style.stepBtn" type="button" :aria-label="$t('lyric_menu__size_add')" data-lyric-size="inc" @click="fontSizeUp(5)" @contextmenu.prevent="fontSizeUp(1)") ＋
      button(
        :class="$style.textBtn" type="button" data-lyric-size="reset"
        :disabled="appSetting['playDetail.style.fontSize'] === 100"
        @click="fontSizeReset"
      ) {{ $t('setting__play_detail_font_size_reset') }}

//- ④ 行距
dd
  h3#lyric_line_gap {{ $t('setting_lyric_line_gap') }}
  div
    setting-segmented(
      name="lyric-line-gap" :aria-label="$t('setting_lyric_line_gap')"
      :options="gapOptions" :model-value="appSetting['playDetail.style.lineGap']"
      @update:model-value="updateSetting({'playDetail.style.lineGap': $event})")

//- ⑤ 切行过渡
dd
  h3#lyric_fade {{ $t('setting_lyric_fade') }}
  div
    setting-segmented(
      name="lyric-fade" :aria-label="$t('setting_lyric_fade')"
      :options="fadeOptions" :model-value="appSetting['playDetail.style.fade']"
      @update:model-value="updateSetting({'playDetail.style.fade': $event})")

//- ⑥ 对齐：原来是三个 base-checkbox（原生圆点），与同页分段控件是两种「单选」语言
dd
  h3#play_detail_align {{ $t('setting__play_detail_align') }}
  div
    setting-segmented(
      name="lyric-align" :aria-label="$t('setting__play_detail_align')"
      :options="alignOptions" :model-value="appSetting['playDetail.style.align']"
      @update:model-value="updateSetting({'playDetail.style.align': $event})")

//- ⑦ 显示项：八个开关折成 auto-fill 多列（P24 的纯开关 dd 结构）
dd
  h3#lyric_display {{ $t('lyric_panel__display') }}
  div
    div(:class="$style.switches")
      base-checkbox(
        id="setting_lyric_active_bold" :model-value="appSetting['playDetail.style.isActiveBold']"
        :label="$t('setting_lyric_active_bold')"
        @update:model-value="updateSetting({'playDetail.style.isActiveBold': $event})")
      base-checkbox(
        id="setting_play_detail_font_zoom_enable" :model-value="appSetting['playDetail.isZoomActiveLrc']"
        :label="$t('setting__play_detail_font_zoom')"
        @update:model-value="updateSetting({'playDetail.isZoomActiveLrc': $event})")
      base-checkbox(
        id="setting_lyric_translation" :model-value="appSetting['player.isShowLyricTranslation']"
        :label="$t('lyric_panel__translation')"
        @update:model-value="updateSetting({'player.isShowLyricTranslation': $event})")
      base-checkbox(
        id="setting_lyric_roma" :model-value="appSetting['player.isShowLyricRoma']"
        :label="$t('lyric_panel__roma')"
        @update:model-value="updateSetting({'player.isShowLyricRoma': $event})")
      base-checkbox(
        id="setting_lyric_karaoke" :model-value="appSetting['player.isPlayLxlrc']"
        :label="$t('lyric_panel__karaoke')"
        @update:model-value="updateSetting({'player.isPlayLxlrc': $event})")
      base-checkbox(
        id="setting_player_awap_lyric_trans_roma" :model-value="appSetting['player.isSwapLyricTranslationAndRoma']"
        :label="$t('setting__player_swap_lyric_trans_roma')"
        @update:model-value="updateSetting({'player.isSwapLyricTranslationAndRoma': $event})")
      base-checkbox(
        id="setting_play_detail_lyric_delayScroll" :model-value="appSetting['playDetail.isDelayScroll']"
        :label="$t('setting__play_detail_lyric_delay_scroll')"
        @update:model-value="updateSetting({ 'playDetail.isDelayScroll': $event })")
      base-checkbox(
        id="setting_play_detail_lyric_progress_enable" :model-value="appSetting['playDetail.isShowLyricProgressSetting']"
        :label="$t('setting__play_detail_lyric_progress')"
        @update:model-value="updateSetting({'playDetail.isShowLyricProgressSetting': $event})")
</template>

<script>
import { computed } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting, setPlayDetailLyricFont } from '@renderer/store/setting'
import { playerLayoutOptions, resolvePlayerLayout } from '@renderer/utils/playerLayout'
import SettingSegmented from './SettingSegmented.vue'

// 与 LyricPlayer.vue 里的三张表逐值一致：预览和正片必须同源，否则调完对不上
const FONT = {
  system: 'inherit',
  sans: '"Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif',
  serif: 'Georgia, "Songti SC", "SimSun", serif',
  mono: 'ui-monospace, "Cascadia Mono", Consolas, "SF Mono", monospace',
}
const GAP = {
  compact: { line: 1.2, pad: 0.32 },
  normal: { line: 1.36, pad: 0.42 },
  loose: { line: 1.6, pad: 0.56 },
}
const FADE = { off: 0, normal: 300, slow: 700 }

export default {
  name: 'SettingPlayDetail',
  components: { SettingSegmented },
  setup() {
    const t = useI18n()

    const layoutOptions = computed(() => playerLayoutOptions(t))
    const selectedLayout = computed(() => resolvePlayerLayout(appSetting['playDetail.layout']))
    const stageFxOptions = computed(() => [
      { value: 'off', label: t('setting_lyric_stage_fx_off') },
      { value: 'drift', label: t('setting_lyric_stage_fx_drift') },
      { value: 'firework', label: t('setting_lyric_stage_fx_firework') },
    ])
    const stageOptions = computed(() => [
      { value: 'off', label: t('setting_lyric_stage_off') },
      { value: 'still', label: t('setting_lyric_stage_still') },
      { value: 'classic', label: t('setting_lyric_stage_classic') },
      { value: 'fume', label: t('setting_lyric_stage_fume') },
      { value: 'hanabi', label: t('setting_lyric_stage_hanabi') },
    ])
    const fontOptions = computed(() => [
      { value: 'system', label: t('setting_lyric_font_system') },
      { value: 'sans', label: t('setting_lyric_font_sans') },
      { value: 'serif', label: t('setting_lyric_font_serif') },
      { value: 'mono', label: t('setting_lyric_font_mono') },
    ])
    const gapOptions = computed(() => [
      { value: 'compact', label: t('setting_lyric_gap_compact') },
      { value: 'normal', label: t('setting_lyric_gap_normal') },
      { value: 'loose', label: t('setting_lyric_gap_loose') },
    ])
    const fadeOptions = computed(() => [
      { value: 'off', label: t('setting_lyric_fade_off') },
      { value: 'normal', label: t('setting_lyric_fade_normal') },
      { value: 'slow', label: t('setting_lyric_fade_slow') },
    ])
    const alignOptions = computed(() => [
      { value: 'left', label: t('setting__play_detail_align_left') },
      { value: 'center', label: t('setting__play_detail_align_center') },
      { value: 'right', label: t('setting__play_detail_align_right') },
    ])

    // 预览基准 13px：预览框只有 132 高，200% 也得让当前行完整落在框里，
    // 所以基准比正片（16px 起算）小一号，比例关系保持一致
    const previewStyle = computed(() => {
      const gap = GAP[appSetting['playDetail.style.lineGap']] ?? GAP.normal
      return {
        fontFamily: FONT[appSetting['playDetail.style.font']] ?? 'inherit',
        fontSize: (13 * appSetting['playDetail.style.fontSize'] / 100).toFixed(2) + 'px',
        textAlign: appSetting['playDetail.style.align'],
        '--pv-line': String(gap.line),
        '--pv-pad': String(gap.pad),
        '--pv-fade': (FADE[appSetting['playDetail.style.fade']] ?? 300) + 'ms',
        '--pv-weight': appSetting['playDetail.style.isActiveBold'] ? '600' : '400',
      }
    })

    // 与 LRC 面板同一套夹取：70–200，右键一次 1
    const fontSizeUp = (step) => {
      if (appSetting['playDetail.style.fontSize'] >= 200) return
      setPlayDetailLyricFont(Math.min(appSetting['playDetail.style.fontSize'] + step, 200))
    }
    const fontSizeDown = (step) => {
      if (appSetting['playDetail.style.fontSize'] <= 70) return
      setPlayDetailLyricFont(Math.max(appSetting['playDetail.style.fontSize'] - step, 70))
    }
    const fontSizeReset = () => { setPlayDetailLyricFont(100) }

    return {
      t,
      appSetting,
      updateSetting,
      layoutOptions,
      selectedLayout,
      stageOptions,
      stageFxOptions,
      fontOptions,
      gapOptions,
      fadeOptions,
      alignOptions,
      previewStyle,
      fontSizeUp,
      fontSizeDown,
      fontSizeReset,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.spinSetting { margin-top: 8px; }

/* 预览框：底色用画布色（播放详情页歌词背后就是它），三行都按当前设置渲染。
   高度写死 132 + 纵向居中 + overflow hidden：三行加起来在 140% 时已经 150 高，
   200% 更高，让它从上下两头均匀裁掉（真实歌词界面本来也是上下渐隐），
   而不是把整张卡片往下顶——改一档下拉，页面不跟着跳。 */
.preview {
  box-sizing: border-box;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  width: 100%;
  max-width: 560px;
  height: 132px;
  padding: 10px 14px;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  background-color: var(--color-canvas);
  line-height: 1.4;

  * {
    box-sizing: border-box;
  }
}

.pvRow {
  padding: calc(15px * var(--pv-pad, .42)) 0;
  line-height: var(--pv-line, 1.36);
  color: var(--color-font-label);
  overflow-wrap: break-word;
  transition: color var(--pv-fade, .3s) ease;
}

.pvActive {
  color: var(--color-primary-dark-200);
  font-weight: var(--pv-weight, 600);
}

/* 副行永远次要色：不能被当前行的主色继承过去，否则翻译比原文还亮 */
.pvSub {
  margin-top: 4px;
  font-size: .8em;
  font-weight: 400;
  color: var(--color-font-label);
}

/* 字号步进：与卡片里其它控件同高，不额外把卡片拉高 */
.stepRow {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: 6px;
}

.stepBtn {
  width: var(--den-bar-ctrl-h);
  height: var(--den-bar-ctrl-h);
  padding: 0;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  color: var(--color-font);
  font-size: var(--den-fs-label);
  line-height: 1;
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
}

/* 数值槽 52 居中：连点 −/＋ 时数字不左右跳 */
.value {
  width: 52px;
  text-align: center;
  font-size: var(--den-fs-label);
  font-variant-numeric: tabular-nums;
  color: var(--color-font);
}

.textBtn {
  height: var(--den-bar-ctrl-h);
  padding: 0 10px;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-label);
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

.lockedHint {
  margin: 6px 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
}

/* 显示项：8 个开关折成 auto-fill 多列（与 P24 的纯开关 dd 同一规则），
   内宽不够时自动回到单列，不会把长文案挤成两行 */
.switches {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(196px, 1fr));
  gap: 8px 16px;
  align-items: center;
}
</style>
