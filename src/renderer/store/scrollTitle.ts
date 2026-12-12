import { reactive } from '@common/utils/vueTools'

/**
 * 顶栏的「当前位置」提示。
 *
 * 只在页面滚下去之后出现 —— 顶部时页面自己的大标题已经说明在哪了，
 * 再在顶栏重复一遍是噪声。
 *
 * 用 owner token 而不是单一布尔：路由切换时旧页面还没卸载、新页面已经 mount，
 * 两边的 scroll 事件会交叉触发。没有 token 时旧页面的一次滚动会把新标题覆盖掉。
 */

export interface ScrollTitleState {
  title: string
  visible: boolean
}

export const scrollTitleState = window.lxData.scrollTitle = reactive<ScrollTitleState>({
  title: '',
  visible: false,
})

let owner: symbol | null = null

export const showScrollTitle = (title: string, token: symbol) => {
  if (owner != null && owner !== token) return
  owner = token
  scrollTitleState.title = title
  scrollTitleState.visible = true
}

/** 列表改名时同步顶栏文案，但不改变可见性 —— 没滚动就不该冒出来 */
export const updateScrollTitle = (title: string, token: symbol) => {
  if (owner != null && owner !== token) return
  if (!scrollTitleState.visible) return
  scrollTitleState.title = title
}

export const hideScrollTitle = (token: symbol) => {
  if (owner != null && owner !== token) return
  scrollTitleState.visible = false
}

export const clearScrollTitle = (token: symbol) => {
  if (owner != null && owner !== token) return
  owner = null
  scrollTitleState.title = ''
  scrollTitleState.visible = false
}
