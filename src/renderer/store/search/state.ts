// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by lx-optimize on 2026-11-22
import { ref, shallowReactive } from '@common/utils/vueTools'


export const searchText = ref('')

export type onlineSource = LX.OnlineSource

// P13：搜索不再是一个独立路由页（左侧「发现」入口已去掉），
// 而是内容区里的一个浮层——每一页都能唤起，关掉就回到原来那一页
export const searchPanelVisible = ref(false)
// 浮层里的两个 tab：歌曲 / 歌单
export const searchType = ref<'music' | 'songlist'>('music')
export const searchPage = ref(1)
// 搜索音源：原来存在 /search 的 query 里，页面没了以后得有个明确的归属
// 'all' 是搜索特有的「跨源聚合」，它不是播放音源，所以不能塞进 LX.OnlineSource
export const searchSource = ref<LX.OnlineSource | 'all'>('kw')

export const historyList = shallowReactive<string[]>([])
