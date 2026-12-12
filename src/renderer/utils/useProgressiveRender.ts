import { computed, onBeforeUnmount, ref, watch, type Ref } from '@common/utils/vueTools'

interface Options {
  /** 每批挂载的行数。60 行 × ~15 节点 ≈ 千级节点，首帧不构成长任务 */
  batch?: number
  /** 数据集身份（如列表 id）。变化时收回已挂载批次，避免继承上一个长队列的进度 */
  key?: Ref<unknown>
}

/**
 * 长列表渐进渲染：先挂一小批，滚到尾部附近再自动补下一批。
 *
 * 为什么不直接上虚拟滚动（VirtualizedList）：
 * 虚拟滚动要「行高等于常量」才能算偏移，而 History 的 recent 列表行内
 * 副标题可能折行、封面加载后高度会抖，硬虚拟化会出现滚动跳变。
 * 渐进渲染不做位置计算，只控制「挂多少」—— 1000 行上限的场景下，
 * 挂满后与裸 v-for 等价，但首屏只花 1/16 的挂载成本。
 *
 * 数据集变化的重置规则：只在「变短」（清空、过滤）时收回已挂批次；
 * 追加或重排（播放一首历史里的歌，行会上移）保持当前进度，
 * 否则每放一首歌列表就闪回第一批。
 *
 * @param source 响应式源数组（去重、过滤之后的最终视图，不要再在模板里切片）
 * @param options.batch 每批行数，默认 60
 */
export default <T>(source: Ref<readonly T[]>, options: Options = {}) => {
  const batch = options.batch ?? 60
  const shown = ref(batch)

  const visible = computed(() => source.value.slice(0, shown.value))
  const done = computed(() => shown.value >= source.value.length)

  watch(() => source.value.length, (len) => {
    if (len < shown.value) shown.value = Math.min(batch, len)
  })

  // 数据源身份变化（例如从队列 A 切到等长的 B）不能继承 A 已挂载的批次。
  // 调用方传入 sourceKey 时才启用，避免「播放历史里新增一条」被误判成切数据集。
  if (options.key) {
    watch(options.key, () => {
      shown.value = batch
      scheduled = false
    })
  }

  const sentinel = ref<HTMLElement | null>(null)
  let io: IntersectionObserver | null = null
  let scheduled = false
  let disposed = false
  let frameA = 0
  let frameB = 0

  const loadMore = () => {
    shown.value = Math.min(shown.value + batch, source.value.length)
  }

  const attach = (el: HTMLElement | null) => {
    io?.disconnect()
    io = null
    if (el == null) return
    io = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      if (scheduled || shown.value >= source.value.length) return
      scheduled = true
      // 双 rAF：等本批渲染落帧再补下一批 —— 连续同步挂载会把多批挤进同一帧
      frameA = requestAnimationFrame(() => {
        if (disposed) return
        frameB = requestAnimationFrame(() => {
          scheduled = false
          if (!disposed) loadMore()
        })
      })
    }, { rootMargin: '400px 0px' })
    io.observe(el)
  }

  watch(sentinel, attach, { immediate: true })
  onBeforeUnmount(() => {
    disposed = true
    cancelAnimationFrame(frameA)
    cancelAnimationFrame(frameB)
    io?.disconnect()
    io = null
  })

  return { visible, shown, done, sentinel, loadMore }
}
