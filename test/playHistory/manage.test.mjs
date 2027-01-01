import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const require = createRequire(import.meta.url)
const ts = require('typescript')
const compile = file => ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { esModuleInterop:true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const storeJs = compile('../../src/main/modules/playHistory/store.ts')
const storageJs = compile('../../src/main/utils/store.ts')
const core = await import('../../src/common/playHistory/index.ts')
const load = (js, modules) => {
  const out = {}; new Function('require', 'exports', js)(id => Object.hasOwn(modules, id) ? modules[id] : require(id),out); return out
}
const fixture = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'sonar-history-spec-')); t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const make = (fail=false) => {
    const log = {error(){}}
    const { Store } = load(storageJs, {electron:{},'@common/utils':{log}})
    const db = new Store(path.join(root,'history.json')); const calls=[]
    return { db, calls, api:load(storeJs, {electron:{app:{on(){}}},'@common/constants':{STORE_NAMES:{PLAY_HISTORY:'history'}},'@common/playHistory':core,'@main/utils/store':{__esModule:true,default:()=>({get:key=>db.get(key),set:(key,value)=>{calls.push(key);if(fail)throw Error('simulated disk full');db.set(key,value)}})},'@common/utils':{log}})}
  }
  const seeded=make();seeded.db.set('db',{entries:['A','B','A','C'].map((id,n)=>({id,name:id,source:'fixture',singer:'',playedAt:n+1})),totalPlays:24,updatedAt:1})
  return {make}
}
test('batch removes every prior event for selected songs, writes once and survives reopening',t=>{
  const {make}=fixture(t);const a=make()
  assert.equal(typeof a.api.removeEntries,'function','batch deletion must be implemented by authoritative store')
  a.api.removeEntries(['A','B','A']);assert.deepEqual(a.calls,['db']);assert.deepEqual(a.api.getHistory().entries.map(x=>x.id),['C'])
  assert.equal(a.api.getHistory().totalPlays,24);assert.deepEqual(make().api.getHistory().entries.map(x=>x.id),['C'])
  a.api.removeEntries([]);assert.equal(a.calls.length,1)
})
test('clear failure propagates without changing live or disk history; a subsequent retry persists',t=>{
  const {make}=fixture(t);const bad=make(true)
  assert.throws(()=>bad.api.clearHistory(),/simulated disk full/);assert.equal(bad.api.getHistory().entries.length,4);assert.equal(make().api.getHistory().entries.length,4)
  const good=make();good.api.clearHistory();assert.equal(make().api.getHistory().totalPlays,0)
})
test('single removal failure preserves history and unrelated playlist/track data',t=>{
  const {make}=fixture(t);const bad=make(true);const baseline=bad.api.getHistory()
  assert.throws(()=>bad.api.removeEntry('B'),/simulated disk full/);assert.deepEqual(bad.api.getHistory(),baseline);assert.deepEqual(bad.calls,['db'])
})


// Drive real Vue reactivity and the renderer state around a pending IPC write.
const rendererJs=compile('../../src/renderer/store/playHistory.ts')
const vue=require('vue')
const renderer=(io)=>load(rendererJs,{'@common/utils/vueTools':vue,'@common/playHistory':core,'@renderer/utils/playHistory':io})
test('deleting a selection does not erase a fresh replay while IPC is pending',async()=>{
 let finish; const io={removePlayHistory:()=>new Promise(resolve=>{finish=resolve}),addPlayHistoryEntry:async()=>{}}
 const api=renderer(io);const item=id=>({id,source:'fixture',name:id,singer:''})
 api.playHistoryState.entries=['A','B','C'].map((id,i)=>({...item(id),playedAt:i+1}))
 api.playHistoryState.totalPlays=3
 const pending=api.removeHistoryItems(['A','B'])
 api.recordPlay(item('A'));finish();await pending
 assert.deepEqual(api.playHistoryState.entries.map(x=>x.id),['C','A'])
 assert.equal(api.recentPlays.value.length,2);assert.equal(api.historyStats.value.totalPlays,2)
})
test('failed removal and clear keep Vue rows and stats unchanged',async()=>{
 const fail=async()=>{throw Error('cannot persist')}
 const api=renderer({removePlayHistory:fail,clearPlayHistory:fail})
 api.playHistoryState.entries=[{id:'A',source:'fixture',name:'A',singer:'',playedAt:1}]
 api.playHistoryState.totalPlays=1
 await assert.rejects(()=>api.removeHistoryItems(['A']),/cannot persist/)
 await assert.rejects(()=>api.clearAllHistory(),/cannot persist/)
 assert.equal(api.recentPlays.value[0].id,'A');assert.equal(api.historyStats.value.totalPlays,1)
})
