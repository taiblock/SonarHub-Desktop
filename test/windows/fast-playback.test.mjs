// Modified by Sonar Hub contributors, 2026-12-13. See NOTICE.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
const require = createRequire(import.meta.url)
const { createSourceCache } = require('../../src/renderer/utils/activeSourceCache.js')
const { makeCoverQueue } = require('../../src/renderer/components/common/MusicCover/coverQueue.js')
const { createCoverWarmup } = require('../../src/renderer/components/common/MusicCover/coverWarmup.js')
const flush = () => new Promise(resolve => setImmediate(resolve))
const controlled = () => {
  let ok
  let fail
  const wait = new Promise((resolve, reject) => { ok = resolve; fail = reject })
  return { wait, ok, fail }
}
test('same track and quality while pending only request once; fail can be retried', async() => {
  const cache = createSourceCache()
  cache.select('user_api_unit')
  let calls = 0
  const result = controlled()
  const call = () => { calls++; return result.wait }
  const pending = cache.resolveUrl('xy:1:mp3', false, call)
  assert.equal(cache.resolveUrl('xy:1:mp3', false, call), pending)
  const other = cache.resolveUrl('xy:1:flac', false, call)
  assert.notEqual(other, pending)
  await flush()
  assert.equal(calls, 2)
  result.fail(Error('offline'))
  await Promise.all([assert.rejects(pending, /offline/), assert.rejects(other, /offline/)])
  assert.equal(await cache.resolveUrl('xy:1:mp3', false, async() => 'after retry'), 'after retry')
})
test('refresh invalidates pending writer even if a delayed error comes back', async() => {
  const cache = createSourceCache()
  cache.select('user_api_unit')
  const result = controlled()
  cache.save('track', 'old', cache.current())
  const old = cache.resolveUrl('track', false, () => result.wait)
  await flush()
  const next = cache.resolveUrl('track', true, async() => 'refreshed')
  assert.equal(cache.get('track'), '')
  assert.equal(await next, 'refreshed')
  result.fail(Error('old failure'))
  await assert.rejects(old, /source changed/)
})
test('different source never observes a stale URL', async() => {
  const cache = createSourceCache()
  cache.select('user_api_previous')
  const result = controlled()
  const previous = cache.resolveUrl('track', false, () => result.wait)
  await flush()
  cache.select('user_api_replacement')
  const active = cache.resolveUrl('track', false, async() => 'current')
  result.ok('obsolete')
  await assert.rejects(previous, /source changed/)
  assert.equal(await active, 'current')
})
test('cover queue caps active work at three across rows, shares requests, cancels recycled rows', async() => {
  const q = makeCoverQueue()
  const result = controlled()
  let calls = 0
  const start = () => { calls++; return result.wait }
  const controllers = Array.from({ length: 12 }, () => new AbortController())
  const all = controllers.map((d, i) => q.request('row' + i, start, d.signal))
  const duplicate = q.request('row0', start, new AbortController().signal)
  await flush()
  assert.equal(calls, 3)
  controllers[0].abort()
  controllers[8].abort()
  assert.equal(await all[0], '')
  assert.equal(await all[8], '')
  result.ok('image')
  await Promise.all(all)
  assert.equal(await duplicate, 'image')
  assert.equal(calls, 11)
  assert.equal(q.read('row0'), 'image')
  assert.equal(q.read('row8'), undefined)
})
test('image failures back off temporarily rather than forever', async() => {
  let now = 7
  const q = makeCoverQueue(() => now)
  const { signal } = new AbortController()
  assert.equal(await q.request('a', async() => { throw Error('fail') }, signal), '')
  assert.equal(await q.request('a', async() => 'success', signal), '')
  now += 15001
  assert.equal(await q.request('a', async() => 'success', signal), 'success')
})
test('warming is gated, debounced, single-slot and cancels on leaving', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let optIn = false
  let calls = 0
  let resets = 0
  let made = 0
  const audio = { removeAttribute() {}, load() { resets++ } }
  const warm = createCoverWarmup({ load: async() => { calls++; return 'https://audio.example.org/a' }, allowed: () => optIn, createAudio: () => { made++; return audio } })
  warm.enter('a')
  t.mock.timers.tick(1000)
  assert.equal(calls, 0)
  optIn = true
  warm.enter('a')
  t.mock.timers.tick(320)
  warm.leave('a')
  t.mock.timers.tick(600)
  assert.equal(calls, 0)
  warm.enter('b')
  t.mock.timers.tick(380)
  await flush()
  assert.equal(audio.autoplay, false)
  assert.equal(audio.muted, true)
  assert.equal(audio.crossOrigin, 'anonymous')
  warm.enter('c')
  t.mock.timers.tick(400)
  await flush()
  assert.equal(made, 1)
  warm.leave('b')
  assert.equal(resets, 1)
})
test('warmup rejects unsupported protocols, local addresses, credentials and custom ports', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let created = 0
  for (const src of ['file:///test.ogg', 'http://music.example.net', 'https://127.0.0.1', 'https://[::1]/song', 'https://localhost', 'https://host.local', 'https://user:pwd@audio.example.org', 'https://audio.example.org:3000']) {
    const warm = createCoverWarmup({ load: async() => src, allowed: () => true, createAudio: () => { created++ } })
    warm.enter('t')
    t.mock.timers.tick(390)
    await flush()
  }
  assert.equal(created, 0)
})
test('disabling or changing source during resolution cancels early and expires claimed previews', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let clock = 0
  let allowed = true
  let made = 0
  let cleared = 0
  const gate = controlled()
  const warm = createCoverWarmup({ now: () => clock, load: () => gate.wait, allowed: () => allowed, createAudio: () => { made++; return { removeAttribute() {}, load() { cleared++ } } } })
  warm.enter('1')
  t.mock.timers.tick(400)
  allowed = false
  gate.ok('https://audio.example.org/track.mp3')
  await flush()
  assert.equal(made, 0)
  allowed = true
  clock += 2000
  warm.enter('2')
  t.mock.timers.tick(400)
  await flush()
  warm.claim('2')
  warm.leave('2')
  assert.equal(cleared, 0)
  t.mock.timers.tick(2501)
  assert.equal(cleared, 1)
})
