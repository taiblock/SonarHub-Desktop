import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { sample } = require('./audition-fixture.cjs')
const { createBatchGate, batchCode, blobId } = require('../../src/main/modules/userApi/audition/batch.js')
const { auditionBatch } = require('../../src/renderer/views/Setting/components/auditionBatch.js')
const audio = { duration: .63, frames: 4096, windows: 4, bytes: 7777 }
const pick = () => ({ approved: true, provider: 'wy', quality: '128k', track: { source: 'wy', songmid: '1234' }, ticket: 'qt-synthetic-session-012345' })
function file(name, key = name) {
  const script = sample('valid').script.replace('SonarQA-valid', name)
  return { script, revision: blobId(script), origin: 'fixture-only/demo/' + key + '.js' }
}
function world(opts = {}) {
  const me = {}
  let ms = 0
  const calls = []
  const writes = []
  const now = () => ms
  const advance = delta => { ms += delta }
  const ask = pick()
  const rows = []
  const gate = createBatchGate(async (input, signal) => {
    calls.push(input)
    if (opts.execute) return opts.execute(input, signal, advance)
    return audio
  }, { now, save: async (items, fresh) => { fresh(); writes.push(items); return { added: items.map(x => x.origin) } }, ...opts })
  const send = async (op, input) => {
    try { return { ok: true, ...await gate[op === 'import' ? 'commit' : op](me, input) } }
    catch (e) { return { ok: false, code: batchCode(e) } }
  }
  const run = async (items, overrides = {}) => {
    const files = items.map(it => ({ size: Buffer.byteLength(it.script), key: it.origin, sha: it.revision, path: it.origin.split('/').at(-1), repo: 'fixture-only/demo' }))
    const inspect = async (f, options) => { assert.equal(options.exact, true); return items.find(it => it.origin === f.key) }
    return auditionBatch({ sample: ask, files, signal: new AbortController().signal, inspect, send, onRow: r => rows.push(r), now, ...overrides })
  }
  const open = items => gate.open(me, { ...ask, files: items.map(({ origin, revision }) => ({ origin, revision })) })
  const verify = item => gate.test(me, { ticket: ask.ticket, ...item })
  const finish = () => gate.finish(me, { ticket: ask.ticket })
  const commit = (entries, extra) => gate.commit(me, { ...ask, entries, accepted: true, ...extra })
  return { gate, ask, me, advance, open, verify, finish, commit, calls, writes, run, rows }
}
test('batch: no consent, no test; unknown origins, unapproved scope, stale hash and raw payload rejected', async () => {
  const w = world(), one=file('one')
  await assert.rejects(w.run([one], { sample: { ...w.ask, approved: false } }), /CONSENT/)
  assert.throws(() => w.gate.open(w.me,{...w.ask,approved:false,files:[one]}),/CONSENT/)
  assert.throws(() => w.open([one,one]), /SELECTION/)
  assert.throws(() => w.open([{...one,origin:'../bad.js'}]), /SELECTION/)
  w.open([one])
  await assert.rejects(w.verify(file('other')), /STALE/)
  await assert.rejects(w.verify({ ...one, provider:'mg' }), /STALE/)
  await assert.rejects(w.verify({ ...one, script:one.script+' ' }), /HASH/)
  assert.equal(w.calls.length,0);assert.equal(w.finish().entries.length,0)
  assert.equal(w.writes.length,0)
})
test('batch: all 19 playable items across a single sample, no overlap, one explicit commit and replay denied', async () => {
  let live=0, max=0
  const w=world({execute:async (input,signal,advance)=>{
    live++;max=Math.max(live,max)
    await Promise.resolve();advance(650);live--
    assert.deepEqual([input.request.action,input.request.source,input.request.info.type,input.request.info.musicInfo.songmid],['musicUrl','wy','128k','1234'])
    return audio
  }})
  const result=await w.run(Array.from({length:19},(_,i)=>file('demo-'+i)))
  assert.equal(max,1);assert.equal(result.entries.length,19)
  assert.equal(result.entries.some(x=>x.script),false)
  assert.equal(w.writes.length,0)
  await w.commit(result.entries)
  assert.equal(w.writes.length,1);assert.equal(w.writes[0].length,19)
  await assert.rejects(w.commit(result.entries),/STALE/)
})
test('batch: mixed success, 521, HTML, insufficient frames, blocked decoder and duplicate never gain credit', async () => {
  const w=world({execute:async item=>{
    const name=item.script.split('@name ')[1].split('\n')[0]
    if (name==='521') throw Error('HTTP_521')
    if (name==='html') throw Error('NOT_AUDIO')
    if (name==='broken') return {...audio,frames:0}
    if (name==='unsupported') throw Error('UNSUPPORTED')
    return audio
  }})
  const result=await w.run(['first','521','html','broken','unsupported','last'].map(x=>file(x)).concat(file('first','copy')))
  assert.deepEqual(result.entries.map(x=>x.name),['first','last'])
  assert.deepEqual(w.rows.filter(r=>r.code!=='RUNNING').map(x=>x.code),['PASS','HTTP_521','NOT_AUDIO','UNVERIFIED','UNSUPPORTED','PASS','DUPLICATE'])
  await w.commit(result.entries)
  assert.equal(w.writes[0].length,2)
})
test('batch: duplicate names or pre-installed rows are skipped, capacity limits reviewed set and cannot replace',async()=>{
  const w=world({list:()=>Array.from({length:19},(_,i)=>({id:'old-'+i,name:'old-'+i}))})
  const r=await w.run([file('old-0'),file('fresh'),file('FRESH'),file('also-new')])
  assert.deepEqual(r.entries.map(x=>x.name),['fresh'])
  assert.equal(w.rows.filter(x=>x.code==='DUPLICATE').length,2)
  assert.equal(w.rows.filter(x=>x.code==='LIMIT').length,1)
  await w.commit(r.entries)
  assert.deepEqual(w.writes[0].map(x=>x.name),['fresh'])
})
test('batch: commit is scope bound; no approval, missing/changed/forged rows, changed song/quality and replay rejected',async()=>{
  const cases = [
    (r)=>({accepted:false}), (r)=>({entries: []}), (r)=>({quality:'320k'}),
    (r)=>({track:{source:'wy',songmid:'9999'}}), (r)=>({entries:[{...r[0],name:'changed'}]}),
    (r)=>({entries:[{...r[0],proof:'bad'}]}),(r)=>({entries:[{...r[0],revision:'f'.repeat(40)}]}),
    (r)=>({entries:[{...r[0],script:'different'}]})]
  for(const patch of cases){
    const w=world(),r=await w.run([file('demo')])
    await assert.rejects(w.commit(r.entries,patch(r.entries)),/CONSENT|STALE/)
    await assert.rejects(w.commit(r.entries),/STALE/)
    assert.equal(w.writes.length,0)
  }
})
test('batch: each proof expires in 90s even in a long run; review never renews it',async()=>{
  const w=world(),a=file('a'),b=file('b')
  w.open([a,b]);await w.verify(a);w.advance(90001);await w.verify(b)
  const r=w.finish()
  assert.equal(r.skipped[0].code,'EXPIRED')
  assert.deepEqual(r.entries.map(x=>x.name),['b'])
  w.advance(90000)
  await assert.rejects(w.commit(r.entries),/STALE/)
  const v=world();v.open([a]);await v.verify(a);v.advance(78000);assert.equal(v.finish().expires,12000)
})
test('batch: stop before early proofs expire; deferred rows do not silently pass or disappear',async()=>{
  const w=world({execute:async(i,s,tick)=>{tick(13000);return audio}})
  const r=await w.run(Array.from({length:17},(_,i)=>file('row'+i)))
  assert.ok(r.deferred>0&&r.entries.length>0)
  assert.equal(r.deferred+r.entries.length,17)
  assert.equal(w.rows.filter(x=>x.code==='DEFERRED').length,r.deferred)
  assert.ok(r.deadline>0)
  await w.commit(r.entries);assert.equal(w.writes[0].length,r.entries.length)
})
test('batch: other sender cannot use token, inventory change invalidates pending import, cancel while writing prevents persistence',async()=>{
  let identity='a'
  const w=world({scope:()=>identity})
  const r=await w.run([file('one')])
  await assert.rejects(w.gate.commit({}, {...w.ask,entries:r.entries,accepted:true}),/STALE/)
  identity='b'
  await assert.rejects(w.commit(r.entries),/STALE/)
  let stored=false
  const v=world({save:async (items,fresh)=>{await Promise.resolve();fresh();stored=true}})
  const q=await v.run([file('one')])
  const pending=v.commit(q.entries);v.gate.cancel(v.me,v.ask.ticket)
  await assert.rejects(pending,/STALE/)
  assert.equal(stored,false)
})
test('batch: single active decoder, explicit cancellation, no proof from delayed result',async()=>{
  const w=world({execute:async()=>new Promise(()=>{})}),a=file('one'),b=file('two')
  w.open([a,b])
  const pending=w.verify(a)
  await assert.rejects(w.verify(b),/BUSY/)
  assert.throws(()=>w.finish(),/BUSY/)
  w.gate.cancel(w.me,w.ask.ticket)
  await assert.rejects(pending,/CANCELLED/)
  assert.throws(()=>w.finish(),/STALE/)
  assert.equal(w.writes.length,0)
})

test('batch: a new explicit scope puts still-current deferred revisions first even after zero playable results', async () => {
  const order=[]
  const w=world({ execute:async (input,signal,tick)=>{
    order.push(input.script.split('@name ')[1].split('\n')[0])
    tick(14999)
    throw Error('TIMEOUT')
  }})
  const files=Array.from({length:28},(_,i)=>file('song-'+i))
  const first=await w.run(files)
  assert.equal(first.entries.length,0)
  assert.equal(first.deferred,10)
  assert.equal(first.pending.length,10)
  const follow=await w.run(files,{priority:new Set(first.pending)})
  assert.deepEqual(order.slice(18,28),files.slice(18).map(f=>f.script.split('@name ')[1].split('\n')[0]))
  assert.equal(new Set(order).size,28)
  assert.equal(follow.entries.length,0)
  assert.equal(w.writes.length,0)
})
test('batch: FIFO rotation reaches even the final file when all 64 keep timing out',async()=>{
  const all=Array.from({length:64},(_,i)=>file('demo-long-'+i))
  const w=world({execute:async(a,b,tick)=>{tick(14999);throw Error('TIMEOUT')}})
  let priority=new Set()
  const seen=[]
  for(let i=0;i<4;i++){
    const result=await w.run(all,{priority})
    priority=new Set(result.pending)
    seen.push(new Set(w.calls.map(it=>it.script)).size)
  }
  assert.deepEqual(seen,[18,36,54,64]);assert.equal(w.writes.length,0)
})
