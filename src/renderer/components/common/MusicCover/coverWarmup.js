// Modified by Sonar Hub contributors, 2026-12-13. See NOTICE.
// Voluntary, single-slot, short-lived warming. It owns no player state, history or persistent cache.
function createCoverWarmup({ load, allowed, createAudio, now = () => performance.now() }) {
  let slot
  let resolving = false
  const release = () => { resolving = false }
  let nextTime = 0
  function clear(item = slot) {
    if (!item || item !== slot) return
    slot = null
    clearTimeout(item.timer)
    if (item.audio) {
      item.audio.onerror = null
      item.audio.oncanplay = null
      item.audio.removeAttribute('src')
      item.audio.load()
    }
  }
  function arm(item, delay) {
    clearTimeout(item.timer)
    item.timer = setTimeout(() => clear(item), delay)
  }
  async function begin(item) {
    if (slot !== item || !allowed(item.track) || resolving || now() < nextTime) return clear(item)
    resolving = true
    nextTime = now() + 1800
    arm(item, 8000)
    try {
      const src = await load(item.track)
      if (item !== slot || !allowed(item.track) || item.claimed) return clear(item)
      const u = new URL(src)
      // No local files, embedded credentials, non-default ports, IP literals or single-label hosts.
      if (u.protocol !== 'https:' || u.username || u.password || u.port ||
          !/^(?:[a-z\d-]+\.)+[a-z]{2,}$/i.test(u.hostname) ||
          /\.(?:local|localdomain|lan|home|internal|localhost|arpa|onion)$/i.test(u.hostname)) return clear(item)
      const preview = item.audio = createAudio()
      preview.autoplay = false
      preview.muted = true
      preview.crossOrigin = 'anonymous'
      preview.preload = 'auto'
      preview.onerror = () => clear(item)
      preview.oncanplay = () => { preview.preload = 'none' }
      preview.src = src
    } catch {
      clear(item)
    } finally {
      release()
    }
  }
  function enter(track) {
    if (!allowed(track) || resolving || now() < nextTime) return
    clear()
    const item = slot = { track, audio: null, claimed: false }
    item.timer = setTimeout(() => { begin(item) }, 380)
  }
  function leave(track) {
    if (slot?.track === track && !slot.claimed) clear()
  }
  function claim(track) {
    if (!slot || slot.track !== track || !slot.audio) return clear()
    slot.claimed = true
    arm(slot, 2500)
  }
  return { enter, leave, claim, cancel: () => clear() }
}
module.exports = { createCoverWarmup }
