<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template lang="pug">
section.comment(:class="$style.panel" :aria-label="$t('comment__show')")
  header(:class="$style.head")
    span(v-if="!tabs.length" :class="$style.caption") {{ $t('comment__show') }}
    template(v-if="tabs.length")
      button(
        v-for="id in tabs" :key="id" type="button"
        :class="$style.tab" :data-comment-tab="id" :aria-pressed="tab === id"
        @click="choose(id)"
      )
        | {{ $t('comment__' + id + '_title') }}
        span(v-if="pages[id].loaded") {{ pages[id].total.toLocaleString() }}
      button(type="button" :class="$style.icon" :aria-label="$t('comment__refresh')" :title="$t('comment__refresh')" :disabled="page.loading" data-comment-refresh @click="read(1)")
        svg(viewBox="0 0 24 24" aria-hidden="true")
          use(xlink:href="#icon-refresh")
    button(type="button" :class="$style.icon" :aria-label="$t('btn_close')" :title="$t('btn_close')" data-comment-close @click="$emit('close')")
      svg(viewBox="0 0 24 24" aria-hidden="true")
        use(xlink:href="#icon-close")
  div.scroll(ref="scroller" :class="$style.list" :aria-busy="page.loading" tabindex="0")
    div(v-if="!tabs.length || !page.list.length" :class="$style.empty" role="status")
      svg(width="38" height="38" viewBox="0 0 24 24" fill="none" stroke-width="1.35" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true")
        path(d="M19 17.5h-7.5L7 21v-3.5H5a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2Zm-12-9h10m-10 4h6")
      p(v-if="!tabs.length" data-comment-status="unavailable") {{ $t('comment__unavailable') }}
      p(v-else-if="page.loading" data-comment-status="loading") {{ $t('comment__' + tab + '_loading') }}
      button(v-else-if="page.failed" type="button" :class="$style.retry" data-comment-status="retry" @click="read(page.requested)") {{ $t('comment__' + tab + '_load_error') }}
      p(v-else data-comment-status="none") {{ $t('comment__no_content') }}
    template(v-else)
      div(v-if="page.loading" :class="$style.notice" role="status") {{ $t('comment__' + tab + '_loading') }}
      button(v-else-if="page.failed" type="button" :class="$style.retry" data-comment-status="retry" @click="read(page.requested)") {{ $t('comment__' + tab + '_load_error') }}
      CommentFloor(:comments="page.list" :class="{ [$style.dimmed]: page.loading }")
    div(v-if="page.total > page.limit" :class="$style.pagination" :inert="page.loading ? true : null")
      material-pagination(:count="page.total" :btn-length="5" :limit="page.limit" :page="page.page" @btn-click="read")
</template>

<script setup>
import { ref, computed, nextTick, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { toOldMusicInfo } from '@renderer/utils'
import music from '@renderer/utils/musicSdk'
import CommentFloor from './CommentFloor.vue'
import { createReader, createPage, unwrapTrack } from './commentSession'

const props = defineProps({ musicInfo: { type: Object, default: null } })
defineEmits(['close'])

const track = computed(() => unwrapTrack(props.musicInfo))
const provider = computed(() => {
  const source = track.value?.source
  return !source || source === 'local' ? null : music[source]?.comment
})
const methods = { hot: 'getHotComment', new: 'getComment' }
const tabs = computed(() => Object.keys(methods).filter(id => typeof provider.value?.[methods[id]] === 'function'))
const reader = createReader()
const tab = ref('hot')
const pages = ref({})
const page = computed(() => pages.value[tab.value])
const scroller = ref(null)

const read = async(number) => {
  const api = provider.value
  const method = methods[tab.value]
  if (!api?.[method]) return
  const target = page.value
  const current = track.value
  const ok = await reader.load(target, number, (n, limit) => api[method](toOldMusicInfo(current), n, limit))
  if (page.value === target && (ok || target.failed)) {
    await nextTick()
    scroller.value?.scrollTo(0, 0)
  }
}
const choose = id => {
  if (!tabs.value.includes(id) || tab.value === id) return
  tab.value = id
  scroller.value?.scrollTo(0, 0)
  if (!page.value.loaded && !page.value.failed) void read(1)
}

watch([track, () => track.value?.id, () => track.value?.source], () => {
  reader.invalidate()
  pages.value = { hot: createPage(), new: createPage() }
  if (!tabs.value.includes(tab.value)) tab.value = tabs.value[0] ?? 'hot'
  scroller.value?.scrollTo(0, 0)
  if (tabs.value.length) void read(1)
}, { immediate: true })
onBeforeUnmount(reader.invalidate)
</script>

<style lang="less" module>
.panel {
  height: 100%;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  color: var(--color-font);
}
.head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--dt-subtle);
}
.tab, .icon, .retry {
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 7px;
  color: var(--dt-muted);
  font: inherit;
  font-size: 13px;
  height: 32px;
  padding: 0 10px;
  transition: background-color .14s ease;
  &:not(:disabled):hover { background-color: var(--color-hover); color: var(--color-font); }
  &:disabled { opacity: .5; cursor: default; }
}
.tab {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  &[aria-pressed='true'] { background: var(--dt-subtle); color: var(--color-font); font-weight: 600; }
  span { margin-left: 6px; font-size: 12px; font-variant-numeric: tabular-nums; }
}
.icon {
  width: 32px;
  flex: none;
  display: grid;
  place-items: center;
  padding: 0;
  svg { width: 15px; height: 15px; fill: currentColor; }
}
.caption { margin-right: auto; color: var(--dt-muted); font-size: 14px; font-weight: 600; }
.tab + .icon { margin-left: auto; }
.list {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 10px;
}
.empty {
  height: 100%;
  min-height: 90px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  font-size: 14px;
  color: var(--dt-muted);
  svg { opacity: .7; }
}
.retry, .notice {
  margin: 8px auto;
  color: var(--dt-accent);
  font-size: 13px;
  text-align: center;
}
.retry { display: block; border: 1px solid var(--color-line-strong); height: auto; padding: 8px 14px; }
.pagination { margin: 18px auto; display: flex; justify-content: center; }
.dimmed { opacity: .68; }
:global([data-player-layout='vinyl']) .panel {
  .head { gap: 12px; padding-bottom: 4px; }
  .tab {
    position: relative;
    height: 38px;
    padding: 0 5px;
    font-size: 15px;
    &[aria-pressed='true'] {
      color: var(--color-font);
      background: none;
      &::after {
        content: '';
        position: absolute;
        inset: auto 5px 0;
        height: 3px;
        border-radius: 3px;
        background-color: var(--dt-accent);
      }
    }
  }
  .list { padding-right: 12px; }
}
</style>
