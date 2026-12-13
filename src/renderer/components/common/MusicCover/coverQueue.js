// Modified by Sonar Hub contributors, 2026-12-13. See NOTICE.
// One queue per renderer, not per <script setup> instance. Never keep local paths or URLs on disk.
function makeCoverQueue(now = () => performance.now()) {
  const hits = new Map()
  const tasks = new Map()
  const queue = []
  let running = 0
  function read(key) {
    const hit = hits.get(key)
    if (!hit) return
    hits.delete(key)
    if (hit.until <= now()) return
    hits.set(key, hit)
    return hit.value
  }
  function remember(key, value) {
    hits.delete(key)
    if (hits.size >= 500) hits.delete(hits.keys().next().value)
    hits.set(key, { value, until: now() + (value ? 300000 : 15000) })
  }
  function pump() {
    while (running < 3 && queue.length) {
      const task = queue.shift()
      if (!task.readers.size) {
        tasks.delete(task.key)
        continue
      }
      running++
      Promise.resolve().then(() => task.readers.size ? task.load() : '').catch(() => '').then(result => {
        const value = typeof result === 'string' ? result : ''
        if (task.readers.size) remember(task.key, value)
        tasks.delete(task.key)
        running--
        for (const done of task.readers) done(value)
        pump()
      })
    }
  }
  function request(key, load, signal) {
    if (signal.aborted) return Promise.resolve('')
    const cached = read(key)
    if (cached !== undefined) return Promise.resolve(cached)
    let task = tasks.get(key)
    if (!task) {
      if (queue.length >= 96) return Promise.resolve('')
      task = { key, load, readers: new Set() }
      tasks.set(key, task)
      queue.push(task)
    }
    return new Promise(resolve => {
      const finished = (value) => {
        signal.removeEventListener('abort', stop)
        task.readers.delete(finished)
        resolve(value)
      }
      const stop = () => {
        finished('')
        if (task.readers.size) return
        const pos = queue.indexOf(task)
        if (pos < 0) return
        queue.splice(pos, 1)
        tasks.delete(key)
      }
      task.readers.add(finished)
      signal.addEventListener('abort', stop, { once: true })
      pump()
    })
  }
  return { request, read, fail: key => remember(key, '') }
}
module.exports = { makeCoverQueue, coverQueue: makeCoverQueue() }
