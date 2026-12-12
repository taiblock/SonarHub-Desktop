<!-- Modified by lx-optimize, 2026-11-23; Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <!-- 内容区浮层：搜索不再是独立页面，任何一页都能唤起，关掉就回到原页面 -->
  <div
    v-if="searchPanelVisible" :class="$style.mask" role="presentation"
    @mousedown.self="closeSearch" @contextmenu.self.prevent
  >
    <section :class="$style.panel" role="dialog" aria-modal="true" :aria-label="t('search')">
      <!-- P20：搜索词已经在顶栏输入框里，这里不再重复一个「搜索 + 关键词」大标题；
           tabs 与关闭键并到同一行，把省下的 40px 还给结果列表 -->
      <header :class="$style.head">
        <div :class="$style.tabs" role="tablist">
          <button
            v-for="item in tabs" :key="item.id" type="button" role="tab"
            :aria-selected="searchType === item.id"
            :class="[$style.tab, { [$style.tabActive]: searchType === item.id }]"
            @click="switchType(item.id)"
          >{{ item.label }}</button>
        </div>
        <span v-if="searchText" :class="$style.keyword" :title="searchText">{{ searchText }}</span>
        <span v-else :class="$style.hint">{{ t('search_input_tip') }}</span>
        <button type="button" :class="$style.close" :aria-label="t('close')" :title="t('close')" @click="closeSearch">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>
      <div :class="$style.body">
        <song-list-list v-if="searchType === 'songlist'" v-show="searchText" :page="searchPage" :source-id="searchSource" @toggle-page="togglePage" />
        <music-list v-else v-show="searchText" :page="searchPage" :source-id="searchSource" @toggle-page="togglePage" />
        <blank-view :visible="!searchText" :source="searchSource" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import {
  searchText,
  searchPanelVisible,
  searchType,
  searchPage,
  searchSource,
} from '@renderer/store/search/state'
import { closeSearch } from '@renderer/store/search/action'
import { sources } from '@renderer/store/search/music'
import { getSearchSetting, setSearchSetting } from '@renderer/utils/data'
import MusicList from '@renderer/views/Search/MusicList/index.vue'
import SongListList from '@renderer/views/Search/SongListList/index.vue'
import BlankView from '@renderer/views/Search/components/BlankView.vue'

const t = useI18n()

const tabs = computed(() => [
  { label: t('search__type_music'), id: 'music' as const },
  { label: t('search__type_songlist'), id: 'songlist' as const },
])

const switchType = (type: 'music' | 'songlist') => {
  if (searchType.value === type) return
  searchType.value = type
  searchPage.value = 1
}
const togglePage = (page: number) => { searchPage.value = page }

// Restore once when the toolbar appears, before the first search. An explicit choice always wins.
let sourceReady = false
let pickedDuringRestore = false
let disposed = false
watch(searchSource, source => {
  if (sourceReady) void setSearchSetting({ source })
  else pickedDuringRestore = true
}, { flush: 'sync' })

onMounted(async() => {
  try {
    const { source } = await getSearchSetting()
    if (disposed) return
    if (pickedDuringRestore) void setSearchSetting({ source: searchSource.value })
    else if (!searchPanelVisible.value && sources.includes(source as LX.OnlineSource | 'all')) searchSource.value = source as LX.OnlineSource | 'all'
  } catch {
    // A missing preference must not prevent an ordinary search.
  } finally {
    sourceReady = true
  }
})
onBeforeUnmount(() => { disposed = true })

const handleKey = (event: KeyboardEvent) => {
  if (!searchPanelVisible.value || event.isComposing || event.key !== 'Escape') return
  event.stopPropagation()
  closeSearch()
}

onMounted(() => { document.addEventListener('keydown', handleKey) })
onBeforeUnmount(() => { document.removeEventListener('keydown', handleKey) })
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P20：之前上沿留 10px，正好露出下层榜单栏的半截标签，看着像没盖严。
   现在浮层从内容区顶边开始，做成「贴在顶栏下的一道抽屉」，不再是浮在空中的卡片。 */
.mask {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  flex-flow: column nowrap;
  padding: 0;
  background-color: var(--color-app-background-transparent, rgba(0, 0, 0, .18));
}
.panel {
  flex: auto;
  min-height: 0;
  display: flex;
  flex-flow: column nowrap;
  background-color: var(--color-canvas);
  border: 1px solid var(--color-line);
  /* 顶边与内容区齐平，只留下方圆角：视觉上「从顶栏下面拉出来」 */
  border-top: none;
  border-radius: 0 0 @radius-card @radius-card;
  box-shadow: @elevation-3;
  overflow: hidden;
}
.head {
  flex: none;
  display: flex;
  align-items: center;
  gap: @space-25;
  height: 40px;
  padding: 0 @space-2 0 @space-3;
  border-bottom: 1px solid var(--color-line);
}
/* 搜索词是顶栏输入框的回显，降为次要信息，靠右贴着关闭键 */
.keyword {
  flex: auto;
  min-width: 0;
  font-size: var(--den-fs-body);
  color: var(--color-font-label);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hint {
  flex: auto;
  min-width: 0;
  font-size: var(--den-fs-body);
  color: var(--color-font-label);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.close {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-left: auto;
  border: none;
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
  }
  &:hover {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: -1px;
  }
}
.tabs {
  flex: none;
  display: flex;
  gap: @space-1;
}
.tab {
  flex: none;
  height: 24px;
  padding: 0 @space-25;
  border: none;
  border-radius: @radius-control;
  background-color: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  &:hover:not(.tabActive) {
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: -1px;
  }
}
.tabActive {
  background-color: var(--color-primary-background);
  color: var(--color-primary-dark-200);
  font-weight: 500;
}
.body {
  position: relative;
  flex: auto;
  min-height: 0;
}
</style>
