<template>
  <div ref="dom_root" :class="$style.history">
    <div :class="$style.header">
      <div :class="$style.headerInner">
        <h2 :class="$style.title">{{ $t('history') }}</h2>
        <div :class="$style.headerActions">
          <span v-if="state.totalPlays > 0" :class="$style.headerHint">
            {{ $t('history__total_plays_all', { num: state.totalPlays }) }}
          </span>
          <button
v-if="recent.length" type="button" :class="$style.manageBtn"
            data-history-manage :aria-pressed="managing" :disabled="pending" @click="toggleManage"
          >{{ $t(managing ? 'history__done' : 'history__manage') }}</button>
          <button
            v-if="recent.length > 0 || state.totalPlays > 0" :disabled="pending"
            type="button"
            :class="$style.textBtn"
            data-history-clear
            @click="handleClear"
          >{{ $t('history__clear') }}</button>
        </div>
      </div>
    </div>

    <div ref="dom_scroll" :class="$style.scroll">
      <!-- 内容列收在一个定宽容器里：窗口最大化后统计卡、热力图、最近播放三块一起居中，
           否则 2000px 宽的窗口里一行只有两头有字、中间全是空的，读起来没有任何结构 -->
      <div :class="$style.body">
        <!-- 概览：四个数字。都从事件流直接算，不做二次缓存 -->
        <div :class="$style.stats" data-history-stats>
          <div :class="$style.stat" data-stat="plays">
            <div :class="$style.statValue">{{ stat.totalPlays }}</div>
            <div :class="$style.statLabel">{{ $t('history__stat_plays') }}</div>
          </div>
          <div :class="$style.stat" data-stat="days">
            <div :class="$style.statValue">{{ stat.activeDays }}</div>
            <div :class="$style.statLabel">{{ $t('history__stat_days') }}</div>
          </div>
          <div :class="$style.stat" data-stat="streak">
            <div :class="[$style.statValue, { [$style.statValueDim]: stat.currentStreak === 0 }]">
              {{ stat.currentStreak }}
            </div>
            <div :class="$style.statLabel">
              {{ stat.currentStreak === 0 ? $t('history__stat_streak_none') : $t('history__stat_streak') }}
            </div>
          </div>
          <div :class="$style.stat" data-stat="peak">
            <div :class="[$style.statValue, { [$style.statValueDim]: peakHour == null }]">
              {{ peakHour == null ? '--' : peakHour }}
            </div>
            <div :class="$style.statLabel">{{ $t('history__stat_peak') }}</div>
          </div>
        </div>

        <!-- 热力图：53 周 × 7 天。窗口窄时横向滚动，不压缩格子 —— 格子小于 10px 就数不清了 -->
        <section :class="$style.section" data-history-heatmap>
          <div :class="$style.sectionHead">
            <h3 :class="$style.sectionTitle">{{ $t('history__heatmap') }}</h3>
            <div :class="$style.legend">
              <span>{{ $t('history__less') }}</span>
              <i v-for="lv in 5" :key="lv" :class="[$style.legendCell, $style['lv' + (lv - 1)]]" />
              <span>{{ $t('history__more') }}</span>
            </div>
          </div>

          <div :class="$style.heatmap">
            <!-- 每列是「周日 → 周六」，所以周一/三/五落在这 7 行里的第 2/4/6 行。
                 用 grid-row 显式指定，不要用 space-between 均分 —— 均分得到的是
                 「顶/中/底」，标签会贴到周日和周六两行上，读起来全错位 -->
            <div :class="$style.weekdays" aria-hidden="true">
              <span style="grid-row: 2">{{ $t('history__weekday_mon') }}</span>
              <span style="grid-row: 4">{{ $t('history__weekday_wed') }}</span>
              <span style="grid-row: 6">{{ $t('history__weekday_fri') }}</span>
            </div>
            <div :class="$style.heatmapBody">
              <div :class="$style.months" aria-hidden="true">
                <span
                  v-for="m in monthLabels" :key="m.week"
                  :class="$style.monthLabel"
                  :style="{ left: m.left + 'px' }"
                >{{ $t('history__month', { num: m.month }) }}</span>
              </div>
              <div ref="dom_cols" :class="$style.cols" data-history-grid :style="{ '--weeks': heatmap.weeks.length }">
                <div v-for="(week, wi) in heatmap.weeks" :key="wi" :class="$style.col">
                  <div
                    v-for="cell in week" :key="cell.date"
                    :class="[$style.cell, $style['lv' + cell.level], { [$style.cellFuture]: cell.future }]"
                    :data-date="cell.date"
                    :data-level="String(cell.level)"
                    :data-future="cell.future ? '1' : undefined"
                    :title="cellTitle(cell)"
                    @click="handleCellClick(cell)"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 最近播放：按曲目去重，每首一行。
             P57：改成榜单页同一套表格 —— 列头 + 行，行高、字号、悬停色全部走全局
             `.list / .list-item` 那套（榜单、歌单、下载页共用），不再自成一套卡片行。
             歌手/专辑原来是挤在歌名下面的一行小字，现在各占一列，和榜单同一竖轴。 -->
        <section :class="$style.section" data-history-recent>
          <div :class="$style.sectionHead">
            <h3 :class="$style.sectionTitle">{{ $t('history__recent') }}</h3>
            <span v-if="recent.length > 0" :class="$style.sectionHint">
              {{ $t('history__recent_count', { num: recent.length }) }}
            </span>
          </div>

          <div v-if="managing && recent.length" :class="$style.selectionBar" data-history-selection>
            <label>
              <input
type="checkbox" :checked="allSelected" :indeterminate="selectedCount > 0 && !allSelected"
                data-history-select-all :disabled="pending" @change="selectAll"
>
              {{ $t('history__select_all') }}
            </label>
            <span aria-live="polite">{{ $t('history__selected', { num: selectedCount }) }}</span>
            <button
type="button" data-history-remove-selected :class="$style.dangerBtn"
              :disabled="!selectedCount || pending" @click="confirmRemove(selection)"
            >{{ $t('history__remove') }}</button>
          </div>
          <div v-if="!state.loaded" :class="$style.empty">{{ $t('history__loading') }}</div>
          <common-empty-state
            v-else-if="recent.length === 0"
            data-history-empty
            icon="history"
            :title="$t('history__empty')"
            :hint="$t('history__empty_hint')"
          />
          <div v-else :class="$style.table">
            <div :class="$style.thead">
              <table>
                <thead>
                  <tr>
                    <th :class="$style.rankHead">#</th>
                    <th :class="$style.nameHead">{{ $t('music_name') }}</th>
                    <th class="nobreak" style="width: 22%;">{{ $t('music_singer') }}</th>
                    <th class="nobreak" style="width: 22%;">{{ $t('music_album') }}</th>
                    <th class="nobreak" style="width: 9%;">{{ $t('history__col_plays') }}</th>
                    <th class="nobreak" :class="$style.lastTime" style="width: 13%;">{{ $t('history__col_last') }}</th>
                    <!-- 删除按钮那一列：表头留空，行里也只有 hover 时才浮出叉号 -->
                    <th :class="$style.spacer" />
                  </tr>
                </thead>
              </table>
            </div>
            <ul class="list" :class="$style.list">
              <li
                v-for="(item, index) in visibleRecent" :key="item.id"
                class="list-item"
                :class="[$style.row, { active: isPlaying(item.id) }]"
                :style="{ height: rowHeight + 'px' }"
                :data-history-row="item.id"
                @click="managing ? toggleItem(item.id) : handlePlay(item)"
              >
                <!-- 序号列：正在播的那首换成均衡器条，与榜单同一处语义 -->
                <div class="list-item-cell no-select" :class="$style.rankCell" style="flex: 0 0 var(--history-rank-width);">
                  <input
v-if="managing" type="checkbox" :aria-label="item.name" :checked="selection.includes(item.id)"
                    :disabled="pending" :data-history-check="item.id" @click.stop @change="toggleItem(item.id)"
>
                  <span v-else-if="isPlaying(item.id)" :class="[$style.eq, { [$style.paused]: !isPlayingState }]" aria-hidden="true">
                    <i /><i /><i />
                  </span>
                  <span v-else>{{ index + 1 }}</span>
                </div>
                <div class="list-item-cell auto name">
                  <span :class="$style.cover">
                    <img v-if="item.pic" :src="item.pic" alt="" loading="lazy" @error="handleCoverError">
                    <svg v-else :class="$style.coverIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                      <circle cx="12" cy="12" r="8" />
                      <circle cx="12" cy="12" r="2" />
                    </svg>
                  </span>
                  <span class="select name" :aria-label="item.name" :title="item.name">{{ item.name }}</span>
                </div>
                <div class="list-item-cell" style="flex: 0 0 22%;">
                  <span class="select" :title="item.singer">{{ item.singer }}</span>
                </div>
                <div class="list-item-cell" style="flex: 0 0 22%;">
                  <span class="select" :title="item.albumName">{{ item.albumName }}</span>
                </div>
                <div class="list-item-cell" style="flex: 0 0 9%;">
                  <span class="no-select">{{ $t('history__plays_short', { num: item.plays }) }}</span>
                </div>
                <div class="list-item-cell" :class="$style.lastTime" style="flex: 0 0 13%;">
                  <span class="no-select">{{ formatTime(item.playedAt) }}</span>
                </div>
                <div :class="$style.removeCell" style="flex: 0 0 28px;">
                  <button
                    v-if="!managing" type="button" :class="$style.rowRemove" :disabled="pending" :title="$t('history__remove')"
                    :aria-label="$t('history__remove') + ': ' + item.name"
                    :data-history-remove="item.id"
                    @click.stop="confirmRemove([item.id])"
                  >
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              </li>
              <!-- 渐进渲染哨兵：滚近底部（400px 预载）时自动补下一批 -->
              <li v-if="!recentDone" ref="dom_recentSentinel" :class="$style.listSentinel" aria-hidden="true" />
            </ul>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { playMusicInfo, isPlay } from '@renderer/store/player/state'
import { isFullscreen } from '@renderer/store'
import { appSetting } from '@renderer/store/setting'
import { getFontSizeWithScreen } from '@renderer/utils'
import { DENSITY_PRESETS } from '@renderer/components/density'
import { setPlayMusicInfo } from '@renderer/store/player/action'
import { play, setMusicUrl } from '@renderer/core/player'
import { historyHeatmap, historyStats, playHistoryState, recentPlays, clearAllHistory, removeHistoryItems } from '@renderer/store/playHistory'
import { dialog } from '@renderer/plugins/Dialog'
import { useI18n } from '@renderer/plugins/i18n'
import useScrollTitle from '@renderer/utils/useScrollTitle'
import useProgressiveRender from '@renderer/utils/useProgressiveRender'

export default {
  name: 'History',
  setup() {
    const t = useI18n()
    const dom_scroll = ref(null)
    const dom_root = ref(null)
    const dom_cols = ref(null)

    useScrollTitle(computed(() => t('history')), dom_root)

    const state = playHistoryState
    const recent = recentPlays
    const heatmap = historyHeatmap
    const stat = historyStats
    const isPlayingState = isPlay

    // 行高必须与榜单/歌单逐像素一致：那边是虚拟列表按 fontSize × rowFactor 算出来的固定高，
    // 这边是普通列表，只能自己算同一个数。抄公式而不是写死 37 —— 字号与密度都是可调的。
    const rowHeight = computed(() => {
      const fontSize = isFullscreen.value ? getFontSizeWithScreen() : appSetting['common.fontSize']
      const density = appSetting['common.density'] ?? 'standard'
      return Math.ceil(fontSize * DENSITY_PRESETS[density].rowFactor)
    })

    // recent 上限 1000 行（PLAY_HISTORY_CAP），裸 v-for 一次挂 ~1.5 万节点，
    // 首进这一页会卡一下。渐进渲染：先挂 60 行，滚到底部附近自动续批。
    // 行内有封面图加载后的高度抖动，不适合虚拟滚动，分批挂载正合适。
    const { visible: visibleRecent, done: recentDone, sentinel: dom_recentSentinel } = useProgressiveRender(recent, { batch: 60 })

    // 最常收听的小时：只取峰值，不画 24 根柱子。
    // 24 根柱子好看但信息量只在这一根上，其余 23 根都是为了让它显得不那么孤单。
    const peakHour = computed(() => {
      const hours = stat.value.byHour
      let max = 0
      let index = -1
      for (let i = 0; i < hours.length; i++) {
        if (hours[i] > max) {
          max = hours[i]
          index = i
        }
      }
      return index < 0 ? null : `${String(index).padStart(2, '0')}:00`
    })

    // 月份标签。
    // 归属按「这一周的周三」算，而不是列首的周日：53 周窗口的第一列常常只含上个月的一两天
    // （比如 11/30 是周日），按周日归月会把整列标成「11 月」，而这一列 6/7 天是 12 月。
    // 列宽不是常量：格子跟着窗口宽度流动（见 .cols 的 1fr），所以间距必须实测，
    // 否则窗口一放大，标签还按窄窗口的列宽算，会和实际格子越错越远。
    const monthLabels = ref([])
    const measureMonthLabels = () => {
      const cols = dom_cols.value?.children
      const weeks = heatmap.value.weeks
      if (cols == null || cols.length < 2 || !weeks.length) {
        monthLabels.value = []
        return
      }
      const pitch = cols[1].getBoundingClientRect().left - cols[0].getBoundingClientRect().left
      const width = dom_cols.value.getBoundingClientRect().width
      if (pitch <= 0) return
      // 「12 月」这类标签最宽约 24px，留 4px 呼吸位。放不下就跳过这一格：
      // 宁可少标一个月，也不能让两个字叠在一起
      const LABEL_W = 28
      const out = []
      let lastMonth = -1
      let lastRight = -Infinity
      for (let w = 0; w < weeks.length; w++) {
        const mid = weeks[w][3]
        if (mid == null) continue
        const month = Number(mid.date.slice(5, 7))
        if (month === lastMonth) continue
        lastMonth = month
        let left = Math.round(w * pitch)
        // 最后一列贴着卡片右边缘：不让它按列起点画，否则标签会顶出去撑出横向滚动条。
        // 往左挪到刚好放得下的位置，最多偏十几像素，肉眼看还是这一片区的标签
        if (left + LABEL_W > width) left = Math.round(width - LABEL_W)
        if (left - lastRight < 0) continue
        out.push({ week: w, month, left })
        lastRight = left + LABEL_W
      }
      monthLabels.value = out
    }

    let ro_cols = null
    onMounted(() => {
      measureMonthLabels()
      ro_cols = new ResizeObserver(measureMonthLabels)
      if (dom_cols.value != null) ro_cols.observe(dom_cols.value)
    })
    onBeforeUnmount(() => {
      ro_cols?.disconnect()
      ro_cols = null
    })
    // 数据是异步加载的：挂载时 weeks 还是空的，等数据到了再量一次。
    // 只用 ResizeObserver 不够 —— 数据补齐时列数不变、宽度不抖，它不会触发。
    watch(() => heatmap.value.weeks.length, () => { void nextTick(measureMonthLabels) })

    const isPlaying = (id) => {
      const current = playMusicInfo.musicInfo
      return current != null && 'id' in current && current.id === id
    }

    // P57：歌手与专辑各占一列后，这里不再拼「歌手 · 专辑」的一行小字

    const pad2 = n => (n < 10 ? '0' + n : String(n))
    const formatTime = (ts) => {
      const d = new Date(ts)
      const now = new Date()
      const sameDay = d.toDateString() === now.toDateString()
      const yesterday = new Date(now.getTime() - 86400000).toDateString() === d.toDateString()
      const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
      if (sameDay) return t('history__today') + ' ' + hm
      if (yesterday) return t('history__yesterday') + ' ' + hm
      if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}-${pad2(d.getDate())} ${hm}`
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    }

    const cellTitle = (cell) => {
      const day = cell.date
      if (cell.future) return day
      return cell.plays > 0
        ? t('history__cell_plays', { date: day, num: cell.plays })
        : t('history__cell_none', { date: day })
    }

    // 播放这一首。
    // 历史条目带 track 才能播：取播放地址要靠 meta 里的 songId / qualitys，
    // 只存歌名的话这里只能退化成「去搜索一下」，那是另一种产品行为，不做。
    const handlePlay = (item) => {
      if (item.track == null) return
      const musicInfo = item.track
      setPlayMusicInfo(null, musicInfo, true)
      setMusicUrl(musicInfo)
      play()
    }

    const managing = ref(false)
    const pending = ref(false)
    const selection = ref([])
    const selectedCount = computed(() => selection.value.length)
    const allSelected = computed(() => recent.value.length > 0 && selectedCount.value === recent.value.length)
    const toggleManage = () => {
      if (pending.value) return
      selection.value = []
      managing.value = !managing.value
    }
    const toggleItem = id => {
      if (pending.value) return
      selection.value = selection.value.includes(id)
        ? selection.value.filter(it => it !== id) : [...selection.value, id]
    }
    const selectAll = () => {
      if (!pending.value) selection.value = allSelected.value ? [] : recent.value.map(it => it.id)
    }
    const applyEdit = async(message, label, action) => {
      if (pending.value) return
      pending.value = true
      try {
        if (!await dialog.confirm({ message, cancelButtonText: t('cancel_button_text'), confirmButtonText: label })) return
        await action()
        selection.value = []
        if (!recent.value.length) managing.value = false
      } catch {
        await dialog({ message: t('history__write_error') })
      } finally {
        pending.value = false
      }
    }
    const confirmRemove = async(selection) => {
      const ids = [...new Set(selection)]
      if (!ids.length) return
      return applyEdit(t('history__remove_confirm', { num: ids.length }), t('history__remove'), async() => removeHistoryItems(ids))
    }
    const handleClear = async() => applyEdit(t('history__clear_confirm'), t('history__clear'), clearAllHistory)

    // 封面挂掉了就把 img 摘掉，露出底下的占位图标 ——
    // 音源给的图片链接带着时效，过了就是 404，不处理会留下一个破图标
    const handleCoverError = (e) => {
      const img = e.target
      img.style.display = 'none'
    }

    // 点热力图的某一天：滚到列表对应的记录处没有意义（列表是按曲目聚合的），
    // 所以这里只做一件有用的事 —— 清掉横向滚动位置，回到最近。
    const handleCellClick = () => {
      if (dom_scroll.value == null) return
      dom_scroll.value.scrollTo({ top: 0, behavior: 'smooth' })
    }

    return {
      dom_root,
      dom_cols,
      state,
      recent,
      visibleRecent,
      recentDone,
      dom_recentSentinel,
      heatmap,
      monthLabels,
      stat,
      peakHour,
      dom_scroll,
      isPlaying,
      isPlayingState,
      rowHeight,
      formatTime,
      cellTitle,
      handlePlay,
      confirmRemove,
      managing,
      pending,
      selection,
      selectedCount,
      allSelected,
      toggleManage,
      toggleItem,
      selectAll,
      handleClear,
      handleCoverError,
      handleCellClick,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.history {
  display: flex;
  flex-flow: column nowrap;
  height: 100%;
  box-sizing: border-box;
}

.header {
  flex: none;
  padding: @space-3 @space-4 @space-2;
}

/* 标题栏与内容列同轴：窗口一宽，标题还贴在最左边、内容却居中，
   看起来像两套版式拼在一起。
   P56：去掉 1180px 上限。P55 加这条上限是为了让标题栏和内容列同轴，
   代价是窗口一放大，整页缩成中间一条 1180 宽的竖带，左右各空出三四百像素 ——
   全软件只有这一页这么做，其余页面都是铺满的。现在两者都取 100%，仍然同轴，但跟着窗口走。 */
.headerInner {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: @space-3;
  width: 100%;
}

.title {
  margin: 0;
  font-size: var(--den-fs-head);
  font-weight: 600;
  color: var(--color-font);
}

.headerActions {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-3;
}

.headerHint {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}

.textBtn {
  padding: 2px @space-15;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  cursor: pointer;
  transition: color @duration-1 @ease-standard, background-color @duration-1 @ease-standard;

  &:hover {
    color: var(--color-danger-fg);
    background-color: var(--color-danger-bg);
  }
}

.scroll {
  flex: auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 @space-4 @space-6;
  /* 滚动条整条隐藏，滚动能力不变（overflow-y 仍是 auto，鼠标滚轮 / 触控板照常滚）。
     原来这里是系统原生滚动条：30px 宽的白底条压在暗色界面上，是全页最刺眼的一条。
     这一页的类名是 CSS Modules 的 $style.scroll，匹配不到全局 .scroll 那套 8px 中性滚动条，
     所以拿不到定制样式，只能整条藏掉。
     连带删掉 scrollbar-gutter: stable both-edges —— 滚动条没了就不用预留位，
     内容列左右边界回到与标题行同一条竖线（原来两侧各让出 15.2px，标题比内容宽一圈）。 */
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

/* 内容列：统计卡、热力图、最近播放共用一条列，宽度跟着窗口走（P56 去掉 1180 上限）。
   热力图格子自己封了 18px 上限，宽窗口下不会涨成一堆大方块，多出来的宽度变成列间距。 */
.body {
  width: 100%;
}

/* ---- 概览 ---- */
.stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: @space-15;
  margin-bottom: @space-4;
}

.stat {
  padding: @space-3;
  border: 1px solid var(--color-line-strong);
  border-radius: @radius-card;
  background-color: var(--color-raised);
}

.statValue {
  font-size: 1.375rem;
  font-weight: 600;
  line-height: 1.2;
  color: var(--color-font);
  .mixin-tabular-readout();
}

/* 0 是「没有」而不是「第 0 天」，压暗一档，不要跟实打实的数字抢注意力 */
.statValueDim {
  color: var(--color-font-label);
}

.statLabel {
  margin-top: @space-05;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}

/* ---- 区块 ---- */
.section {
  margin-bottom: @space-4;
}

.sectionHead {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: @space-2;
  margin-bottom: @space-2;
}

.sectionTitle {
  margin: 0;
  font-size: var(--den-fs-title);
  font-weight: 600;
  color: var(--color-font);
}

.sectionHint {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}

/* ---- 热力图 ---- */
.legend {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-05;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);

  > span:first-child {
    margin-right: @space-05;
  }

  > span:last-child {
    margin-left: @space-05;
  }
}

.legendCell {
  width: 9px;
  height: 9px;
  border-radius: 2px;
}

.heatmap {
  display: flex;
  flex-flow: row nowrap;
  align-items: stretch;
  gap: @space-1;
  padding: @space-2;
  border: 1px solid var(--color-line-strong);
  border-radius: @radius-card;
  background-color: var(--color-raised);
  overflow-x: auto;
  overflow-y: hidden;
}

/* 星期标签的行高跟着格子走：格子是正方形的，宽度由窗口决定，
   所以这里不能用固定行高，否则窗口一变宽，标签就整体偏上 */
.weekdays {
  flex: none;
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  row-gap: 3px;
  align-items: center;
  // 让出月份标签那一行，否则整列会往上错一格
  padding-top: 15px;
  box-sizing: border-box;
  font-size: 9px; // 展示级：热力图星期标签，与格子栅格强耦合，不参与密度
  line-height: 1;
  color: var(--color-font-label);
  text-align: right;
}

/* 宽度全给格子：热力图占满卡片，右侧不留空白条 */
.heatmapBody {
  flex: 1 1 auto;
  min-width: 0;
  position: relative;
}

.months {
  position: relative;
  height: 15px;
}

.monthLabel {
  position: absolute;
  top: 0;
  font-size: 9px; // 展示级：热力图月份标签，与格子栅格强耦合，不参与密度
  line-height: 1;
  white-space: nowrap;
  color: var(--color-font-label);
}

/* 53 列，列宽在 10~22px 之间自适应：
   窄窗口按 1fr 压到刚好放下（900px 时 10px 一列，不出横向滚动条）；
   宽窗口封在 24px —— 不封顶的话 2048 宽会被均分成 33px 一列，
   列间 3px 的缝被拉开成 15px，七行读起来是一排竖条，不像热力图。
   封顶之后多出来的宽度由 justify-content 收成两侧留白，整块仍居中贴在卡片里。 */
.cols {
  display: grid;
  grid-template-columns: repeat(var(--weeks, 53), minmax(10px, 24px));
  column-gap: 3px;
  justify-content: center;
}

.col {
  display: flex;
  flex-flow: column nowrap;
  gap: 3px;
}

.cell {
  /* flex: none 不能省：`.col` 是 flex 列，格子默认会被行高压缩，
     宽 25px 的格子只剩 11px 高，铺满之后整张热力图变成一排扁条。
     定死不可压缩，height 由 aspect-ratio 反推，才是正方形。 */
  /* flex: none 不能省：`.col` 是 flex 列，格子默认会被行高压缩，
     宽 22px 的格子只剩十几像素高，铺满之后整张热力图变成一排扁条。 */
  flex: none;
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1;
  margin: 0 auto;
  border-radius: 2px;
  background-color: var(--color-line);
  transition: outline-color @duration-1 @ease-standard;
  outline: 1px solid transparent;
  outline-offset: 1px;

  &:hover {
    outline-color: var(--color-font-label);
  }
}

/* 本周还没到的日子：占位但不可见，画成空格等于谎报「这天没听」 */
.cellFuture {
  background-color: transparent;
}

/* 五档色阶用主色的透明度铺出来 —— 用户换主题、自建主题时热力图会跟着走，
   写死四个绿就只在默认主题里成立。
   lv0 是「这天一条没听」，用描边色而不是透明：透明会露底下的卡片色，看起来像缺了一块 */
.lv0 { background-color: var(--color-line); }
/* 档差比「线性四等分」更陡：第一档就要看得出「这天听了」，
   否则整张图会读成「几乎没有播放」—— .22 的墨色压在浅灰底上几乎分不出来 */
.lv1 { background-color: var(--color-primary); opacity: .30; }
.lv2 { background-color: var(--color-primary); opacity: .52; }
.lv3 { background-color: var(--color-primary); opacity: .74; }
.lv4 { background-color: var(--color-primary); opacity: 1; }

/* ---- 列表 ---- */
/* P57：与榜单页同一套表格。
   列头借全局 .thead + table th，行借全局 .list / .list-item / .list-item-cell
   —— 行高、单元格 6px 内距、hover/选中底色、歌名省略号全是全应用列表共用的那套，
   这一页只补它自己特有的四件事：封面对齐、均衡器、删除列的悬浮、以及表头缩进。

   P58：补上外框。原来这一块**完全没有外边缘** —— 只有表头一条分隔线加一堆铺满的行，
   和上面两张卡（都有描边 + 圆角）并排时读不出是同一层级的三块。
   现在三块同规格：line-strong 描边、@radius-card 圆角、raised 底。
   box-sizing: border-box 不能省 —— 默认是 content-box，加了左右各 1px 描边后
   这块会比上面两张卡宽出 2px，右边界就又错开了。
   overflow: hidden 同样不能省 —— 行 hover / 选中底色是整行铺满的，
   不裁的话首行和末行的底色会从圆角处漏出去。

   裁圆角改用 clip-path 而不是 overflow: hidden：实测后者会让这一块变成 scroll container，
   鼠标停在表格行上滚轮时滚动被它吃掉、不再往 .scroll 传（热力图和统计卡上却能滚）——
   这正是「隐藏滚动条后默认要支持鼠标滚轮」要保住的东西。clip-path 只裁绘制，不接管滚动。 */
.table {
  --history-rank-width: 36px;
  margin-top: @space-1;
  box-sizing: border-box;
  border: 1px solid var(--color-line-strong);
  border-radius: @radius-card;
  background-color: var(--color-raised);
  clip-path: inset(0 round @radius-card);
}

/* 表头那条分隔线：与全局 .thead 同一条 token（榜单/歌单的表头就是它） */
.thead {
  border-bottom: 1px solid var(--color-line);
}

/* 最后那格只有删除按钮，表头留空。padding 归零很关键：
   表格是 content-box，`width: 28px` 再加上单元格左右各 6px 内距会变成 40px 宽，
   多出来的 12px 是从「歌曲名」那一列偷的 —— 列头会和下面的歌名错开一条缝 */
.spacer {
  width: 28px;
  padding: 0;
}

.rankHead {
  box-sizing: border-box;
  width: var(--history-rank-width);
}

.rankCell {
  font-size: var(--den-fs-num);
  color: var(--color-font-label);
}

.lastTime {
  text-align: right;
}

/* 表头「歌曲名」往右让出封面宽度 + 单元格内距（30 + 12 + 6 = 48），
   与行里的歌名落在同一条竖线上。榜单页写的是 42，差的就是单元格那 6px 内距 */
.nameHead {
  padding-left: 48px;
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
}

// 渐进渲染哨兵：0 高占位，只为让 IntersectionObserver 有目标可观测
.listSentinel {
  list-style: none;
  height: 1px;
}

.row {
  cursor: pointer;
}

/* 封面：30px 与 .nameHead 的 42px 缩进配对；底色取主色淡底，封面没到之前不是一块死灰 */
.cover {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  margin-right: @space-3;
  border-radius: 4px;
  background-color: var(--color-primary-background-hover);
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.coverIcon {
  width: 14px;
  height: 14px;
  color: var(--color-font-label);
  opacity: .7;
}

/* 序号列里的均衡器：与榜单同一套三根柱，正在播的那首才出现 */
.eq {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 1.5px;
  height: 12px;
  color: var(--color-primary);

  i {
    width: 2px;
    height: 100%;
    background: currentColor;
    border-radius: 1px;
    transform-origin: bottom;
    animation: history-eq .8s ease-in-out infinite;

    &:nth-child(2) { animation-delay: .2s; }
    &:nth-child(3) { animation-delay: .4s; }
  }

  &.paused i { animation-play-state: paused; }
}
@keyframes history-eq {
  0%, 100% { transform: scaleY(.35); }
  50% { transform: scaleY(1); }
}
@media (prefers-reduced-motion: reduce) {
  .eq i { animation: none; }
}

/* 删除列：表头留白，行里只有 hover / 键盘聚焦时才浮出叉号 —— 常驻会让整张表看起来满是按钮 */
.removeCell {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.rowRemove {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  opacity: .8;
  transition: opacity @duration-1 @ease-standard, color @duration-1 @ease-standard;

  &:hover {
    color: var(--color-danger-fg);
    background-color: var(--color-danger-bg);
  }
}

.row {
  &:hover .rowRemove,
  &:focus-within .rowRemove {
    opacity: 1;
  }
}

.manageBtn, .dangerBtn {
  min-height: 28px; padding: 2px 10px; border: 1px solid var(--color-line-strong);
  background: var(--color-raised); color: var(--color-font); border-radius: @radius-control; cursor: pointer;
  &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  &:disabled { opacity: .48; cursor: default; }
}
.manageBtn[aria-pressed="true"] { border-color: var(--color-primary); color: var(--color-primary); }
.dangerBtn { color: var(--color-danger-fg); }
.rowRemove:focus-visible { outline: 2px solid var(--color-primary); opacity: 1; }
.selectionBar { display: flex; align-items: center; flex-wrap: wrap; gap: @space-3; padding: @space-2 @space-3;
  background: var(--color-raised); border: 1px solid var(--color-line); border-radius: @radius-control;
  label { display: inline-flex; align-items: center; gap: @space-1; cursor: pointer; }
  span { color: var(--color-font-label); }
  .dangerBtn { margin-inline-start: auto; }
}
.selectionBar input, .rankCell input { accent-color: var(--color-primary); width: 16px; height: 16px; cursor: pointer; }
.headerActions { flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 700px) { .headerHint { display: none; } }

/* ---- 空态 ---- */
.empty {
  padding: @space-8 0;
  text-align: center;
}

</style>
