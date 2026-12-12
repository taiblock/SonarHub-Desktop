<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <div :class="$style.controlBtn" data-p19="tools">
    <!-- <common-volume-bar /> -->
    <button
      type="button"
      :class="[$style.titleBtn, { [$style.disabled]: !hasMusic }]"
      :aria-label="$t('player__add_music_to')"
      :aria-disabled="hasMusic ? null : 'true'"
      data-p19="tool-add"
      @click="addMusicTo"
    >
      <svg viewBox="0 0 512 512" width="16" height="16" aria-hidden="true" focusable="false">
        <use xlink:href="#icon-add-2" />
      </svg>
    </button>
    <!-- 收藏爱心：当前播放的歌在「我的收藏」里时显示红色，单击收藏/取消收藏。
         状态源与任务栏同步（usePlayStatus）一致：checkListExistMusic + 当前歌曲与 myListUpdate 事件 -->
    <button
      type="button"
      :class="[$style.titleBtn, { [$style.collected]: isCollected, [$style.disabled]: !hasMusic }]"
      :aria-label="isCollected ? $t('player__uncollect') : $t('player__collect')"
      :aria-pressed="isCollected ? 'true' : 'false'"
      :title="isCollected ? $t('player__uncollect') : $t('player__collect')"
      data-p19="tool-collect"
      @click="toggleCollect"
    >
      <!-- viewBox 原来写的是 artboard 830.33×740.22，而 icon-love 的画笔坐标只有
           0…444.86 × 0…391.22：同一条路径被缩到 8.6×7.5 且贴在 16×16 框的左上角，
           与左边「加入歌单」那颗爱心（墨迹 13.25×11.65）既不同尺寸也对不上中线。
           这里把 viewBox 收到图形外框，尺寸按邻居的墨迹框给 13.2×11.6（等比 1.137），
           垂直居中由 .titleBtn 的 flex 居中负责。 -->
      <svg viewBox="0 0 444.88 391.22" width="13.2" height="11.6" aria-hidden="true" focusable="false">
        <use xlink:href="#icon-love" />
      </svg>
    </button>
    <!-- P19 语义变更：这颗键原来是「桌面歌词一键开关」，现在是**歌词面板**入口（单击）。
         桌面歌词的开/关搬到面板里；这里保留 on/off 双态图标（面板里是开的时候，说明歌词已在屏上）。
         右击 = 锁定桌面歌词，沿用旧手感；但右击提示不再拼进 aria-label（见 useToggleDesktopLyric） -->
    <button
      ref="dom_lrcBtn"
      type="button"
      :class="[$style.titleBtn, { [$style.lrcOn]: appSetting['desktopLyric.enable'], [$style.lrcOpen]: isShowPanel }]"
      :aria-label="appSetting['desktopLyric.enable'] ? $t('player__desktop_lyric_off') : $t('player__desktop_lyric_on')"
      aria-haspopup="dialog"
      :aria-expanded="isShowPanel ? 'true' : 'false'"
      :aria-description="lockHint"
      data-p19="tool-lrc"
      @click="togglePanel"
      @contextmenu.prevent="toggleLockDesktopLyric"
    >
      <svg v-show="appSetting['desktopLyric.enable']" viewBox="0 0 512 512" width="16" height="16" aria-hidden="true" focusable="false">
        <use xlink:href="#icon-desktop-lyric-on" />
      </svg>
      <svg v-show="!appSetting['desktopLyric.enable']" viewBox="0 0 512 512" width="16" height="16" aria-hidden="true" focusable="false">
        <use xlink:href="#icon-desktop-lyric-off" />
      </svg>
    </button>
    <!-- P30：独立的「全局歌词」入口。LRC 键点开的是歌词面板，桌面歌词窗的开关藏在面板里；
         这里补一枚可直接切换桌面歌词窗的文字键（P3 原有、P18 详情页重做时移除），
         与 LRC 键共用 appSetting['desktopLyric.enable'] 一份状态，不引入第二份 -->
    <button
      type="button"
      :class="[$style.globalLyricBtn, { [$style.globalLyricOn]: appSetting['desktopLyric.enable'] }]"
      :aria-label="appSetting['desktopLyric.enable'] ? $t('player__global_lyric_off') : $t('player__global_lyric_on')"
      :aria-pressed="appSetting['desktopLyric.enable'] ? 'true' : 'false'"
      :title="appSetting['desktopLyric.enable'] ? $t('player__global_lyric_off') : $t('player__global_lyric_on')"
      data-p19="tool-global-lyric"
      @click="toggleDesktopLyric"
    >{{ $t('player__global_lyric') }}</button>
    <!-- P42：Folia 式花式歌词舞台入口。舞台只在播放详情页里渲染（LyricStage 在
         PlayDetail/index.vue），所以从底栏切到非 off 档时顺手展开详情，否则点了看不到效果。
         与 P40 详情页的 ✦ 舞台键共用同一份 playDetail.stage.mode，不建立第二份状态。 -->
    <button
      type="button"
      :class="[$style.globalLyricBtn, { [$style.stageOn]: stageMode !== 'off' }]"
      :aria-label="stageBarLabel"
      :title="stageBarLabel"
      :aria-pressed="stageMode !== 'off' ? 'true' : 'false'"
      data-p42="bar-stage"
      ignore-tip
      @click="showStage"
    >✦ {{ $t('player__stage_toggle') }}·{{ $t('setting_lyric_stage_' + stageMode) }}</button>
    <!-- P42：明确的「歌词」文字键，点开 Folia 式歌词面板（与 LRC 图标键同一份 isShowPanel；
         图标键保留右键锁定桌面歌词的老手感，文字键给不认图标的人一个直白入口） -->
    <button
      ref="dom_lyricTextBtn"
      type="button"
      :class="[$style.globalLyricBtn, { [$style.globalLyricOn]: isShowPanel }]"
      :aria-label="$t('player__lyric_short')"
      :title="$t('player__lyric_short')"
      :aria-expanded="isShowPanel ? 'true' : 'false'"
      data-p42="bar-lyric"
      ignore-tip
      @click="togglePanel"
    >{{ $t('player__lyric_short') }}</button>
    <!-- M1：睡眠定时。放在音量之前 —— 它和音量同属「听感控制」，
         而播放模式是「听什么」，两者不该挨着 -->
    <common-sleep-timer-btn />
    <common-volume-btn size="bar" />
    <common-toggle-play-mode-btn size="bar" />
    <!-- M10：播放队列抽屉。放在播放模式之后 —— 从左到右是「听什么 → 听多久 → 多大声 → 顺序 → 队列」，
         队列是这一组里唯一打开面板的，收在末尾不挡常用键 -->
    <button
      type="button"
      :class="$style.titleBtn"
      :aria-label="$t('player__queue')"
      :title="$t('player__queue')"
      aria-haspopup="dialog"
      :aria-expanded="isShowQueue ? 'true' : 'false'"
      data-p19="tool-queue"
      @click="isShowQueue = !isShowQueue"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M4 6.5h9M4 12h9M4 17.5h6" />
        <path d="M16.5 10.5l4.5 3-4.5 3z" fill="currentColor" stroke="none" />
      </svg>
    </button>
    <lyric-panel v-model:show="isShowPanel" :trigger-el="dom_lrcBtn" :extra-trigger-el="dom_lyricTextBtn" />
    <common-player-queue v-model:show="isShowQueue" />
    <common-list-add-modal v-model:show="isShowAddMusicTo" :music-info="playMusicInfo.musicInfo" />
  </div>
</template>

<script>
import { computed, ref, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { throttle } from '@common/utils'
import { useI18n } from '@renderer/plugins/i18n'
import useToggleDesktopLyric from '@renderer/utils/compositions/useToggleDesktopLyric'
import { musicInfo, playMusicInfo } from '@renderer/store/player/state'
import { loveList } from '@renderer/store/list/state'
import { addListMusics, removeListMusics, checkListExistMusic } from '@renderer/store/list/action'
import { setShowPlayerDetail } from '@renderer/store/player/action'
import { appSetting, updateSetting } from '@renderer/store/setting'
import LyricPanel from './LyricPanel.vue'

export default {
  components: {
    LyricPanel,
  },
  setup() {
    const t = useI18n()
    const isShowAddMusicTo = ref(false)
    const isShowPanel = ref(false)
    const isShowQueue = ref(false)
    const dom_lrcBtn = ref(null)
    const dom_lyricTextBtn = ref(null)
    const {
      toggleDesktopLyric,
      toggleLockDesktopLyric,
      toggleLockDesktopLyricHint,
    } = useToggleDesktopLyric()

    // 空态：加歌单按钮置灰但保留在 Tab 序列里；音量 / 播放模式 / 歌词面板不禁用
    const hasMusic = computed(() => !!musicInfo.id)

    // 收藏爱心：当前播放的歌是否在「我的收藏」里。
    // 取当前歌的写法与 core/player/action.ts 的 collectMusic 保持一致（兼容带 progress 的播放信息包装）
    const collectState = ref({ id: null, selected: false })
    let refreshSeq = 0
    let trackEpoch = 0
    let mounted = true
    const pending = new Set()
    const playingMusic = computed(() => {
      const info = playMusicInfo.musicInfo
      if (!info) return null
      return 'progress' in info ? info.metadata.musicInfo : info
    })
    const isCollected = computed(() => collectState.value.id === playingMusic.value?.id && collectState.value.selected)
    const updateCollectStatus = async() => {
      if (!mounted) return
      const req = ++refreshSeq
      const id = playingMusic.value?.id
      if (id == null) return
      try {
        const selected = !!(await checkListExistMusic(loveList.id, id))
        if (mounted && req === refreshSeq && playingMusic.value?.id === id) {
          collectState.value = { id, selected }
        }
      } catch (err) {
        if (mounted && req === refreshSeq) console.warn('[playbar] 收藏状态查询失败', err)
      }
    }
    const throttleCollectUpdate = throttle(updateCollectStatus)
    const toggleCollect = async() => {
      const song = playingMusic.value
      const epoch = trackEpoch
      if (!mounted || !hasMusic.value || song?.id == null || pending.has(song.id)) return
      pending.add(song.id)
      try {
        // Re-read the clicked track. The heart may still be refreshing after a track/window change.
        const exists = await checkListExistMusic(loveList.id, song.id)
        if (!mounted || trackEpoch !== epoch || playingMusic.value?.id !== song.id) return
        if (exists) await removeListMusics({ listId: loveList.id, ids: [song.id] })
        else await addListMusics(loveList.id, [song])
        await updateCollectStatus()
      } catch (err) {
        if (mounted) console.warn('[playbar] 收藏操作失败', err)
      } finally {
        pending.delete(song.id)
      }
    }
    watch(() => playingMusic.value?.id, () => {
      ++trackEpoch
      collectState.value = { id: null, selected: false }
      void updateCollectStatus()
    }, { flush: 'sync', immediate: true })
    window.app_event.on('myListUpdate', throttleCollectUpdate)
    onBeforeUnmount(() => {
      mounted = false
      window.app_event.off('myListUpdate', throttleCollectUpdate)
    })

    // P42：舞台档位与详情页 P40 那颗键共用同一份 setting，顺序一致。
    const STAGE_MODES = ['off', 'still', 'classic', 'fume', 'hanabi']
    const stageMode = computed(() => {
      const value = appSetting['playDetail.stage.mode']
      return STAGE_MODES.includes(value) ? value : 'off'
    })
    const stageBarLabel = computed(() => `${t('player__stage_global')}：${t('setting_lyric_stage_' + stageMode.value)}`)
    const showStage = () => {
      const index = STAGE_MODES.indexOf(stageMode.value)
      const next = STAGE_MODES[(index + 1) % STAGE_MODES.length]
      updateSetting({ 'playDetail.stage.mode': next })
      // 切到非 off 档但详情层没开：舞台只渲染在详情页里，不展开等于点了没反应。
      if (next !== 'off') setShowPlayerDetail(true)
    }

    const addMusicTo = () => {
      if (!hasMusic.value) return
      isShowAddMusicTo.value = true
    }
    const togglePanel = () => {
      isShowPanel.value = !isShowPanel.value
    }

    return {
      appSetting,
      isShowAddMusicTo,
      isShowPanel,
      isShowQueue,
      dom_lrcBtn,
      dom_lyricTextBtn,
      hasMusic,
      isCollected,
      toggleCollect,
      stageMode,
      stageBarLabel,
      showStage,
      lockHint: toggleLockDesktopLyricHint,
      toggleDesktopLyric,
      toggleLockDesktopLyric,
      addMusicTo,
      togglePanel,
      playMusicInfo,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P19：工具组 4 颗统一 28×28 命中格、图标 16、gap 6（原来 24 宽 / gap 10 / opacity .6）。
   24 → 28 是为了过 28 的命中下限；opacity .6 在最深的主题上把 --color-button-font 压到
   对比度 3 以下，读屏外的「看不清」也算无障碍问题，所以改成「用色不用透明度」——
   默认次要文字色，正好 4.5 以上 */
.controlBtn {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: var(--den-tool-gap);

  button {
    color: var(--color-font-label);
  }
}

.titleBtn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--den-tool-btn);
  height: var(--den-tool-btn);
  padding: 0;
  border: none;
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-font-label) !important;
  cursor: pointer;
  transition: color @transition-fast, background-color @transition-fast;

  svg {
    display: block;
  }

  &:hover {
    color: var(--color-font) !important;
    background-color: var(--color-hover);
  }
  &:active {
    transform: scale(.94);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: 1px;
  }
}

/* P30 全局歌词文字键：与 4 颗图标键同高（28），宽度随文字自适应。
   用描边胶囊而不是实心底，和「次要动作」一致；开态换强调色文字 + 淡底，
   与详情层底栏的桌面歌词胶囊同一套口径。 */
.globalLyricBtn {
  flex: none;
  height: var(--den-tool-btn);
  padding: 0 @space-2;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: color @transition-fast, border-color @transition-fast, background-color @transition-fast;

  &:hover {
    color: var(--color-font);
    border-color: var(--color-primary-alpha-500);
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
.globalLyricOn {
  color: var(--color-primary-dark-200);
  border-color: var(--color-primary-alpha-500);
}

/* P42 舞台键：开态和全局歌词共用同一组强调口径，仅多一层淡底方便一眼看出「舞台在跑」 */
.stageOn {
  color: var(--color-primary-dark-200);
  border-color: var(--color-primary-alpha-500);
  background-color: var(--color-selected);
}

/* 收藏态：爱心变红（跟随 Material red-500，不用主题强调色——用户口径是「红心」） */
.collected svg {
  color: @red-500 !important;
  &:hover {
    color: @red-600 !important;
  }
}

/* 桌面歌词开着：图标用强调色（面板里那个开关是同一条状态，两处颜色一致） */
.lrcOn svg {
  color: var(--color-primary-dark-200);
}

/* 面板开着：给按钮一层底色，指明「这个浮层是谁开的」 */
.lrcOpen {
  background-color: var(--color-selected) !important;
}

.disabled {
  opacity: .45;
  cursor: not-allowed;

  &:hover {
    background-color: transparent;
    color: var(--color-font-label) !important;
  }
  &:active {
    transform: none;
  }
}
</style>
