<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div id="my-list" ref="dom_root" :class="$style.container" @click="handleContainerClick">
    <MyList ref="myList" :list-id="listId" @show-menu="$refs.musicList.handleMenuClick()" />
    <MusicList ref="musicList" :list-id="listId" @show-menu="$refs.myList.handleMenuClick()" />
  </div>
</template>

<script>
import { getListPrevSelectId } from '@renderer/utils/data'
import { ref } from '@common/utils/vueTools'
import useScrollTitle from '@renderer/utils/useScrollTitle'

import MyList from './MyList/index.vue'
import MusicList from './MusicList/index.vue'

export default {
  name: 'List',
  components: {
    MyList,
    MusicList,
  },
  async beforeRouteEnter(to, from, next) {
    let id = to.query.id
    if (!id) {
      id = await getListPrevSelectId()
      next({
        path: to.path,
        query: { id },
      })
    } else next()
  },
  beforeRouteUpdate(to, from) {
    // console.log(to, from)
    if (to.query.updated) return
    let id = to.query.id
    if (id == null) return
    // if (!getList(id)) {
    //   id = defaultList.id
    // }
    this.listId = id
    const scrollIndex = to.query.scrollIndex
    const isAnimation = from.query.id == to.query.id
    this.$refs.musicList?.handleRestoreScroll(scrollIndex, isAnimation)

    return {
      path: '/list',
      query: { id, updated: true },
    }
  },
  beforeRouteLeave(to, from) {
    this.$refs.musicList?.saveListPosition()
  },
  setup() {
    const dom_root = ref(null)
    const scrollTitle = ref('')
    // M7：歌曲列表滚下去后，顶栏补一行当前列表名
    useScrollTitle(scrollTitle, dom_root)
    return { dom_root, scrollTitle }
  },
  data() {
    return {
      listId: null,
    }
  },
  watch: {
    listId: {
      immediate: true,
      handler(id) {
        // listId 由 created 赋值，immediate 时可能还是 null，退回路由参数
        const target = id ?? this.$route.query.id
        const lists = window.lxData.userLists ?? []
        const hit = lists.find(list => list.id === target)
        this.scrollTitle = hit?.name ?? this.$t('my_list')
      },
    },
  },
  created() {
    this.listId = this.$route.query.id
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.container {
  overflow: hidden;
  height: 100%;
  display: flex;
  position: relative;
}

</style>
