<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div :class="$style.container">
    <div :class="$style.header" data-sonar-playlist-toolbar>
      <div :class="$style.left">
        <tag-list :source="source" :tag-id="tagId" :sort-id="sortId" />
        <sort-tab :source="source" :tag-id="tagId" :sort-id="sortId" />
      </div>
      <router-link :to="{ name: 'LocalRecommend' }" :class="[$style.btn, $style.recommend]" data-sonar-recommend-entry>{{ $t('local_rec_title') }}</router-link>
      <base-btn :class="$style.btn" :title="$t('songlist__import_input_tip_1')" data-sonar-home-control="open-list" outline min @click="visibleOpenSongListModal = true">{{ $t('songlist__import_input_show_btn') }}</base-btn>
      <base-selection :model-value="source" :class="$style.select" :title="playlistSourceTitle" data-sonar-home-control="playlist-source" :list="sourceList" item-key="id" item-name="name" @update:model-value="handleToggleSource" />
    </div>
    <list-view :source="source" :tag-id="tagId" :sort-id="sortId" :page="page" />
    <open-list-modal v-model="visibleOpenSongListModal" :source-list="sourceList" />
  </div>
</template>

<script lang="ts">
import { computed, ref } from '@common/utils/vueTools'
import { getSongListSetting, setSongListSetting } from '@renderer/utils/data'
import TagList from './components/TagList.vue'
import SortTab from './components/SortTab.vue'
import OpenListModal from './components/OpenListModal.vue'
import ListView from './ListView.vue'
import { sources, listInfo, isVisibleListDetail } from '@renderer/store/songList/state'
import { sourceNames } from '@renderer/store'
import { useRoute, useRouter } from '@common/utils/vueRouter'

const source = ref<LX.OnlineSource>('kw')
const tagId = ref<string>('')
const sortId = ref<string>('')
const page = ref<number>(1)


interface Query {
  source?: string
  tagId?: string
  sortId?: string
  page?: string
}

const verifyQueryParams = async function(this: any, to: { query: Query, path: string }, from: any, next: (route?: { path: string, query: Query }) => void) {
  let _source = to.query.source
  let _tagId = to.query.tagId
  let _sortId = to.query.sortId
  let _page: string | undefined = to.query.page

  if (isVisibleListDetail.value) {
    next({ path: '/songList/detail', query: {} })
    return
  } else if (_source == null) {
    if (listInfo.key) {
      _source = listInfo.source
      _tagId = listInfo.tagId
      _sortId = listInfo.sortId
      _page = listInfo.page.toString()
    } else {
      const setting = await getSongListSetting()
      _source = setting.source
      _tagId = setting.tagId
      _sortId = setting.sortId
      _page = '1'
    }

    next({
      path: to.path,
      query: { ...to.query, source: _source, tagId: _tagId, sortId: _sortId, page: _page },
    })
    return
  }
  next()
  source.value = _source as LX.OnlineSource
  tagId.value = _tagId ?? ''
  sortId.value = _sortId ?? ''
  page.value = _page ? parseInt(_page) : 1
  void setSongListSetting({ source: _source, tagId: _tagId, sortId: _sortId })
}


export default {
  components: {
    TagList,
    SortTab,
    ListView,
    OpenListModal,
  },
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const visibleOpenSongListModal = ref(false)

    const sourceList = computed(() => {
      return sources.map(s => ({ id: s, name: sourceNames.value[s] }))
    })
    const playlistSourceTitle = computed(() => sourceNames.value[source.value] ?? source.value)
    const router = useRouter()
    const route = useRoute()
    const handleToggleSource = (id: LX.OnlineSource) => {
      if (id == source.value) return
      void router.replace({
        path: route.path,
        query: {
          source: id,
          tagId: '',
        },
      })
    }

    return {
      source,
      tagId,
      sortId,
      page,
      sourceList,
      playlistSourceTitle,
      handleToggleSource,
      visibleOpenSongListModal,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.container {
  height: 100%;
  display: flex;
  flex-flow: column nowrap;
  position: relative;
}
.header {
  flex: none;
  width: 100%;
  display: flex;
  flex-flow: row nowrap;
  box-sizing: border-box;
  align-items: center;
  gap: @space-2;
  padding: @space-1 @space-2 @space-2;
  font-size: var(--den-fs-body);
}
.left {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: @space-2;
}

.btn {
  box-sizing: border-box;
  height: var(--den-bar-ctrl-h);
  font-size: var(--den-fs-body);
  line-height: normal;
  padding: 0 @space-2;
  white-space: nowrap;
  color: var(--color-font);
  transition: color @transition-fast, background-color @transition-fast;
  &[data-sonar-home-control] {
    background-color: var(--color-raised);
    &:hover {
      background-color: var(--color-hover);
      color: var(--color-primary-font-hover);
    }
    &:focus-visible {
      outline: 1px solid var(--color-primary);
      outline-offset: -2px;
    }
  }
}

@media (max-width: 720px) {
  .header { flex-wrap: wrap; }
  .left { flex-basis: 190px; }
}

.recommend {
  display: inline-flex;
  align-items: center;
  flex: none;
  border: 1px solid var(--color-primary);
  border-radius: 6px;
  font-weight: 650;
}

.select {
  font-size: var(--den-fs-body);
  width: auto;
  flex: none;
  padding: 0;

  &:hover {
    :global(.icon) {
      opacity: 1;
    }
  }


  :global {
    .label-content {
      min-height: 0;
      height: var(--den-bar-ctrl-h);
      font-size: var(--den-fs-body);
      line-height: normal;
      transition: color @transition-fast;
      color: var(--color-font);
      // line-height: 38px;
      // height: 38px;
      border-radius: @radius-control;
      &:hover {
        // background: none !important;
        color: var(--color-primary-font-hover);
        .icon {
          opacity: 1;
          // color: var(--color-primary-font-hover);
        }
      }
    }
    // .label {
    //   color: var(--color-font) !important;
    // }
    .icon {
      svg {
        width: .8em;
      }
      // opacity: .6;
      // transition: color @transition-fast;
      // color: var(--color-font-label);
    }

    .selection-list {
      max-height: 500px;
      box-shadow: @elevation-2;
      li {
        // background-color: var(--color-main-background);
        text-align: center;
        line-height: 38px;
        font-size: var(--den-fs-body);
        &:hover {
          background-color: var(--color-button-background-hover);
        }
        &:active {
          background-color: var(--color-button-background-active);
        }
      }
    }
  }
}

</style>
