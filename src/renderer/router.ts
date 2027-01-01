// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
/* eslint-disable @typescript-eslint/no-var-requires */
// Modified by lx-optimize on 2026-11-22
// import Vue from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'


const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    // P13：/search 不再是一个路由页 —— 搜索改成内容区浮层（components/layout/SearchPanel.vue），
    // 每一页都能唤起，左侧「发现」入口也一起去掉
    {
      path: '/songList/list',
      name: 'SongList',
      component: require('./views/songList/List/index.vue').default,
      meta: {
        name: 'SongList',
      },
    },
    {
      path: '/recommend',
      name: 'LocalRecommend',
      component: require('./views/Recommend/index.vue').default,
      meta: { name: 'SongList' },
    },
    {
      path: '/songList/detail',
      name: 'SongListDetail',
      component: require('./views/songList/Detail/index.vue').default,
      meta: {
        name: 'SongList',
      },
    },
    {
      path: '/leaderboard',
      name: 'Leaderboard',
      component: require('./views/Leaderboard/index.vue').default,
      meta: {
        name: 'Leaderboard',
      },
    },
    {
      path: '/list',
      name: 'List',
      component: require('./views/List/index.vue').default,
      meta: {
        name: 'List',
      },
    },
    {
      path: '/history',
      name: 'History',
      component: require('./views/History/index.vue').default,
      meta: {
        name: 'History',
      },
    },
    {
      path: '/localMusic',
      name: 'LocalMusic',
      component: require('./views/LocalMusic/index.vue').default,
      meta: {
        name: 'LocalMusic',
      },
    },
    {
      path: '/download',
      name: 'Download',
      component: require('./views/Download/index.vue').default,
      meta: {
        name: 'Download',
      },
    },
    {
      path: '/setting',
      name: 'Setting',
      component: require('./views/Setting/index.vue').default,
      meta: {
        name: 'Setting',
      },
    },
    { path: '/:pathMatch(.*)*', redirect: '/songList/list' },
  ],
  linkActiveClass: 'active-link',
  linkExactActiveClass: 'exact-active-link',
})


export default router
