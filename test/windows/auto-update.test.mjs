import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { sample } = require('./audition-fixture.cjs')
const { catalog } = require('./auto-fixture.cjs')
const { sampleFor, loadSamples, urls } = require('../../src/main/modules/userApi/audition/catalog.js')
const { createAutoGate, checkedFiles, autoCode } = require('../../src/main/modules/userApi/audition/auto.js')
const { runAutoUpdate } = require('../../src/renderer/views/Setting/components/autoUpdate.js')
const { blobId } = require('../../src/main/modules/userApi/audition/batch.js')

const assertUnique = x => assert.equal(new Set(x).size,x.length)
const json = body => Buffer.from(JSON.stringify(body))
const ticket = 'offline-auto-candidate-20261213'
const audio = { duration: .64, frames: 8192, windows: 8, bytes: 44200, provider: 'wy' }
const refs = () => Object.keys(urls).map(p=>sampleFor(p,catalog()[p]))
const make = (name, id='') => {
  const script=sample('valid').script.replace('SonarQA-valid','Auto-'+name)
  const origin='dummy/project/'+name+'.js'
  const revision=blobId(script)
  const previous=id?'d'.repeat(40):''
  return { ref:{origin,revision,id,previous}, payload:{ticket,origin,revision,script}, file:{key:origin,sha:revision,id,previous,size:Buffer.byteLength(script)} }
}
function world({ load, exec, save } = {}) {
  const owner={},settings={'common.sourceRepos':'https://github.com/dummy/project.git','common.apiSource':'keep'}
  const records=[{id:'old',name:'first',version:'1',personalOrigin:{key:'dummy/project/first.js',sha:'d'.repeat(40)}}]
  const events=[], writes=[]
  let now=0,version=0
  const gate=createAutoGate(async (candidate,signal)=>{
    events.push(candidate)
    return exec?exec(candidate,signal):audio
  },{
    list:()=>records,settings:()=>settings,active:()=>settings['common.apiSource'],generation:()=>version,now:()=>now,
    save:async (rows,fresh)=>{
      if(save)return save(rows,fresh)
      fresh();writes.push(rows)
      return {added:rows.filter(x=>!x.id),updated:rows.filter(x=>x.id),skipped:[],apiList:records}
    },
    load:load??(async()=>refs()),
  })
  const open=(files,extra)=>gate.open(owner,{ticket,approved:true,files:files.map(x=>x.ref),...extra})
  const submit=x=>gate.test(owner,x.payload)
  const commit=()=>gate.commit(owner,{ticket})
  const run=files=>runAutoUpdate({
    ticket,approved:true,files:files.map(x=>x.file),signal:new AbortController().signal,
    inspect:async file=>files.find(x=>x.file.key===file.key).payload,
    send:async(step,input)=>{try{return {ok:true,...await gate[step](owner,input)}}catch(e){return {ok:false,code:autoCode(e)}}},
    onRow:()=>{},onCommit:()=>{},now:()=>now,
  })
  return {gate,owner,settings,records,events,writes,open,submit,commit,run,advance:ms=>{now+=ms},bump:()=>{version++}}
}
test('auto: exact catalog identity, no missing permissions or silent unsupported-provider fallbacks',async()=>{
  const choices=refs()
  assert.deepEqual(choices.map(x=>x.provider),['wy','kg','tx'])
  assertUnique(choices.map(x=>x.track.songmid))
  assert.equal(sampleFor('kw',catalog().wy),null)
  for (const option of choices) {
    assert.equal(option.quality,'128k')
    assert.equal(option.track.singer,'Kevin MacLeod')
    assert.equal(option.track.name,'Monkeys Spinning Monkeys')
    assert.equal(option.track.interval,'02:05')
    assert.deepEqual(option.track.types.map(x=>x.type),['128k'])
  }
  for (const provider of Object.keys(urls)) {
    for(const flag of [{expired:true},{regionRestricted:true},{isrc:'FAKE'}, {playable:false}]) {
      const all=catalog(), item=all[provider], row=item.songs?.[0]??item.data?.lists?.[0]??item.data.song.list[0]
      Object.assign(row,flag)
      assert.equal(sampleFor(provider,item),null)
    }
  }
})
test('auto: paid, renamed mix, weak ID match, missing quality, contradictory access and failed catalogs are not usable',async()=>{
  for(const tamper of [
    x=>{delete x.wy.privileges[0].chargeInfoList},
    x=>{x.wy.privileges[0].chargeInfoList[0].chargeType=1},
    x=>{x.wy.songs[0].l.regionRestricted=true},
    x=>{x.wy.privileges[0].payed=1},
    x=>{x.wy.songs[0].ar[0].id=7},
    x=>{x.kg.data.lists[0].FileHash='c'.repeat(32)},
    x=>{x.kg.data.lists[0].PayType=1},
    x=>{x.kg.data.lists[0].Duration=1250},
    x=>{x.tx.data.song.list[0].pay.payplay=1},
    x=>{x.tx.data.song.list[0].songname+=' (remix)'},
    x=>{x.tx.data.song.list.push(x.tx.data.song.list[0])},
  ]) {
    const data=catalog();tamper(data)
    assert.equal(Object.keys(data).filter(k=>sampleFor(k,data[k])).length,2)
  }
  const result=await loadSamples(new AbortController().signal,async(url,kind)=>{
    assert.equal(kind,'metadata')
    if(url===urls.tx)return json(catalog().tx)
    if(url===urls.kg)throw Error('HTTP_403')
    return Buffer.from('<html>')
  })
  assert.deepEqual(result.map(s=>s.provider),['tx'])
})
test('auto: scoped consent before lookup, no arbitrary tracks or scripts and no usable catalog means no run',async()=>{
  let lookups=0
  const w=world({load:async()=>{lookups++;return []}})
  const one=make('one')
  await assert.rejects(w.open([one],{approved:false}), /CONSENT/)
  await assert.rejects(w.open([one],{track:{songmid:1234}}), /CONSENT/)
  await assert.rejects(w.open([one],{files:[{...one.ref,origin:'outside/repo/song.js'}]}), /SELECTION/)
  assert.equal(lookups,0)
  await assert.rejects(w.open([one]),/NO_SAMPLE/)
  await assert.rejects(w.submit(one),/STALE/)
  assert.deepEqual([lookups,w.events.length,w.writes.length],[1,0,0])
})
test('auto: one approved scope, one genuine proof per candidate, mixed add/update in a single save, never switch',async()=>{
  const list=[make('first','old'),make('valid'),make('521'),make('silent'),make('unsupported')]
  const w=world({exec:async({script,choices})=>{
    assert.deepEqual(choices.map(c=>c.source),['wy','kg','tx'])
    assert.ok(choices.every(c=>c.info.type==='128k'))
    if(script.includes('Auto-521'))throw Error('HTTP_521')
    if(script.includes('Auto-silent'))return {...audio,windows:0}
    if(script.includes('Auto-unsupported'))return {...audio,provider:'mg'}
    return audio
  }})
  const result=await w.run(list)
  assert.equal(result.updated[0].id,'old')
  assert.equal(result.added.length,1)
  assert.equal(w.writes.length,1)
  assert.equal(w.writes[0].length,2)
  assert.equal(w.settings['common.apiSource'],'keep')
  await assert.rejects(w.commit(),/STALE/)
})
test('auto: receipt cannot move across a sender, changed hash, active source, old library, time or a cancelled save',async()=>{
  const first=make('first','old'),other=make('second')
  const w=world()
  w.settings['common.apiSource']='old'
  await assert.rejects(w.open([first]),/ACTIVE_SOURCE/)
  w.settings['common.apiSource']='keep'
  await w.open([first,other])
  await assert.rejects(w.gate.test({},first.payload),/STALE/)
  await assert.rejects(w.gate.test(w.owner,{...other.payload,script:other.payload.script+' '}),/HASH/)
  await w.submit(first);w.bump()
  await assert.rejects(w.commit(),/STALE/)
  await w.open([first]);await w.submit(first);w.advance(90000)
  await assert.rejects(w.commit(),/STALE/)
  await w.open([first]);await w.submit(first);w.settings['common.apiSource']='old'
  await assert.rejects(w.commit(),/STALE/)
  assert.equal(w.writes.length,0)
  let stored=false
  const v=world({save:async(rows,fresh)=>{await Promise.resolve();fresh();stored=true}})
  await v.open([first]);await v.submit(first)
  const writing=v.commit();v.gate.cancel(v.owner,ticket)
  await assert.rejects(writing,/CANCELLED/)
  assert.equal(stored,false)
})
test('auto: legacy repository forms are accepted only for the same canonical upstream path',()=>{
  const f=make('new').ref
  for(const repo of ['dummy/project','https://github.com/dummy/project.git','git@github.com:dummy/project.git']) {
    assert.equal(checkedFiles([f],[],{'common.sourceRepos':repo},'').size,1)
  }
  for(const repo of ['https://github.com.evil/dummy/project','https://github.com/dummy/project?x','http://github.com/dummy/project']) {
    assert.throws(()=>checkedFiles([f],[],{'common.sourceRepos':repo},''),/SELECTION/)
  }
})
