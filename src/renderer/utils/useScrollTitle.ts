import { onBeforeUnmount, onMounted, watch, type Ref } from '@common/utils/vueTools'
import { clearScrollTitle, hideScrollTitle, showScrollTitle, updateScrollTitle } from '@renderer/store/scrollTitle'

/**
 * 长列表滚下去后，在顶栏常驻显示当前页面标题。
 *
 * 为什么不照抄 Alger 的 IntersectionObserver 版本：
 * 它的实现是「监听页面 h1 是否滚出视口」，而本方列表页的标题在**左侧固定栏**里，
 * 右侧歌曲列表才是滚动的那一个 —— h1 永远不会滚出去，observer 也就永远不会触发。
 *
 * 所以改成监听根容器内的 scroll（捕获阶段），scrollTop 超过阈值即显示。
 * 捕获阶段是为了不受「滚动到底是哪一层」影响：虚拟列表把 .scroll 藏在内部，
 * 直接给 ref 指向的外层挂监听是抓不到事件的。
 *
 * @param title 响应式标题（列表改名后顶栏要跟着变）
 * @param rootEl 页面根元素的 ref
 * @param threshold 超过多少像素算「滚下去了」
 */
export default (title: Ref<string>, rootEl: Ref<HTMLElement | null>, threshold = 56) => {
  const token = Symbol('scroll-title')

  const onScroll = (event: Event) => {
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target.scrollTop > threshold) showScrollTitle(title.value, token)
    else hideScrollTitle(token)
  }

  onMounted(() => {
    const root = rootEl.value
    if (root == null) return
    root.addEventListener('scroll', onScroll, true)
    // 切页回来时列表会恢复上次的滚动位置，mount 时补一次判定
    const scroller = root.querySelector('.scroll')
    if (scroller && scroller.scrollTop > threshold) showScrollTitle(title.value, token)
  })

  watch(title, value => {
    updateScrollTitle(value, token)
  })

  onBeforeUnmount(() => {
    rootEl.value?.removeEventListener('scroll', onScroll, true)
    clearScrollTitle(token)
  })
}
