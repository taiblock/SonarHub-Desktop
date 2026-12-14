import assert from 'node:assert/strict'
import test from 'node:test'
import { createCollectionQueue } from '../../src/renderer/core/player/collectionQueue.ts'

const song = (id, source = 'fixture') => ({ id, source })
const deferred = () => {
  let resolve
  const promise = new Promise(r => { resolve = r })
  return { resolve, promise }
}
const rig = (overrides = {}) => {
  const events = []
  const q = createCollectionQueue({
    async save(key, songs) { events.push(['save', key, songs.map(s => s.id)]) },
    play(s, ordered) { events.push(['play', s.id, ordered]); return true },
    active: () => true,
    playable: s => s.source !== 'unavailable',
    ...overrides,
  })
  return { q, events }
}
test('explicit order starts at the first playable track and extends the queue', async () => {
  const { q, events } = rig()
  const first = [song('0', 'unavailable'), song('1'), song('2')]
  assert.equal(await q.play('board', async () => first, async () => [...first, song('3')], { ordered: true }), 'started')
  assert.deepEqual(events, [['save','board',['0','1','2']], ['play','1',true], ['save','board',['0','1','2','3']]])
})
test('selected row on page two remains the same song after adding page one', async () => {
  const { q, events } = rig()
  const page = [song('page2-0'), song('page2-1')]
  assert.equal(await q.play('list', async () => page, async () => [song('page1'), ...page], { index: 1 }), 'started')
  assert.deepEqual(events[1], ['play','page2-1',false])
})
test('superseded collection cannot overwrite a new list', async () => {
  const { q, events } = rig()
  const slow = deferred()
  const a = q.play('old', async () => [song('old')], () => slow.promise)
  await new Promise(setImmediate)
  const b = q.play('new', async () => [song('new')], async () => [song('new')])
  await b
  slow.resolve([song('old'), song('unexpected')])
  assert.equal(await a, 'superseded')
  assert.deepEqual(events.at(-1), ['save','new',['new']])
})
test('no usable source does not clear or start a different queue', async () => {
  const { q, events } = rig()
  const first = [song('missing','unavailable')]
  assert.equal(await q.play('empty', async () => first, async () => [], { ordered: true }), 'unsupported')
  assert.deepEqual(events, [])
})
test('a subsequent page failure retains the playable first page', async () => {
  const { q, events } = rig()
  assert.equal(await q.play('board', async () => [song('1')], async () => { throw Error('offline') }), 'partial')
  assert.deepEqual(events, [['save','board',['1']], ['play','1',false]])
})
test('a reused track id from another source cannot replace the original queue', async () => {
  const { q, events } = rig()
  assert.equal(await q.play('board', async () => [song('1','a')], async () => [song('1','b')]), 'partial')
  assert.deepEqual(events, [['save','board',['1']], ['play','1',false]])
})
test('manual playback while a collection is still loading prevents a surprise jump', async () => {
  const { q, events } = rig()
  const first = deferred()
  const attempt = q.play('board', () => first.promise, async () => [])
  q.cancel()
  first.resolve([song('1')])
  assert.equal(await attempt, 'superseded')
  assert.deepEqual(events, [])
})
