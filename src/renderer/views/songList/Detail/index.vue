<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div :class="$style.container">
    <header :class="$style.hero" data-detail-hero>
      <div
        :class="$style.cover"
        :style="{ backgroundImage: 'url(' + (picUrl || listDetailInfo.info.img) + ')' }"
        aria-hidden="true"
      />
      <div :class="$style.heroMain">
        <p :class="$style.eyebrow">{{ sourceName }} · {{ $t('songlist__detail_eyebrow') }}</p>
        <h1 :title="listDetailInfo.info.name">{{ listDetailInfo.info.name }}</h1>
        <p v-if="listDetailInfo.info.desc" :class="$style.desc" :title="listDetailInfo.info.desc">{{ listDetailInfo.info.desc }}</p>
        <div :class="$style.meta">
          <span v-if="authorName" :class="$style.author">{{ authorName }}</span>
          <span v-if="listDetailInfo.total" data-detail-count>
            {{ $t('songlist__tracks_count', { num: listDetailInfo.total }) }}
          </span>
          <span v-if="listDetailInfo.info.play_count" :class="$style.playCount">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
              <path d="M4 14v-2a8 8 0 0 1 16 0v2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              <rect x="3" y="13" width="4" height="6" rx="1.6" fill="currentColor" />
              <rect x="17" y="13" width="4" height="6" rx="1.6" fill="currentColor" />
            </svg>
            {{ formatCount(listDetailInfo.info.play_count) }}
          </span>
        </div>
      </div>
      <div :class="$style.actions">
        <button
          type="button"
          :class="$style.playAll"
          :disabled="!!listDetailInfo.noItemLabel || playingAll"
          data-detail-play-all
          @click="handlePlayAll"
        >
          <span v-if="playingAll" :class="$style.spinner" aria-hidden="true" />
          <svg v-else viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
            <path d="M8 5.5v13l10-6.5z" fill="currentColor" />
          </svg>
          {{ $t('songlist__play_all') }}
        </button>
        <button
          type="button"
          :class="$style.secondaryBtn"
          :disabled="!!listDetailInfo.noItemLabel || collecting"
          @click="handleCollect"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M12 20s-7-4.35-7-9.2A3.8 3.8 0 0 1 12 8.4a3.8 3.8 0 0 1 7 2.4C19 15.65 12 20 12 20Z" />
          </svg>
          {{ $t('list__collect') }}
        </button>
        <button
          type="button"
          :class="$style.backBtn"
          :aria-label="$t('back')"
          :title="$t('back')"
          data-detail-back
          @click="handleBack"
        >
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M14.5 5.5 8 12l6.5 6.5" />
          </svg>
        </button>
      </div>
    </header>
    <div :class="$style.list">
      <material-online-list
        ref="listRef"
        :page="listDetailInfo.page"
        :limit="listDetailInfo.limit"
        :total="listDetailInfo.total"
        :list="listDetailInfo.list"
        :no-item="listDetailInfo.noItemLabel"
        @play-list="handlePlayList"
        @toggle-page="togglePage"
      />
    </div>
  </div>
</template>

<script lang="ts">
import { computed, ref, watch } from '@common/utils/vueTools'
import { listDetailInfo } from '@renderer/store/songList/state'
import { setVisibleListDetail } from '@renderer/store/songList/action'
import { useRouter } from '@common/utils/vueRouter'
import { addSongListDetail, playSongListDetail } from './action'
import useList from './useList'
import useKeyBack from './useKeyBack'
import { sourceNames } from '@renderer/store'
import { formatPlayCount } from '@renderer/utils'


const source = ref<LX.OnlineSource>('kw')
const id = ref<string>('')
const page = ref<number>(1)
const picUrl = ref<string>('')
const refresh = ref<boolean>(false)


interface Query {
  source?: string
  id?: string
  page?: string
  picUrl?: string
  refresh?: 'true'
  fromName?: string
}

const verifyQueryParams = async function(this: any, to: { query: Query, path: string }, from: any, next: (route?: { path: string, query: Query }) => void) {
  let _source = to.query.source
  let _id = to.query.id
  let _page: string | undefined = to.query.page
  let _picUrl: string | undefined = to.query.picUrl
  let _refresh: 'true' | undefined = to.query.refresh

  if (_source == null || _id == null) {
    if (listDetailInfo.key) {
      _source = listDetailInfo.source
      _id = listDetailInfo.id
      _page = listDetailInfo.page.toString()
      _picUrl = listDetailInfo.info.img
    } else {
      setVisibleListDetail(false)
      next({ path: '/songList/list', query: {} })
      return
    }

    next({
      path: to.path,
      query: { ...to.query, source: _source, id: _id, page: _page, picUrl: _picUrl, refresh: _refresh },
    })
    return
  }
  next()
  setVisibleListDetail(true)
  source.value = _source as LX.OnlineSource
  id.value = _id
  page.value = _page ? parseInt(_page) : 1
  picUrl.value = _picUrl ?? ''
  refresh.value = _refresh ? _refresh == 'true' : false
  if (to.query.fromName) window.lx.songListInfo.fromName = to.query.fromName
}


export default {
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const router = useRouter()

    const {
      listRef,
      listDetailInfo,
      getListData,
      handlePlayList,
    } = useList()


    const togglePage = (page: number) => {
      void getListData(source.value, id.value, page, refresh.value)
    }

    const handleBack = () => {
      setVisibleListDetail(false)
      if (window.lx.songListInfo.fromName) void router.replace({ name: window.lx.songListInfo.fromName })
      else router.back()
    }

    // P56：头部动作也要有「正在拉全量」的反馈。原实现连点会并发多轮分页请求。
    const playingAll = ref(false)
    const collecting = ref(false)
    const handlePlayAll = async() => {
      if (playingAll.value) return
      playingAll.value = true
      try {
        await playSongListDetail(listDetailInfo.id, listDetailInfo.source, listDetailInfo.list)
      } finally {
        playingAll.value = false
      }
    }
    const handleCollect = async() => {
      if (collecting.value) return
      collecting.value = true
      try {
        await addSongListDetail(listDetailInfo.id, listDetailInfo.source, listDetailInfo.info.name)
      } finally {
        collecting.value = false
      }
    }
    const sourceName = computed(() => sourceNames.value[source.value] ?? source.value)
    // 部分源在作者缺失时回填的是内部用户 id（kw8451229222），不是可展示的作者名。
    const authorName = computed(() => {
      const author = listDetailInfo.info.author?.trim() ?? ''
      return /^(kw|wy|kg|tx|mg|bd)\d+$/i.test(author) ? '' : author
    })
    const formatCount = (count: string | number) => {
      const text = String(count)
      return /^\d+$/.test(text) ? formatPlayCount(Number(text)) : text
    }

    useKeyBack(handleBack)

    watch([source, id, page, refresh], async([_source, _id, _page, _refresh]) => {
      if (!_source || !_id) return router.replace({ path: '/songList/list' })
      // console.log(_source, _id, _page, _refresh, picUrl.value)
      // source.value = _source
      // id.value = _id
      // refresh.value = _refresh
      // page.value = _page ?? 1
      void getListData(_source, _id, _page, _refresh)
    }, {
      immediate: true,
    })

    return {
      source,
      id,
      page,
      picUrl,
      listDetailInfo,
      listRef,
      togglePage,
      addSongListDetail,
      playSongListDetail,
      handlePlayList,
      handleBack,
      playingAll,
      collecting,
      handlePlayAll,
      handleCollect,
      sourceName,
      authorName,
      formatCount,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.container {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-flow: column nowrap;
}

/* P56：详情页头部从「80px 横条」改成流媒体常见的封面 + 标题 + 元信息 + 主动作。
   高度由内容撑开（约 148px），但描述最多两行，不会把歌曲列表挤没。 */
.hero {
  position: relative;
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-4;
  padding: @space-4 @space-6 @space-4 @space-6;
  overflow: hidden;

  /* 极淡的主色氛围：只在头部右侧渐隐，不使用整幅模糊封面（会抢歌曲列表） */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(100deg, transparent 30%, var(--color-primary-background-hover) 130%);
    opacity: .55;
  }
}
.cover {
  position: relative;
  z-index: 1;
  flex: none;
  width: 112px;
  height: 112px;
  border-radius: @radius-card;
  background-color: var(--color-hover);
  background-position: center;
  background-size: cover;
  box-shadow: @elevation-2;
}
.heroMain {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  min-width: 0;
  align-self: stretch;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
}
.eyebrow {
  margin: 0 0 @space-1;
  font-size: 10px; // 来源/类型眉题：展示级小字，不参与密度
  letter-spacing: .08em;
  color: var(--color-font-label);
  text-transform: uppercase;
}
h1 {
  margin: 0;
  font-size: clamp(18px, 1.7vw, 26px); // 展示级标题：不跟随密度正文档
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -.01em;
  color: var(--color-font);
  .mixin-ellipsis-2();
}
.desc {
  margin: @space-15 0 0;
  max-width: 760px;
  font-size: var(--den-fs-body);
  line-height: 1.5;
  color: var(--color-font-label);
  .mixin-ellipsis(2);
}
.meta {
  display: flex;
  flex-flow: row wrap;
  align-items: center;
  gap: @space-1 @space-3;
  margin-top: @space-2;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);

  > span {
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }
  .author {
    color: var(--color-primary-font);
    font-weight: 500;
  }
  .playCount svg {
    margin-right: 4px;
    opacity: .8;
  }
  > span + span::before {
    content: '·';
    margin-right: @space-3;
    color: var(--color-line-strong);
  }
}
.actions {
  position: relative;
  z-index: 1;
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
  padding-left: @space-4;
}
.playAll {
  height: 34px;
  padding: 0 @space-4;
  border: none;
  border-radius: 17px;
  display: inline-flex;
  align-items: center;
  gap: @space-15;
  cursor: pointer;
  font-size: var(--den-fs-body);
  font-weight: 500;
  /* 用「正文色底 + 画布色字」而不是 button-selected：后者在多套彩色主题里是
     半透明主色 + 深色字，放在白色封面上对比不足；这对 token 在明暗主题下都反转成立。 */
  background-color: var(--color-font);
  color: var(--color-canvas);
  transition: transform .15s ease, opacity .2s ease, background-color .2s ease;

  &:hover:not([disabled]) {
    transform: translateY(-1px);
    opacity: .92;
  }
  &:active:not([disabled]) {
    transform: translateY(0);
  }
  &[disabled] {
    color: var(--color-button-font-disabled);
    background-color: var(--color-button-background-disabled);
    cursor: default;
  }
}
.secondaryBtn {
  height: 34px;
  padding: 0 @space-3;
  border: 1px solid var(--color-line-strong);
  border-radius: 17px;
  display: inline-flex;
  align-items: center;
  gap: @space-1;
  cursor: pointer;
  font-size: var(--den-fs-body);
  background-color: transparent;
  color: var(--color-font);
  transition: background-color .2s ease, border-color .2s ease;

  &:hover:not([disabled]) {
    background-color: var(--color-hover);
    border-color: var(--color-font-label);
  }
  &[disabled] {
    color: var(--color-button-font-disabled);
    border-color: var(--color-line);
    cursor: default;
  }
}
.backBtn {
  width: 32px;
  height: 32px;
  margin-left: @space-1;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: transparent;
  color: var(--color-font-label);
  transition: background-color .2s ease, color .2s ease;

  &:hover {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
}
.spinner {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  border-right-color: transparent;
  animation: detail-spin .7s linear infinite;
}
@keyframes detail-spin {
  to { transform: rotate(360deg); }
}

.list {
  position: relative;
  width: 100%;
  min-height: 0;
  flex: 1 1 auto;
}

@media (max-width: 1000px) {
  .hero {
    gap: @space-3;
    padding-right: @space-4;
  }
  .cover {
    width: 88px;
    height: 88px;
  }
  .desc {
    display: none;
  }
  .actions {
    padding-left: @space-2;
  }
  .playAll {
    padding: 0 @space-3;
  }
  .secondaryBtn {
    width: 34px;
    padding: 0;
    justify-content: center;
    font-size: 0; // 窄窗只留心形图标，aria-label 仍读「收藏」
    gap: 0;
  }
}
</style>

