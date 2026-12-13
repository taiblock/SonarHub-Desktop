// Sonar Hub desktop: no external requests; the test fixture body throws if it ever runs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import ts from 'typescript'
import { promisify } from 'node:util'
import { inflate } from 'node:zlib'
const require = createRequire(import.meta.url)
const {createFileGate,fileEntry} = require('../../src/main/modules/userApi/checkFiles.js')
const {checkedFiles} = require('../../src/main/modules/userApi/audition/auto.js')
function compile(path,deps) {
  const out={}
  const source=fs.readFileSync(new URL('../../src/'+path,import.meta.url),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
  new Function('exports','require',js)(out,key=>{assert.ok(Object.hasOwn(deps,key),key);return deps[key]})
  return out
}
const hub=compile('renderer/utils/sourceHub.js',{'node:crypto':require('node:crypto'),'node:https':{get:()=>{throw Error('Unexpected network')}}})
const ticket='fixture-import-only-20261213'
const raw='\ufeff \n/*\n * @name Test fixture\n * @version 1.0\n */\nthrow Error("DO NOT EXECUTE")'
const blob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex')
const key='example/music/valid.js'
const make=(body=raw,origin=key)=>({key:origin,sha:blob(body),size:Buffer.byteLength(body)})
const file=make()
function setup({tree,read,save}={}){
  const events=[],writes=[],owner={},list=[]
  const config={'common.sourceRepos':'https://github.com/example/music','common.apiSource':'active-original'}
  let now=0,rev=0
  const gate=createFileGate({
    hub:{...hub,
      discoverFiles:async(repo,{force})=>{
        assert.equal(force,true);events.push(['tree',repo])
        return tree??{files:[{repo,path:'valid.js',...file}]}
      },
      inspectSource:async(row,{signal,exact})=>{
        assert.ok(signal instanceof AbortSignal);assert.equal(exact,true)
        events.push(['blob',row.sha])
        return read?read(row,signal):{script:raw}
      },
    },
    list:()=>list, settings:()=>config, active:()=>config['common.apiSource'],generation:()=>rev,now:()=>now,
    save:save??(async(entries,fresh)=>{fresh();writes.push(structuredClone(entries));return {added:entries.map(x=>({origin:x.origin}))}}),
  })
  return {gate,config,list,events,writes,owner,bump:()=>{rev++},expire:()=>{now=61000},
    inspect:(files=[file])=>gate.inspect(owner,{ticket,files}),commit:()=>gate.commit(owner,{ticket}),cancel:()=>gate.cancel(owner,ticket)}
}
test('address only: tree + immutable exact blob, never run body, cannot replay or move receipt',async()=>{
  const w=setup()
  const res=await w.inspect()
  assert.equal(res.count,1);assert.equal(w.writes.length,0)
  assert.equal(JSON.stringify(res).includes('DO NOT EXECUTE'),false)
  await assert.rejects(w.gate.commit({},{ticket}),/STALE/)
  await assert.rejects(w.gate.commit(w.owner,{ticket,script:raw}),/SELECTION/)
  await w.commit()
  assert.equal(w.writes[0][0].script,raw)
  assert.deepEqual(w.events,[['tree','example/music'],['blob',file.sha]])
  assert.equal(w.config['common.apiSource'],'active-original')
  await assert.rejects(w.commit(),/STALE/)
})
test('address only: forged targets, extra script fields, duplicates and installed versions rejected before network',async()=>{
  const w=setup()
  for(const files of [[{...file,key:'other/repo/file.js'}],[{...file,script:raw}],[{...file,id:'overwrite'}],[file,file],[{...file,size:0}],[{...file,sha:'invalid'}]]){
    await assert.rejects(w.inspect(files),/STALE|SELECTION/)
  }
  w.list.push({id:'current',name:'before',personalOrigin:{key,sha:'c'.repeat(40)}})
  await assert.rejects(w.inspect(),/STALE/)
  assert.deepEqual(w.events,[])
})
test('address only: wrong size/hash/metadata, spoofed HTML, duplicate name and blank body rejected',()=>{
  assert.throws(()=>fileEntry({...file,size:file.size+1},raw),/INCOMPLETE/)
  assert.throws(()=>fileEntry({...file,sha:'b'.repeat(40)},raw),/HASH/)
  for(const body of ['<html>','/* */x','/*\n * @name A\n */ <html>',raw.split('throw')[0],raw.replace('Test fixture','a\u202ehide'),raw.replace('Test fixture','A\n * @name B'),raw+'\0']){
    assert.throws(()=>fileEntry(make(body),body),/FORMAT/)
  }
})
test('address only: stale directory, missing version and changed length do not fetch blobs',async()=>{
  for(const tree of [{cached:true,files:[]},{error:'RATE',files:[]},{files:[]},{files:[{...file,repo:'example/music',size:file.size+1}]},{files:[{...file,repo:'example/music',sha:'b'.repeat(40)}]}]){
    const w=setup({tree});const result=await w.inspect();assert.equal(result.count,0);await w.commit()
    assert.deepEqual(w.events,[['tree','example/music']]);assert.equal(w.writes.length,0)
  }
})
test('address only: cancellation, library changes, active changes, expired receipts and partial reads never write',async()=>{
  for(const action of [w=>w.cancel(),w=>w.bump(),w=>w.expire(),w=>{w.config['common.apiSource']='different'},w=>{w.config['common.sourceRepos']='changed/repo'}]){
    const w=setup();await w.inspect();action(w);await assert.rejects(w.commit(),/STALE|TIMEOUT|CANCELLED/);assert.equal(w.writes.length,0)
  }
  for(const read of [async()=>({script:'partial'}),async()=>{throw Error('HTTP')}]){
    const w=setup({read});const result=await w.inspect();assert.equal(result.count,0);await w.commit();assert.equal(w.writes.length,0)
  }
})
test('address only: cancellation between compression and atomic store commit stops transaction',async()=>{
  let written=false
  const w=setup({save:async(rows,fresh)=>{await Promise.resolve();fresh();written=true}})
  await w.inspect()
  const job=w.commit();w.cancel()
  await assert.rejects(job,/CANCELLED/)
  assert.equal(written,false)
})
test('address only: real storage retains BOM and exact bytes, mark persists, dedupe and playback proof promotion',async()=>{
  const data={userApis:[]},store={get:k=>structuredClone(data[k]),set:(k,v)=>{data[k]=structuredClone(v)}}
  const init=()=>compile('main/modules/userApi/utils.ts',{'./config':{userApis:[]},'@common/constants':{STORE_NAMES:{USER_API:'x'}},'@main/utils/store':()=>store,'node:crypto':require('node:crypto'),'node:zlib':require('node:zlib')})
  const s=init(),entry=fileEntry(file,raw)
  const receipt=await s.importCheckedFiles([entry,{...entry,origin:'example/music/copy.js'}],()=>{})
  assert.equal(receipt.added.length,1);assert.equal(receipt.skipped[0].code,'DUPLICATE')
  assert.equal((await promisify(inflate)(Buffer.from(data.userApis[0].script.slice(3),'base64'))).toString('utf8'),raw)
  const fresh=init(), info=fresh.getUserApis()[0]
  assert.equal(info.personalOrigin.playbackPending,true)
  assert.equal(info.allowShowUpdateAlert,false)
  assert.equal(await fresh.getScript(info.id),raw)
  const update={...entry,script:raw.trimStart(),previous:file.sha,id:info.id}
  await assert.rejects(fresh.importCheckedFiles([update],()=>{}),/SELECTION/)
  const ref={origin:key,id:info.id,revision:file.sha,previous:file.sha}
  assert.equal(checkedFiles([ref],[info],{'common.sourceRepos':'example/music'},'').size,1)
  assert.throws(()=>checkedFiles([ref],[info],{'common.sourceRepos':'example/music'},info.id),/ACTIVE_SOURCE/)
  const promoted=await fresh.updateVerifiedCatalog([update],()=>{},()=>true)
  assert.equal(promoted.updated.length,1)
  assert.equal(promoted.apiList[0].personalOrigin.playbackPending,undefined)
  assert.throws(()=>checkedFiles([ref],promoted.apiList,{'common.sourceRepos':'example/music'},''),/UNCHANGED/)
})
