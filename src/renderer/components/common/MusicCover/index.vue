<!-- P56：歌曲行封面。
     在线列表的 picUrl 常常为空（酷我/酷狗/企鹅的搜索与榜单接口不回专辑图），
     只有进入播放流程才会按需补图。这里用 IntersectionObserver 只给可见行补图，
     并限制并发，避免一次给几百首歌发封面请求。 -->
<template>
  <span ref="domEl" :class="$style.cover" :data-music-cover="musicInfo.source">
    <img
      v-if="url"
      :src="url"
      alt=""
      loading="lazy"
      decoding="async"
      @error="handleError"
    >
    <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <path d="M9 17.5V6.6l10-2v10.9" />
      <ellipse cx="6.6" cy="17.6" rx="2.4" ry="1.8" />
      <ellipse cx="16.6" cy="15.6" rx="2.4" ry="1.8" />
    </svg>
    <span v-if="playing" :class="[$style.playing, { [$style.paused]: !animated }]" aria-hidden="true">
      <i /><i /><i />
    </span>
    <button
      v-if="playable" type="button" data-cover-play :class="$style.playButton"
      :aria-label="$t('list__play') + ' · ' + musicInfo.name" :title="$t('list__play') + ' · ' + musicInfo.name"
      @pointerenter="$event.pointerType === 'mouse' && coverWarmup.enter(musicInfo)" @pointerleave="coverWarmup.leave(musicInfo)"
      @click.stop="play" @dblclick.stop @keydown.enter.stop @keydown.space.stop @keyup.space.stop
    >
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6 4.8a1.2 1.2 0 0 1 1.8-1l12.1 7.1a1.3 1.3 0 0 1 0 2.2L7.8 20.2a1.2 1.2 0 0 1-1.8-1Z" fill="currentColor" />
      </svg>
    </button>
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from '@common/utils/vueTools'
import { getPicPath } from '@renderer/core/music'
import { activeSourceCache } from '@renderer/utils/activeSourceCache'
import { appSetting } from '@renderer/store/setting'
import { coverQueue } from './coverQueue'
import { coverWarmup } from './hover'

const props = withDefaults(defineProps<{
  musicInfo: LX.Music.MusicInfo
  playing?: boolean
  animated?: boolean
  playable?: boolean
}>(), {
  playing: false,
  animated: true,
  playable: true,
})
const emit = defineEmits<(event: 'play') => void>()
const play = (event: Event) => {
  // A normal double-click on the cover is one play command, not two restarts.
  if (event instanceof MouseEvent && event.detail >= 2) return
  coverWarmup.claim(props.musicInfo)
  emit('play')
}
const domEl = ref<HTMLElement | null>(null)
const coverKey = computed(() => JSON.stringify([
  appSetting['common.apiSource'], activeSourceCache.current(), props.musicInfo.source, props.musicInfo.id,
]))
const initialPic = () => (props.musicInfo.meta?.picUrl ?? '') || (coverQueue.read(coverKey.value) ?? '')
const url = ref<string>(initialPic())
let observer: IntersectionObserver | null = null
let pending: AbortController | null = null
let mounted = false

const cancel = () => {
  observer?.disconnect()
  observer = null
  pending?.abort()
  pending = null
}
const load = async() => {
  const musicInfo = props.musicInfo
  const key = coverKey.value
  if (pending != null || url.value || !mounted) return
  const request = pending = new AbortController()
  const pic = await coverQueue.request(key, async() => getPicPath({ musicInfo, isRefresh: false }), request.signal)
  if (request.signal.aborted || key !== coverKey.value) return
  if (request === pending) pending = null
  if (pic) url.value = pic
}
const handleError = (event: Event) => {
  if ((event.target as HTMLImageElement)?.getAttribute('src') !== url.value) return
  coverQueue.fail(coverKey.value)
  url.value = ''
}
const observe = () => {
  cancel()
  url.value = initialPic()
  if (url.value || !mounted) return
  if (typeof IntersectionObserver === 'undefined') { void load(); return }
  observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return
    observer?.disconnect()
    observer = null
    void load()
  }, { rootMargin: '120px 0px' })
  if (domEl.value) observer.observe(domEl.value)
}
watch([coverKey, () => props.musicInfo.meta?.picUrl], observe)
onMounted(() => { mounted = true; observe() })
watch(() => props.musicInfo, (_, previous) => { coverWarmup.leave(previous) })
onBeforeUnmount(() => { mounted = false; cancel(); coverWarmup.leave(props.musicInfo) })
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.cover {
  position: relative;
  flex: none;
  width: 30px;
  height: 30px;
  margin-right: @space-3;
  border-radius: 4px;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--color-primary-background-hover);
  color: var(--color-font-label);
  vertical-align: middle;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.playButton {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: inherit;
  padding: 0;
  background: rgba(0, 0, 0, .58);
  color: white;
  cursor: pointer;
  opacity: 0;
}
.cover:hover .playButton, .playButton:focus-visible { opacity: 1; }
.playButton:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
.cover:hover .playing, .cover:focus-within .playing { visibility: hidden; }

/* 当前播放：封面压暗 + 三根跳动的均衡器条。静态时也保持三根高度，
   避免「正在播放但暂停」时变成无信息的空白。 */
.playing {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: rgba(0, 0, 0, .42);
  color: #fff;

  i {
    width: 2px;
    height: 10px;
    border-radius: 1px;
    background: currentColor;
    transform-origin: center bottom;
    animation: cover-eq .9s ease-in-out infinite;
    &:nth-child(2) { animation-delay: .25s; height: 13px; }
    &:nth-child(3) { animation-delay: .5s; height: 7px; }
  }
}
.paused i {
  animation-play-state: paused;
}
@keyframes cover-eq {
  0%, 100% { transform: scaleY(.45); }
  50% { transform: scaleY(1); }
}
@media (prefers-reduced-motion: reduce) {
  .playing i { animation: none; }
}
</style>
