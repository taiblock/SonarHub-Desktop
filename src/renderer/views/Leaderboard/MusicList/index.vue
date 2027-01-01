<template>
  <div :class="$style.container">
    <div :class="$style.collectionToolbar">
      <button type="button" class="btn btn-theme" :disabled="!props.boardId || playingOrdered" @click="handlePlayOrdered">
        {{ $t('list__play_ordered') }}
      </button>
      <button v-if="retry" type="button" class="btn btn-theme" @click="retryList">
        {{ $t('leaderboard__retry') }}
      </button>
    </div>
    <material-online-list
      ref="listRef"
      :page="listDetailInfo.page"
      :limit="listDetailInfo.limit"
      :total="listDetailInfo.total"
      :list="listDetailInfo.list"
      :no-item="listDetailInfo.noItemLabel"
      @show-menu="hideListsMenu"
      @play-list="handlePlayList"
      @toggle-page="togglePage"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from '@common/utils/vueTools'
import { playSongListDetail } from '../action'
import useList from './useList'


const props = defineProps<{
  source: LX.OnlineSource
  boardId?: string
}>()

const emit = defineEmits(['show-menu'])

const {
  listRef,
  listDetailInfo,
  getList,
  retry,
  retryList,
  handlePlayList,
} = useList()

watch(() => props.boardId, (boardId) => {
  if (!boardId) return
  getList(boardId, 1)
}, {
  immediate: true,
})


const playingOrdered = ref(false)
const handlePlayOrdered = async() => {
  if (!props.boardId || playingOrdered.value) return
  playingOrdered.value = true
  try {
    await playSongListDetail(props.boardId, undefined, 0, true)
  } finally {
    playingOrdered.value = false
  }
}

const hideListsMenu = () => {
  emit('show-menu')
}

const togglePage = (page: number) => {
  getList(listDetailInfo.id, page)
}

const hideMenu = () => {
  listRef.value.handleMenuClick()
}

defineExpose({ hideMenu })


</script>


<style lang="less" module>
.container {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;

  > :last-child {
    min-height: 0;
    flex: 1 1 0;
  }
}

.collectionToolbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
}

.list {
  overflow: hidden;
  height: 100%;
  flex: auto;
}

</style>
