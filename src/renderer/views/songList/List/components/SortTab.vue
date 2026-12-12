<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-22 -->
<template>
  <!-- P16：从「下划线 tab」改成和顶栏音源同源的一排分段控件，一次点击直接换排序。
       列表只来自当前音源的 sortList —— 酷狗有 推荐/最热/最新/热藏/飙升 五项，
       其余音源只有自己真实支持的项；不画任何点了没数据的假排序。 -->
  <div v-if="list.length" :class="$style.sortSwitch" role="group" data-sonar-home-control="sort" :aria-label="t('songlist__sort')" :title="t('songlist__sort')">
    <button
      v-for="item in list" :key="String(item.id)" type="button"
      :class="[$style.segment, { [$style.active]: item.id == sortId }]"
      :aria-label="item.name" :aria-pressed="item.id == sortId"
      @click="handleToggle(item.id)"
    >{{ item.name }}</button>
  </div>
</template>

<script setup>
import { watch, shallowReactive } from '@common/utils/vueTools'
import { sortList } from '@renderer/store/songList/state'
import { useRouter, useRoute } from '@common/utils/vueRouter'
import { useI18n } from '@renderer/plugins/i18n'

const props = defineProps({
  source: {
    type: String,
    required: true,
  },
  tagId: {
    type: String,
    required: true,
  },
  sortId: {
    type: [String, Number],
    default: '',
  },
})

const router = useRouter()
const route = useRoute()
const t = useI18n()

const list = shallowReactive([])

const handleToggle = (id) => {
  void router.replace({
    path: route.path,
    query: {
      source: props.source,
      tagId: props.tagId,
      sortId: id,
    },
  })
}

watch(() => props.source, (source) => {
  if (!source) return
  const _list = sortList[source] ?? []
  list.splice(0, list.length, ..._list)
  // 换源后 sortId 可能是上一个音源的残留（酷狗的 '8' 飙升在酷我并不存在）。
  // 让它落到新源的第一项：分段控件有选中态，列表也按真实支持的 id 重新取。
  if (!list.length) return
  let matched = false
  for (const item of list) {
    if (item.id == props.sortId) {
      matched = true
      break
    }
  }
  if (!matched) handleToggle(list[0].id)
}, {
  immediate: true,
})
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

// P16：共用外框 + 段间 1px 细线，与顶栏音源分段同一套 Veriscan 语言。
.sortSwitch {
  flex: none;
  display: flex;
  align-items: center;
  height: var(--den-bar-ctrl-h);
  box-sizing: border-box;
  border: 1px solid var(--color-line);
  border-radius: @radius-control;
  background-color: var(--color-raised);
  overflow: hidden;
}

.segment {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-width: 34px;
  padding: 0 9px;
  border: none;
  border-right: 1px solid var(--color-line);
  background-color: transparent;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  &:last-child {
    border-right: none;
  }
  &:hover:not(.active) {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: -2px;
  }
}

.active {
  background-color: var(--color-selected);
  color: var(--color-primary-dark-200);
  font-weight: 500;
}
</style>
