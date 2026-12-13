// Sonar Hub contributors, 2026-12-13. See NOTICE.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { currentSetting } from '../../src/renderer/views/Setting/settingNavigation.ts'
import { createSuggestions } from '../../src/renderer/components/layout/Toolbar/searchSuggestions.ts'

// DOM order is column-major on desktop. The card on the right starts at the same y as the first card.
const wide = [
  { id: 'source', top: 0 },
  { id: 'play', top: 298 },
  { id: 'lyrics', top: 0.4 },
  { id: 'effects', top: 1034 },
]

test('settings: a fresh two-column group selects the leftmost header, not the last DOM match', () => {
  assert.equal(currentSetting(wide, 0, 1300), 'source')
  assert.equal(currentSetting(wide, 298, 1300), 'play')
  assert.equal(currentSetting(wide, 1034, 1300), 'effects')
  assert.equal(currentSetting(wide, 0, 0), 'source')
  assert.equal(currentSetting([], 0, 0), '')
})

test('settings: preserve the requested column, then follow real scrolling and fractional scaling', () => {
  assert.equal(currentSetting(wide, 0, 1300, 'lyrics'), 'lyrics')
  assert.equal(currentSetting(wide, 296.5, 1300, 'lyrics'), 'play')
  assert.equal(currentSetting(wide, 0, 1300, 'source'), 'source')
  assert.equal(currentSetting(wide, 0, 0, 'effects'), 'effects')
  assert.equal(currentSetting(wide, 599.3, 600, 'effects'), 'effects')
  assert.equal(currentSetting(wide, 0, 600, 'absent'), 'source')
})

test('settings: a clicked row two pixels before the scroll limit is not replaced by the final card', () => {
  const nearEnd = [{ id: 'play', top: 914 }, { id: 'effects', top: 1253.8 }]
  assert.equal(currentSetting(nearEnd, 914, 916, 'play'), 'play')
  assert.equal(currentSetting(nearEnd, 916, 916, 'effects'), 'effects')
  assert.equal(currentSetting(nearEnd, 916, 916), 'effects')
})

test('settings: after resizing to one column, a hidden or off-screen header cannot win', () => {
  const narrow = wide.map((entry, i) => ({ ...entry, top: i * 300 }))
  assert.equal(currentSetting(narrow, 0, 700, 'lyrics'), 'source')
  assert.equal(currentSetting(narrow, 600, 700, 'play'), 'lyrics')
  assert.equal(currentSetting(narrow, 700, 700), 'effects')
})

const step = () => wait(0)
const fixture = load => {
  const updates = []
  const controller = createSuggestions(load, result => updates.push(result), 0)
  return { updates, ...controller }
}

test('search: an empty field or rapid input does not issue redundant requests', async() => {
  const requests = []
  const q = fixture(async() => ({ search: async text => { requests.push(text); return [text, text, '', null, ' '] } }))
  q.request('   ')
  await step()
  assert.deepEqual(requests, [])
  q.request('音')
  q.request(' 音枢 ')
  await step()
  assert.deepEqual(requests, ['音枢'])
  assert.deepEqual(q.updates.at(-1), ['音枢'])
})

test('search: a stale response cannot overwrite a newer suggestion, even if cancellation is ignored', async() => {
  const first = Promise.withResolvers()
  let cancelled = 0
  const q = fixture(async() => ({
    search: async term => term === 'first' ? first.promise : ['second'],
    cancelTipSearch: () => { cancelled++ },
  }))
  q.request('first')
  await step()
  q.request('second')
  await step()
  first.resolve(['first'])
  await step()
  assert.equal(cancelled, 1)
  assert.deepEqual(q.updates.filter(items => items.length > 0), [['second']])
})

test('search: closing during provider lookup prevents an outgoing suggestion query', async() => {
  const provider = Promise.withResolvers()
  let calls = 0
  const q = fixture(() => provider.promise)
  q.request('pending')
  await step()
  q.cancel()
  provider.resolve({ search: async() => { calls++; return ['stale'] } })
  await step()
  assert.equal(calls, 0)
  assert.deepEqual(q.updates.at(-1), [])
})

test('search: clearing, losing focus or pressing Escape closes the list even after a late reply', async() => {
  const response = Promise.withResolvers()
  const q = fixture(async() => ({ search: () => response.promise }))
  q.request('pending')
  await step()
  q.cancel()
  response.resolve(['stale'])
  await step()
  assert.deepEqual(q.updates.filter(items => items.length > 0), [])
})

test('search: missing source, errors and malformed results never leave stale options', async() => {
  const q = fixture(async() => ({
    search: async term => {
      if (term === 'failed') throw new Error('offline')
      return term === 'invalid' ? undefined : ['ok']
    },
  }))
  for (const term of ['ok', 'failed', 'invalid', 'ok']) {
    q.request(term)
    await step()
    assert.deepEqual(q.updates.at(-1), term === 'ok' ? ['ok'] : [])
  }
  const missing = fixture(async() => undefined)
  missing.request('missing')
  await step()
  assert.deepEqual(missing.updates.at(-1), [])
})
