<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <div :class="$style.leaderboard">
    <!-- P14：原来这里有一排音源按钮（小蜗/小枸/小秋…），和顶栏的音源下拉是同一件事的两个入口。
         现在只留顶栏下拉，这一页第二行直接从榜单栏开始 -->
    <BoardList ref="boardListRef" :board-id="boardId" :source="source" @show-menu="$refs.musicListRef?.hideMenu()" />
    <div :class="$style.list">
      <MusicList ref="musicListRef" :source="source" :board-id="boardId" @show-menu="$refs.boardListRef?.hideMenu()" />
    </div>
  </div>
</template>

<script>
import { ref } from '@common/utils/vueTools'
import { getLeaderboardSetting, setLeaderboardSetting } from '@renderer/utils/data'
import { sources as boardSources, boardNotice } from '@renderer/store/leaderboard/state'
import BoardList from './BoardList/index.vue'
import MusicList from './MusicList/index.vue'


const source = ref('')
const boardId = ref(null)

const verifyQueryParams = async function(to, from, next) {
  const _source = to.query.source
  const _boardId = to.query.boardId

  // P15：「聚合搜索」(all) 只有搜索能力，没有榜单目录。它混进 URL 会让榜单取目录拿到
  // undefined 再 markRaw 抛异常（整页报错浮层）。这里在进页之前换成一个真有榜单的源，
  // 用一个 query 标记告诉 BoardList 说清楚「换源了，因为聚合没有榜单」。
  if (_source === 'all' || (_source && !boardSources.includes(_source))) {
    const setting = await getLeaderboardSetting()
    const fallback = boardSources.includes(setting.source) ? setting.source : (boardSources[0] ?? 'kw')
    next({ path: to.path, query: { source: fallback } })
    boardNotice.value = window.i18n.t('leaderboard__aggregate_notice')
    return
  }

  // 进页时 URL 常常只带 source（导航栏点进来、或者切源只换 source）：
  // 以前是把 boardId 留给 BoardList 挂载后再 replace 一次，但那一次极容易被并发导航吃掉
  // （vue-router 只给一个 failure 对象，不抛异常），结果就是整条榜单栏没有选中项、表格也不加载。
  // 这里在守卫里一次补齐：补完之后整条 URL 可深链，组件层不用再改路由
  if (_source == null) {
    const setting = await getLeaderboardSetting()
    next({ path: to.path, query: { ...to.query, source: setting.source, boardId: setting.boardId } })
    return
  }
  if (_boardId == null) {
    const setting = await getLeaderboardSetting()
    // 「上次用的 boardId」只在它确实属于当前音源时才复用。
    // 榜单 id 的形状是 `${source}__${num}`（kw__16），所以换源以后旧 id 一定对不上前缀：
    // 早先只比 setting.source，一旦有人在别页先换了源（只写 source 不写 boardId），
    // 这里就会把一个属于旧源的 id 补进 URL，横栏选中项与表格全错一轮。
    const belongs = typeof setting.boardId === 'string' && setting.boardId.startsWith(`${_source}__`)
    if (belongs) {
      next({ path: to.path, query: { ...to.query, boardId: setting.boardId } })
      return
    }
    // 换到没记过的源：只带 source 进去，boardId 交给 BoardList 从新源里挑第一个。
    // 不能在这里 next 一次带空 boardId —— 那会和上面一样变成「空值再进来」的循环
  }

  next()
  source.value = _source
  boardId.value = _boardId
  if (_boardId != null) void setLeaderboardSetting({ source: _source, boardId: _boardId })
}


export default {
  components: {
    BoardList,
    MusicList,
  },
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const musicListRef = ref(null)
    const boardListRef = ref(null)

    return {
      source,
      boardId,
      musicListRef,
      boardListRef,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

// 左栏没了：榜单是横栏，表格占满整宽
.leaderboard {
  height: 100%;
  display: flex;
  flex-flow: column nowrap;
  position: relative;
}
.list {
  position: relative;
  overflow: hidden;
  flex: auto;
  min-height: 0;
  display: flex;
  flex-flow: column nowrap;
}

</style>
