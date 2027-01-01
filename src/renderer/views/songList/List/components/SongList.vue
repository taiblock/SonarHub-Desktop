<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21; Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div :class="$style.container">
    <div v-show="!props.listInfo.noItemLabel" ref="dom_list_ref" :class="$style.listContent" class="scroll">
      <ul>
        <li
          v-for="item in props.listInfo.list"
          :key="item.id"
          :class="$style.item"
          data-songlist-card
          :data-songlist-id="item.id"
        >
          <!-- 整卡点击层：单独一个 button，避免「role=button 的卡片里再套播放键」的嵌套交互 -->
          <button
            type="button"
            :class="$style.cardHit"
            :aria-label="item.name"
            :title="item.name"
            @click="toDetail(item)"
          />
          <div :class="$style.image">
            <svg :class="$style.coverFallback" viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="none" stroke="currentColor">
              <circle cx="50" cy="50" r="43" opacity=".18" />
              <circle cx="50" cy="50" r="38" opacity=".28" />
              <circle cx="50" cy="50" r="33" opacity=".42" />
              <path d="M31 47v6m7-12v18m8-28v38m8-32v26m8-21v16m7-11v6" stroke-width="4.5" stroke-linecap="round" />
            </svg>
            <img
              v-if="item.img" :key="item.img" :class="$style.img" loading="lazy" decoding="async"
              :src="item.img" alt="" @load="showCover"
            >
            <span v-if="item.play_count != null" :class="$style.playCount">
              <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false">
                <path d="M4 14v-2a8 8 0 0 1 16 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                <rect x="3" y="13" width="4" height="6" rx="1.6" fill="currentColor" />
                <rect x="17" y="13" width="4" height="6" rx="1.6" fill="currentColor" />
              </svg>
              {{ formatCount(item.play_count) }}
            </span>
            <button
              type="button"
              :class="$style.playBtn"
              :disabled="playingId === item.id"
              :aria-label="$t('list__play') + ' ' + item.name"
              @click.stop="playItem(item)"
            >
              <svg v-if="playingId !== item.id" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                <path d="M8 5.5v13l10-6.5z" fill="currentColor" />
              </svg>
              <span v-else :class="$style.spinner" aria-hidden="true" />
            </button>
          </div>
          <div :class="$style.desc">
            <h4 :title="item.name">{{ item.name }}</h4>
            <div :class="$style.meta">
              <p :class="$style.author" :title="item.author">{{ item.author }}</p>
              <span v-if="item.total != null" :class="$style.total">
                <svg-icon name="music" />{{ item.total }}
              </span>
              <span v-if="item.time" :class="$style.time">{{ item.time }}</span>
              <span v-if="visibleSource" :class="$style.source">{{ item.source }}</span>
            </div>
          </div>
        </li>
      </ul>
      <div :class="$style.pagination">
        <material-pagination :count="props.listInfo.total" :limit="props.listInfo.limit" :page="props.listInfo.page" @btn-click="togglePage" />
      </div>
    </div>
    <common-empty-state
      v-if="props.listInfo.noItemLabel"
      variant="page"
      icon="music"
      :title="props.listInfo.noItemLabel"
      data-songlist-empty
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from '@common/utils/vueTools'
import type { ListInfo, ListInfoItem } from '@renderer/store/songList/state'
import { useRoute, useRouter } from '@common/utils/vueRouter'
import { formatPlayCount } from '@renderer/utils'
import { playSongListDetail } from '../../Detail/action'


const props = withDefaults(defineProps<{
  listInfo: ListInfo
  visibleSource?: boolean
}>(), {
  visibleSource: false,
})

const router = useRouter()
const route = useRoute()

const dom_list_ref = ref<HTMLElement | null>(null)

const emit = defineEmits(['toggle-page'])


// A changed URL remounts the image; an empty or failed URL keeps the built-in cover.
const showCover = (event: Event) => {
  if (event.currentTarget instanceof HTMLImageElement) event.currentTarget.setAttribute('data-loaded', '')
}

const togglePage = (page: number) => {
  emit('toggle-page', page)
}

const toDetail = (info: ListInfoItem) => {
  void router.push({
    path: '/songList/detail',
    query: {
      source: info.source,
      id: info.id,
      picUrl: info.img,
      fromName: route.name as string,
    },
  })
}

// P56：播放量有的源已经格式化过（「248.3万」），有的还是数字字符串。
// 只有纯数字才走单位换算，否则会把「万」再除一次。
const formatCount = (count: string | number) => {
  const text = String(count)
  return /^\d+$/.test(text) ? formatPlayCount(Number(text)) : text
}

// 「播放」直接听整张歌单，不进详情页；播放中只禁用当前这张卡，避免连点重复拉全量。
const playingId = ref('')
const playItem = async(info: ListInfoItem) => {
  if (playingId.value) return
  playingId.value = info.id
  try {
    await playSongListDetail(info.id, info.source)
  } finally {
    playingId.value = ''
  }
}

defineExpose({
  scrollTo(top: number) {
    dom_list_ref.value?.scrollTo({
      top,
      // behavior: 'smooth',
    })
  },
  getScrollTop() {
    return dom_list_ref.value?.scrollTop ?? 0
  },
})


</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.container {
  overflow: hidden;
  height: 100%;
  display: flex;
  flex-flow: column nowrap;
  position: relative;
}

.listContent {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  display: flex;
  flex-flow: column nowrap;
  font-size: var(--den-fs-head);
  box-sizing: border-box;
  padding: @space-4 @space-6 0;

  ul {
    /* P56：对标网易云/QQ 的封面卡片墙。auto-fill 让最后一排自然左对齐，
       164px 是「封面仍能辨认」的下限；再窄就减少列数而不是把封面压成一条。 */
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(164px, 1fr));
    align-content: start;
    gap: @space-6 @space-4;
  }
}
.item {
  position: relative;
  min-width: 0;
  box-sizing: border-box;
  border-radius: @radius-card;

  &:has(.cardHit:focus-visible) {
    outline: 2px solid var(--color-primary);
    outline-offset: 4px;
  }
  &:hover {
    .img {
      transform: scale(1.045);
    }
    .playBtn {
      opacity: 1;
      transform: translateY(0);
    }
  }
}
/* 透明点击层盖住整张卡（含标题），播放键 z-index 更高，点击不会误进详情 */
.cardHit {
  position: absolute;
  inset: 0;
  z-index: 3;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: @radius-card;
}
.image {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  background-color: var(--color-hover);
  border-radius: @radius-card;
  overflow: hidden;
  box-shadow: @elevation-1;

  /* 顶部与底部各压一层渐变：播放量白字在浅色封面上也能读，
     同时给右下播放键一个落点；不参与交互。 */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: linear-gradient(180deg, rgba(0, 0, 0, .26) 0%, rgba(0, 0, 0, 0) 30%, rgba(0, 0, 0, 0) 62%, rgba(0, 0, 0, .20) 100%);
  }
}
.coverFallback {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 20%;
  color: rgba(255, 255, 255, .86);
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 26%, #7993ab), #20334c);
  pointer-events: none;
}
.item:nth-child(3n + 2) .coverFallback {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 20%, #859b94), #214449);
}
.item:nth-child(3n) .coverFallback {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 24%, #a48994), #513e56);
}
.img {
  position: relative;
  opacity: 0;
  &[data-loaded] {
    opacity: 1;
  }
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform .35s cubic-bezier(.2, .8, .2, 1);
}
.playCount {
  .mixin-tabular-readout();
  position: absolute;
  top: @space-1;
  right: @space-2;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  max-width: calc(100% - @space-4);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #fff;
  font-size: 10px; // 封面角标：不属于正文密度层级
  line-height: 16px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, .45);
}
.playBtn {
  position: absolute;
  right: @space-25;
  bottom: @space-25;
  z-index: 4;
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity .18s ease, transform .18s ease, background-color .2s ease;
  background-color: var(--color-font);
  color: var(--color-canvas);
  box-shadow: 0 4px 12px rgba(0, 0, 0, .24);

  &:focus-visible {
    opacity: 1;
    transform: translateY(0);
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
  &:hover {
    transform: scale(1.07);
  }
  &[disabled] {
    opacity: 1;
    transform: translateY(0);
    cursor: wait;
  }
}
.spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  border-right-color: transparent;
  animation: songlist-spin .7s linear infinite;
}
@keyframes songlist-spin {
  to { transform: rotate(360deg); }
}

.desc {
  min-width: 0;
  padding: @space-2 2px 0;
  overflow: hidden;

  h4 {
    font-size: var(--den-fs-head);
    font-weight: 500;
    line-height: 1.45;
    height: 2.9em;
    color: var(--color-font);
    .mixin-ellipsis-2();
  }
}
.meta {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  margin-top: 3px;
  min-width: 0;
  font-size: var(--den-fs-label);
  line-height: 1.3;
  color: var(--color-font-label);
}
.author {
  flex: 1 1 auto;
  min-width: 0;
  .mixin-ellipsis-1();
}
.total,
.time {
  .mixin-tabular-readout();
}
.total,
.time,
.source {
  flex: none;
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  svg {
    width: 11px;
    height: 11px;
    margin-right: 3px;
    opacity: .8;
  }
}
.source {
  color: var(--color-primary);
}
.pagination {
  flex: none;
  text-align: center;
  padding: @space-4 0;
}

</style>
