// Independent state per track and tab. The SDK may resolve even after a
// source change, so never write a result back into the active page by name.
export const unwrapTrack = info => info && 'progress' in info ? info.metadata?.musicInfo : info

export const createPage = () => ({
  page: 1,
  requested: 1,
  total: 0,
  limit: 20,
  loaded: false,
  loading: false,
  failed: false,
  list: [],
})

export const createReader = () => {
  let generation = 0
  const invalidate = () => { generation++ }

  const load = async(state, page, request) => {
    if (state.loading || !Number.isInteger(page) || page < 1) return false
    const token = generation
    state.loading = true
    state.failed = false
    state.requested = page
    try {
      const result = await request(page, state.limit)
      if (token !== generation) return false
      if (!Array.isArray(result?.comments)) throw new TypeError('Missing comments')
      const total = Number(result.total)
      state.total = Number.isFinite(total) && total >= 0 ? total : result.comments.length
      state.page = page
      state.list = result.comments
      state.loaded = true
      return true
    } catch {
      if (token === generation) state.failed = true
      return false
    } finally {
      if (token === generation) state.loading = false
    }
  }
  return { load, invalidate }
}
