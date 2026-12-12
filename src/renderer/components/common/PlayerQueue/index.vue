<!-- M10 · 播放队列抽屉。
     回答「现在放的这份队列里有什么、我能不能直接跳到某首」——
     删歌、排序、多选仍然留在列表页做：那份队列就是用户自己的歌单，
     在抽屉里做第二套删除语义会和列表页的确认流程打架。 -->
<template>
  <teleport to="body">
    <transition name="queue-fade">
      <div v-if="show" :class="$style.mask" @click="close" />
    </transition>
    <transition name="queue-slide">
      <section
        v-if="show"
        :class="$style.drawer"
        role="dialog"
        aria-modal="false"
        :aria-label="$t('player__queue')"
        data-player-queue
      >
        <header :class="$style.head">
          <h3 :class="$style.title">{{ $t('player__queue') }}</h3>
          <span :class="$style.meta">
            {{ isTempPlay ? $t('player__queue_temp') : $t('player__queue_count', { num: queue.length }) }}
          </span>
          <button
            type="button"
            :class="$style.closeBtn"
            :aria-label="$t('close')"
            @click="close"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <common-empty-state
          v-if="queue.length === 0"
          variant="section"
          icon="history"
          :title="$t('player__queue_empty')"
        />
        <ul v-else :class="$style.list" class="scroll">
          <li
            v-for="(item, index) in visibleQueue"
            :key="item.musicInfo.id + '_' + index"
            :class="[$style.row, { [$style.rowCurrent]: currentIndex === index }]"
            :data-queue-current="currentIndex === index ? '' : undefined"
            @click="handlePlay(index)"
          >
            <div :class="$style.main">
              <div :class="$style.name" :title="item.musicInfo.name">{{ item.musicInfo.name }}</div>
              <div :class="$style.singer" :title="item.musicInfo.singer">{{ item.musicInfo.singer }}</div>
            </div>
            <span v-if="item.musicInfo.interval" :class="$style.interval">{{ item.musicInfo.interval }}</span>
            <svg v-if="currentIndex === index" :class="$style.playingIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M10 9l6 3-6 3z" fill="currentColor" stroke="none" />
            </svg>
          </li>
          <!-- 渐进渲染哨兵：队列很长时滚近底部自动续批 -->
          <li v-if="!queueDone" ref="dom_queueSentinel" :class="$style.sentinel" aria-hidden="true" />
        </ul>
      </section>
    </transition>
  </teleport>
</template>

<script>
import { computed, nextTick, onBeforeUnmount, ref, watch } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { playMusicInfo, playInfo, tempPlayList } from '@renderer/store/player/state'
import { setPlayMusicInfo } from '@renderer/store/player/action'
import { play, playList } from '@renderer/core/player'
import { getListMusics } from '@renderer/store/list/action'
import { downloadList } from '@renderer/store/download/state'
import { LIST_IDS } from '@common/constants'
import useProgressiveRender from '@renderer/utils/useProgressiveRender'

export default {
  name: 'PlayerQueue',
  props: {
    show: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:show'],
  setup(props, { emit }) {
    const t = useI18n()
    const isTempPlay = computed(() => playMusicInfo.isTempPlay)

    // 队列内容快照：列表缓存是 markRaw 的 Map（无响应性），
    // 照列表页的模式取「拷贝 + 事件刷新」，不直接消费缓存数组。
    // 行结构统一拍平成 { listId, musicInfo } —— 下载列表项自带一层 musicInfo 包装，
    // 用户歌单是裸 MusicInfo，不统一模板就得写两套
    const queue = ref([])
    let queueRequestId = 0
    let queueDisposed = false
    const loadQueue = (force = false) => {
      // 关闭时不复制整表、不发 IPC：只标脏，打开时统一加载。
      if (!force && !props.show) return
      const requestId = ++queueRequestId
      if (playMusicInfo.isTempPlay) {
        queue.value = [...tempPlayList]
        return
      }
      const id = playInfo.playerListId
      if (id == null) {
        queue.value = []
        return
      }
      if (id === LIST_IDS.DOWNLOAD) {
        queue.value = downloadList.map(item => ({ listId: id, musicInfo: item }))
        return
      }
      getListMusics(id).then(l => {
        // 快速切列表时，旧请求后返回不能覆盖新队列
        if (queueDisposed || requestId !== queueRequestId || id !== playInfo.playerListId) return
        queue.value = l.map(item => ({ listId: id, musicInfo: item }))
      }).catch(() => {
        if (!queueDisposed && requestId === queueRequestId) queue.value = []
      })
    }

    watch(() => playMusicInfo.isTempPlay, () => { loadQueue() })
    watch(() => playInfo.playerListId, () => { loadQueue() })
    // 临时列表是被整体 push/clear 的，长度是唯一可靠的变更信号
    watch(() => tempPlayList.length, () => { loadQueue() })
    const handleMyListUpdate = (ids) => {
      if (!props.show || playMusicInfo.isTempPlay) return
      if (playInfo.playerListId == null || !ids.includes(playInfo.playerListId)) return
      loadQueue()
    }
    window.app_event.on('myListUpdate', handleMyListUpdate)
    onBeforeUnmount(() => {
      queueDisposed = true
      queueRequestId++
      window.app_event.off('myListUpdate', handleMyListUpdate)
    })

    const {
      visible: visibleQueue,
      done: queueDone,
      sentinel: dom_queueSentinel,
    } = useProgressiveRender(queue, { batch: 60, key: computed(() => playInfo.playerListId ?? playMusicInfo.isTempPlay) })

    const currentIndex = computed(() => {
      if (playMusicInfo.isTempPlay) {
        return tempPlayList.findIndex(item => item.musicInfo.id === playMusicInfo.musicInfo?.id)
      }
      if (playMusicInfo.listId !== playInfo.playerListId) return -1
      return playInfo.playIndex
    })

    const close = () => {
      emit('update:show', false)
    }

    const handlePlay = (index) => {
      if (playMusicInfo.isTempPlay) {
        const item = queue.value[index]
        if (!item) return
        // 临时队列内的切换：保住 tempPlayList 不被清，逐首跳
        setPlayMusicInfo(item.listId, item.musicInfo, true)
        play()
        return
      }
      const id = playInfo.playerListId
      if (id == null) return
      playList(id, index)
    }

    // 打开时把当前播放行滚进视口
    watch(() => props.show, (val) => {
      if (!val) return
      loadQueue(true)
      void nextTick(() => {
        document.querySelector('[data-player-queue] [data-queue-current]')?.scrollIntoView({ block: 'center' })
      }).catch(() => {})
    }, { immediate: true })

    // Esc 只在抽屉开着时监听：常驻全局 keydown 会让每一次按键都多走一次判断
    const handleKeydown = (event) => {
      if (event.key === 'Escape') close()
    }
    watch(() => props.show, (val) => {
      if (val) window.addEventListener('keydown', handleKeydown)
      else window.removeEventListener('keydown', handleKeydown)
    }, { immediate: true })
    onBeforeUnmount(() => {
      window.removeEventListener('keydown', handleKeydown)
    })

    return {
      t,
      isTempPlay,
      queue,
      visibleQueue,
      queueDone,
      dom_queueSentinel,
      currentIndex,
      close,
      handlePlay,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.mask {
  position: fixed;
  inset: 0;
  z-index: 400;
}

.drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: var(--den-playbar-h);
  width: 340px;
  z-index: 401;
  display: flex;
  flex-flow: column nowrap;
  background-color: var(--color-panel);
  border-left: 1px solid var(--color-line);
  box-shadow: @elevation-2;
}

.head {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  padding: @space-3 @space-4;
  border-bottom: 1px solid var(--color-line);
}
.title {
  margin: 0;
  font-size: var(--den-fs-title);
  font-weight: 600;
  color: var(--color-font);
}
.meta {
  margin-left: auto;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}
.closeBtn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--den-hit-h);
  height: var(--den-hit-h);
  border: 0;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: background-color @duration-1 @ease-standard, color @duration-1 @ease-standard;
  &:hover {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
}

.list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  list-style: none;
  margin: 0;
  padding: @space-2 @space-2 @space-4;
}
.row {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  padding: @space-15 @space-2;
  border-radius: @radius-control;
  cursor: pointer;
  transition: background-color @duration-1 @ease-standard;
  &:hover {
    background-color: var(--color-hover);
  }
}
.rowCurrent {
  background-color: var(--color-selected);
  .name {
    color: var(--color-primary);
  }
}
.main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-flow: column nowrap;
  gap: 1px;
}
.name {
  font-size: var(--den-fs-body);
  color: var(--color-font);
  .mixin-ellipsis-1();
}
.singer {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
  .mixin-ellipsis-1();
}
.interval {
  flex: none;
  font-size: var(--den-fs-num);
  color: var(--color-font-label);
  font-variant-numeric: tabular-nums;
}
.playingIcon {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--color-primary);
}
.sentinel {
  list-style: none;
  height: 1px;
}

// @duration-2 240ms 是「展开收起」的档位（L2 §七）
.queue-slide-enter-active,
.queue-slide-leave-active {
  transition: transform @duration-2 @ease-standard;
}
.queue-slide-enter-from,
.queue-slide-leave-to {
  transform: translateX(100%);
}
.queue-fade-enter-active,
.queue-fade-leave-active {
  transition: opacity @duration-1 @ease-standard;
}
.queue-fade-enter-from,
.queue-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .queue-slide-enter-active,
  .queue-slide-leave-active,
  .queue-fade-enter-active,
  .queue-fade-leave-active {
    transition: none;
  }
}
</style>
