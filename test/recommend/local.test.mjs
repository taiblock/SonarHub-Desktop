import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const page = 'src/renderer/views/Recommend/index.vue'
const file = 'src/common/recommend.ts'
const load = async() => {
  assert.ok(existsSync(file), 'local recommendation is not implemented')
  return import('../../' + file)
}
const now = 1_800_000_000_000
const day = 86400000
const song = (id,singer='A',source='local',name=id) => ({ id, name, singer, source, interval:'03:10', meta: {} })
const heard = (track, age=0) => ({ ...track, playedAt: now - age * day, track })
test('the real songlist offer opens a separate route and recommendation page', () => {
  assert.match(readFileSync('src/renderer/views/songList/List/index.vue','utf8'), /data-sonar-recommend-entry/)
  assert.match(readFileSync('src/renderer/router.ts','utf8'), /path: '\/recommend'/)
  assert.ok(existsSync(page))
})
test('no history or usable tracks never pretends favorites are recommendations', async() => {
  const { recommendLocal } = await load()
  assert.deepEqual(recommendLocal([], [song('fav')], now), [])
  assert.deepEqual(recommendLocal([{...heard(song('old')),track:undefined}], [song('fav')], now), [])
  assert.deepEqual(recommendLocal([heard(song('bad','A','unsupported')), heard(song('future'),-1)], [song('fav')], now), [])
})
test('favorite songs by familiar artists and existing listens are separate reasons', async() => {
  const { recommendLocal } = await load()
  const listen = song('heard','  Ａ  ')
  const list = recommendLocal([heard(listen,4),heard(listen,3),heard(song('recent','Other'),1)],
    [song('related','a'),song('not related','Za'),song('heard','a')],now)
  assert.equal(list.length,3)
  const byId = new Map(list.map(x => [x.track.id,x.reason]))
  assert.equal(byId.get('heard'),'favorite_replay')
  assert.equal(byId.get('recent'),'replay')
  assert.equal(byId.get('related'),'artist')
})
test('stable order and unique identities, separate versions not falsely merged', async() => {
  const { recommendLocal } = await load()
  const rows = Array.from({length:19},(_,i)=>heard(song(String(i),'Singer'+i),Math.floor(i/2)))
  const dup = heard(song('0','Singer0','wy'))
  const differentVersion = heard(song('different','Singer0','wy','0 (Live)'))
  const a = recommendLocal([...rows,dup,differentVersion],[],now)
  const b = recommendLocal([...rows,dup,differentVersion],[],now)
  assert.deepEqual(a,b)
  assert.equal(a.filter(x=>x.track.name==='0').length,1)
  assert.ok(a.some(x=>x.track.id==='different'))
})
test('limit work and visible batch size; diversify top picks before repeats', async() => {
  const { recommendLocal, BATCH_SIZE } = await load()
  const dense = Array.from({length:10},(_,i)=>heard(song('A'+i,'A')))
  const sparse = 'BCDEF'.split('').map(x=>heard(song(x,x),2))
  const old = Array.from({length:3200},(_,i)=>song('fav'+i,'A'))
  const res = recommendLocal([...dense,...sparse],old,now)
  assert.ok(res.length <= 24)
  assert.equal(BATCH_SIZE,6)
  assert.ok(new Set(res.slice(0,BATCH_SIZE).map(x=>x.track.singer)).size >=5)
})
