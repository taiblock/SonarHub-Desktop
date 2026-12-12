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
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from '@common/utils/vueTools'
import { getPicPath } from '@renderer/core/music'

const props = withDefaults(defineProps<{
  musicInfo: LX.Music.MusicInfo
  playing?: boolean
  animated?: boolean
}>(), {
  playing: false,
  animated: true,
})

// 模块级共享：虚拟列表的每一行都是独立组件实例，放在 setup 里等于没有缓存。
// 同 id 的请求合并为同一个 Promise；滚动回来/多行同歌都不会重复打详情接口。
const picCache = new Map<string, string>()
const failedCache = new Set<string>()
const inflight = new Map<string, Promise<string>>()
const MAX_CACHE = 500

// 全局并发闸门：封面补图走各音源详情接口，不能滚动时几十行一起打。
let activeRequests = 0
const waiters: Array<() => void> = []
const acquire = async() => {
  if (activeRequests < 3) {
    activeRequests++
    return
  }
  await new Promise<void>(resolve => waiters.push(resolve))
  activeRequests++
}
const release = () => {
  activeRequests--
  const next = waiters.shift()
  if (next) next()
}
const rememberPic = (id: string, pic: string) => {
  picCache.set(id, pic)
  // 有界 LRU：长时间浏览歌单不能让封面 URL 无限堆积
  if (picCache.size > MAX_CACHE) {
    const oldest = picCache.keys().next().value
    if (oldest) picCache.delete(oldest)
  }
}
const requestPic = async(musicInfo: LX.Music.MusicInfo) => {
  const cached = picCache.get(musicInfo.id)
  if (cached) return Promise.resolve(cached)
  const pending = inflight.get(musicInfo.id)
  if (pending) return pending
  const task = (async() => {
    await acquire()
    try {
      const pic = await getPicPath({ musicInfo, isRefresh: false })
      if (pic) rememberPic(musicInfo.id, pic)
      else failedCache.add(musicInfo.id)
      return pic
    } catch (err) {
      failedCache.add(musicInfo.id)
      throw err
    } finally {
      release()
    }
  })()
  inflight.set(musicInfo.id, task)
  void task.finally(() => inflight.delete(musicInfo.id)).catch(() => {})
  return task
}

const domEl = ref<HTMLElement | null>(null)
const initialPic = () => props.musicInfo.meta?.picUrl ?? picCache.get(props.musicInfo.id) ?? ''
const url = ref<string>(initialPic())
const failed = ref(false)
let observer: IntersectionObserver | null = null
let requested = false
let disposed = false
let requestToken = 0

const load = async() => {
  const id = props.musicInfo.id
  if (requested || failed.value || failedCache.has(id) || url.value) return
  requested = true
  const token = ++requestToken
  const info = props.musicInfo
  try {
    const pic = await requestPic(info)
    // 虚拟列表会复用实例：切歌/卸载后的旧响应不能写到新行上
    if (disposed || token !== requestToken || props.musicInfo.id !== id) return
    if (pic) url.value = pic
    else failed.value = true
  } catch {
    if (!disposed && token === requestToken) failed.value = true
  }
}

const handleError = () => {
  failed.value = true
  failedCache.add(props.musicInfo.id)
  url.value = ''
  picCache.delete(props.musicInfo.id)
}

watch(() => props.musicInfo.id, () => {
  requestToken++
  url.value = initialPic()
  failed.value = false
  requested = false
  // 虚拟列表会复用组件实例：换歌后若已挂载，直接按新 id 补图，不能再等一次 mounted。
  if (!url.value) void load()
})

onMounted(() => {
  if (url.value) return
  if (typeof IntersectionObserver === 'undefined') {
    void load()
    return
  }
  observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return
    observer?.disconnect()
    observer = null
    void load()
  }, { rootMargin: '120px 0px' })
  if (domEl.value) observer.observe(domEl.value)
})

onBeforeUnmount(() => {
  disposed = true
  requestToken++
  observer?.disconnect()
  observer = null
})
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
