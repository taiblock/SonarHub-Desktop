// Sonar Hub contributors, 2026-12-12. See NOTICE.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const path = new URL('../../src/renderer/components/layout/PlayDetail/components/MusicComment/commentSession.js', import.meta.url)
const { createReader, createPage, unwrapTrack } = await import('data:text/javascript;base64,' + (await readFile(path)).toString('base64'))
const result = id => ({ total: 50, comments: [{ id }] })

test('comments: stale responses never replace a newer song, including the same song reopened', async() => {
  const reader = createReader()
  const old = createPage()
  const next = createPage()
  const reopened = createPage()
  const waiting = Promise.withResolvers()
  const originalRequest = reader.load(old, 2, () => waiting.promise)
  assert.equal(old.loading, true)
  reader.invalidate()
  await reader.load(next, 1, async() => result('second'))
  reader.invalidate()
  await reader.load(reopened, 1, async() => result('first-current'))
  waiting.resolve(result('first-obsolete'))
  assert.equal(await originalRequest, false)
  assert.deepEqual(old.list, [])
  assert.deepEqual(next.list, result('second').comments)
  assert.deepEqual(reopened.list, result('first-current').comments)
})

test('comments: disabled repeated actions, independent tabs and page requests', async() => {
  const reader = createReader()
  const hot = createPage()
  const recent = createPage()
  const waiting = Promise.withResolvers()
  const first = reader.load(hot, 1, () => waiting.promise)
  let calls = 0
  const duplicate = await reader.load(hot, 1, async() => { calls++; return result('duplicate') })
  assert.equal(duplicate, false)
  assert.equal(calls, 0)
  const args = []
  await reader.load(recent, 2, async(...values) => { args.push(...values); return result('recent') })
  assert.deepEqual(args, [2, 20])
  assert.equal(recent.page, 2)
  assert.equal(recent.loading, false)
  waiting.resolve(result('popular'))
  assert.equal(await first, true)
  assert.deepEqual(hot.list, result('popular').comments)
  assert.deepEqual(recent.list, result('recent').comments)
})

test('comments: failed pagination retains last valid page, and retries the page requested', async() => {
  const reader = createReader()
  const page = createPage()
  await reader.load(page, 1, async() => result(1))
  for (const request of [async() => { throw new Error('offline') }, async() => ({}), async() => null]) {
    assert.equal(await reader.load(page, 2, request), false)
    assert.equal(page.loading, false)
    assert.equal(page.loaded, true)
    assert.equal(page.failed, true)
    assert.equal(page.requested, 2)
    assert.equal(page.page, 1)
    assert.deepEqual(page.list, result(1).comments)
  }
  assert.equal(await reader.load(page, page.requested, async() => result(2)), true)
  assert.equal(page.page, 2)
  assert.equal(page.failed, false)
  assert.deepEqual(page.list, result(2).comments)
})

test('comments: null or partial downloads do not throw, invalid page is not sent', async() => {
  const reader = createReader()
  const page = createPage()
  const track = { id: 'track-1', source: 'local' }
  assert.equal(unwrapTrack(null), null)
  assert.equal(unwrapTrack({ progress: 1 }), undefined)
  assert.equal(unwrapTrack(track), track)
  assert.equal(unwrapTrack({ progress: 1, metadata: { musicInfo: track } }), track)
  for (const n of [-1, NaN, '1', 0, 1.5]) assert.equal(await reader.load(page, n, () => assert.fail()), false)
  assert.equal(page.failed, false)
  assert.equal(await reader.load(page, 1, async() => ({ comments: [], total: NaN })), true)
  assert.equal(page.total, 0)
  assert.equal(page.loaded, true)
  assert.deepEqual(page.list, [])
})

