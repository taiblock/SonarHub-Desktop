<!-- Sonar Hub: private local recommendations; no remote catalog or cover requests. -->
<template>
  <main :class="$style.page" data-sonar-recommend-page>
    <router-link :class="$style.back" :to="{ name: 'SongList' }">{{ $t('local_rec_back') }}</router-link>
    <header :class="$style.hero">
      <div :class="$style.heroCopy">
        <div :class="$style.badge">{{ $t('local_rec_badge') }}</div>
        <h1>{{ $t('local_rec_title') }}</h1>
        <p>{{ $t('local_rec_subtitle') }}</p>
      </div>
      <button v-if="!enabled" type="button" :class="$style.primary" data-sonar-rec-enable @click="setConsent(true)">{{ $t('local_rec_enable') }}</button>
      <button v-else type="button" :class="$style.control" data-sonar-rec-disable @click="setConsent(false)">{{ $t('local_rec_disable') }}</button>
    </header>
    <section v-if="enabled" :class="$style.panel" aria-labelledby="local-rec-list-title">
      <div :class="$style.heading">
        <h2 id="local-rec-list-title">{{ $t('local_rec_picks') }}</h2>
        <button v-if="batches > 1" type="button" :class="$style.control" data-sonar-rec-next @click="nextBatch">{{ $t('local_rec_change') }}</button>
      </div>
      <p v-if="!ready" :class="$style.note" role="status">{{ $t('local_rec_loading') }}</p>
      <p v-else-if="!rows.length" :class="$style.note" role="status">{{ $t('local_rec_empty') }}</p>
      <template v-else>
        <p v-if="!favoritesReady" :class="$style.note" role="status">{{ $t('local_rec_history_only') }}</p>
        <ol :class="$style.rows" :start="batch * BATCH_SIZE + 1">
          <li v-for="row in rows" :key="row.key" :class="$style.row">
            <div :class="$style.track">
              <span :class="$style.title" :title="row.track.name">{{ row.track.name }}</span>
              <span :class="$style.note" :title="row.track.singer">{{ row.track.singer }}</span>
            </div>
            <span :class="$style.reason">{{ $t('local_rec_reason_' + row.reason) }}</span>
            <button type="button" :class="$style.control" :aria-label="$t('local_rec_play') + ' · ' + row.track.name" data-sonar-rec-play @click="playRow(row.key)">{{ $t('local_rec_play') }}</button>
          </li>
        </ol>
      </template>
    </section>
    <p v-else :class="$style.note" role="status">{{ $t('local_rec_disabled') }}</p>
  </main>
</template>

<script lang="ts">
import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { LIST_IDS } from '@common/constants'
import { recommendLocal, BATCH_SIZE } from '@common/recommend'
import { getListMusics } from '@renderer/store/list/action'
import { playHistoryState } from '@renderer/store/playHistory'
import { addTempPlayList } from '@renderer/store/player/action'
import { playMusicInfo } from '@renderer/store/player/state'
import { playNext } from '@renderer/core/player'

const consentKey = 'sonar-hub.local-recommend.enabled.v1'

export default {
  name: 'LocalRecommend',
  setup() {
    const enabled = ref(false)
    try { enabled.value = localStorage.getItem(consentKey) === 'yes' } catch { /* In-memory consent still works. */ }
    const batch = ref(0)
    const ready = computed(() => playHistoryState.loaded)
    const hasHistory = computed(() => enabled.value && ready.value && playHistoryState.entries.length > 0)
    const favorites = shallowRef<LX.Music.MusicInfo[]>([])
    const favoritesReady = ref(false)
    let readId = 0

    const loadFavorites = async() => {
      if (!hasHistory.value) return
      const id = ++readId
      try {
        const list = await getListMusics(LIST_IDS.LOVE)
        if (id !== readId || !hasHistory.value) return
        favorites.value = list.slice(0, 1800)
        favoritesReady.value = true
      } catch {
        if (id !== readId) return
        favorites.value = []
        favoritesReady.value = false
      }
    }
    watch(hasHistory, canRead => {
      if (canRead) { void loadFavorites(); return }
      ++readId
      favorites.value = []
      favoritesReady.value = false
      batch.value = 0
    }, { immediate: true, flush: 'sync' })
    const handleListChange = (ids: string[]) => { if (ids.includes(LIST_IDS.LOVE)) void loadFavorites() }
    onMounted(() => window.app_event.on('myListUpdate', handleListChange))
    onBeforeUnmount(() => {
      ++readId
      window.app_event.off('myListUpdate', handleListChange)
    })
    const selected = computed(() => hasHistory.value ? recommendLocal(playHistoryState.entries, favorites.value, Date.now()) : [])
    const batches = computed(() => Math.ceil(selected.value.length / BATCH_SIZE))
    watch(batches, count => { if (batch.value >= count) batch.value = 0 }, { flush: 'sync' })
    const rows = computed(() => selected.value.slice(batch.value * BATCH_SIZE, (batch.value + 1) * BATCH_SIZE))
    const setConsent = (value: boolean) => {
      enabled.value = value
      try {
        if (value) localStorage.setItem(consentKey, 'yes')
        else localStorage.removeItem(consentKey)
      } catch { /* Do not block disabling the current view. */ }
    }
    const nextBatch = () => { if (enabled.value && batches.value > 1) batch.value = (batch.value + 1) % batches.value }
    const playRow = (key: string) => {
      if (!enabled.value) return
      const row = rows.value.find(item => item.key === key)
      if (!row) return
      // Same explicit play-later handoff as an existing single-track deep link. No list overwrite.
      const hadTrack = !!playMusicInfo.musicInfo
      addTempPlayList([{ listId: LIST_IDS.PLAY_LATER, musicInfo: row.track as LX.Music.MusicInfo, isTop: true }])
      if (hadTrack) void playNext()
    }

    return { batch, batches, BATCH_SIZE, enabled, favoritesReady, nextBatch, playRow, ready, rows, setConsent }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.page {
  box-sizing: border-box;
  overflow: auto;
  color: var(--color-font);
  padding: clamp(12px, 3vw, 28px);
}
.back, .control, .primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  box-sizing: border-box;
  padding: 6px 12px;
  border-radius: 6px;
  color: var(--color-font);
  font-size: var(--den-fs-body);
  cursor: pointer;
  white-space: normal;
  text-align: center;
}
.back {
  justify-content: flex-start;
  padding-left: 0;
  margin-bottom: 4px;
}
.control, .primary {
  background: var(--color-raised);
  border: 1px solid var(--color-primary);
}
.primary {
  background: var(--color-button-background);
  color: var(--color-button-font);
  font-weight: 650;
}
.control:hover, .back:hover { background: var(--color-hover); }
.primary:hover { filter: brightness(1.08); }
.control:focus-visible, .primary:focus-visible, .back:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.hero, .panel {
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-raised);
  padding: clamp(12px, 2vw, 22px);
}
.hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 12px;
}
.heroCopy { flex: 1 1 220px; min-width: 0; }
.hero h1 { margin: 5px 0; font-size: calc(var(--den-fs-body) * 1.7); font-weight: 700; }
.hero p, .note { font-size: var(--den-fs-body); line-height: 1.55; }
.hero p { margin: 0; }
.badge, .reason {
  font-weight: 600;
  font-size: var(--den-fs-body);
  line-height: 1.35;
  background: var(--color-hover);
  padding: 3px 8px;
  border-radius: 4px;
}
.badge { display: inline-block; }
.heading { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.heading h2 { font-size: calc(var(--den-fs-body) * 1.2); }
.rows { margin: 4px 0 0; padding: 0; list-style: none; }
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, auto) auto;
  align-items: center;
  min-height: 43px;
  gap: 8px;
  padding: 6px 0;
  border-top: 1px solid var(--color-border);
}
.track { min-width: 0; display: grid; }
.track span { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.title { font-weight: 650; font-size: var(--den-fs-body); }
@media (max-width: 580px) {
  .row { grid-template-columns: minmax(0, 1fr) auto; }
  .reason { grid-column: 1; justify-self: start; }
  .row > button { grid-row: 1 / span 2; grid-column: 2; }
}
</style>
