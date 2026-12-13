// Personal source responses are ephemeral (often signed). Never reuse a URL across activation boundaries.
function createSourceCache(now = () => performance.now()) {
  let generation = 0
  let enabled = false
  const entries = new Map()
  const pending = new Map()
  const current = () => generation
  const clear = () => { generation++; entries.clear(); pending.clear() }
  const select = (id) => { clear(); enabled = /^user_api_/.test(id) }
  function get(key) {
    const entry = entries.get(key)
    if (!entry || !enabled) return ''
    if (now() >= entry.until) { entries.delete(key); return '' }
    return entry.url
  }
  function save(key, url, epoch) {
    if (!enabled || generation !== epoch || !url || url.length > 8192) return
    entries.delete(key)
    if (entries.size >= 64) entries.delete(entries.keys().next().value)
    entries.set(key, { url, until: now() + 5 * 60 * 1000 })
  }
  // Reuse a still resolving URL (manual click, queue prefetch, A/B/A). Never retain failures.
  // Activation or a forced refresh invalidates the old writer, including its eventual error.
  function resolveUrl(key, force, operation) {
    if (!enabled) return operation()
    const old = pending.get(key)
    if (!force && old) return old
    if (force) entries.delete(key)
    const epoch = generation
    if (!old && pending.size >= 64) return operation()
    const ensureCurrent = () => {
      if (generation !== epoch || pending.get(key) !== result) throw Error('source changed')
    }
    const result = Promise.resolve().then(() => {
      ensureCurrent()
      return operation()
    }).then(value => {
      ensureCurrent()
      return value
    }, error => {
      ensureCurrent()
      throw error
    }).finally(() => { if (pending.get(key) === result) pending.delete(key) })
    pending.set(key, result)
    return result
  }
  return { current, clear, select, get, save, resolveUrl }
}
module.exports = { createSourceCache, activeSourceCache: createSourceCache() }
