import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import * as algorithm from '../../src/common/recommend.ts'

const req = createRequire(import.meta.url)
const Vue = req('vue')
const compiler = req('@vue/compiler-dom')
const TS = req('typescript')
const content = fs.readFileSync('src/renderer/views/Recommend/index.vue','utf8')
const source = content.match(/<script lang="ts">([\s\S]*?)<\/script>/)[1]
const template = content.match(/<template>([\s\S]*?)<\/template>\s*<script lang="ts">/)[1]
const render = new Function('Vue', compiler.compile(template, { mode:'function' }).code)(Vue)
const node=(tag,text='')=>({tag,text,children:[],attrs:{},parent:null})
const tree=(n)=>[n,...n.children.flatMap(tree)]
const label=(n)=>n.text+n.children.map(label).join('')
const { createApp }=Vue.createRenderer({
  createElement:node,createText:t=>node('text',t),createComment:t=>node('comment',t),
  patchProp:(e,k,a,b)=>{e.attrs[k]=b},
  insert:(e,p,a)=>{
    if(e.parent) e.parent.children.splice(e.parent.children.indexOf(e),1)
    e.parent=p;const x=p.children.indexOf(a);if(x<0) p.children.push(e);else p.children.splice(x,0,e)
  },
  remove:e=>{const p=e.parent;if(p) p.children.splice(p.children.indexOf(e),1)},
  setElementText:(e,t)=>{e.text=t;e.children=[]},
  setText:(e,t)=>{e.text=t}, parentNode:e=>e.parent,nextSibling:e=>e.parent?.children[e.parent.children.indexOf(e)+1]||null,setScopeId(){},
})
const trans = TS.transpileModule(source,{compilerOptions:{ module:TS.ModuleKind.CommonJS,target:TS.ScriptTarget.ES2020 }}).outputText
const mount=(t,{count=8,stored=false,fetchFavorites=async()=>[]}={})=>{
  const cats = new Map(), io = { reads:[], queued:[], next:0, ranked:0, historyReads:0 }
  const local=new Map(stored?[['sonar-hub.local-recommend.enabled.v1','yes']]:[])
  const i18n = JSON.parse(fs.readFileSync('src/lang/zh-cn.json','utf8'))
  const mk = i=>({id:String(i),name:'合成歌曲'+i,singer:'Synthetic '+i,source:'local',meta:{pic:'https://offline.invalid/x.png'}})
  const state = Vue.reactive({loaded:true,entries:Array.from({length:count},(_,i)=>({...mk(i),track:mk(i),playedAt:Date.now()-3600*i}))})
  const history = {get loaded(){return state.loaded}, get entries(){io.historyReads++;return state.entries}}
  const modules={
    '@common/utils/vueTools':Vue, '@common/constants':{LIST_IDS:{LOVE:'love',PLAY_LATER:'later'}},
    '@common/recommend':{...algorithm,recommendLocal:(...args)=>{io.ranked++;return algorithm.recommendLocal(...args)}},
    '@renderer/store/list/action':{getListMusics:async(id)=>{io.reads.push(id);return fetchFavorites()}},
    '@renderer/store/playHistory':{playHistoryState:history},
    '@renderer/store/player/action':{addTempPlayList: tracks=>io.queued.push(...tracks)},
    '@renderer/store/player/state':{playMusicInfo:{musicInfo:mk(200)}},
    '@renderer/core/player':{playNext:async()=>{io.next++}},
  }
  const mod={exports:{}}
  const win={app_event:{on:(event,fn)=>cats.set(event,fn),off:event=>cats.delete(event)}}
  vm.compileFunction(trans,['module','exports','require','window','localStorage'])(mod,mod.exports,k=>{
    if(!(k in modules)) throw Error('Unexpected I/O or dependency '+k)
    return modules[k]
  },win,{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)})
  const root = node('root')
  const app = createApp({...mod.exports.default,render})
  app.config.globalProperties.$style={}
  app.config.globalProperties.$t=key=>{assert.ok(i18n[key],key);return i18n[key]}
  app.component('router-link',{setup(_,ctx){return ()=>Vue.h('a',ctx.slots.default?.())}})
  app.mount(root)
  t.after(()=>app.unmount())
  return { state,root,io,label:()=>label(root),cats,local,
    find:key=>tree(root).find(x=>Object.hasOwn(x.attrs,'data-sonar-rec-'+key)),
    all:key=>tree(root).filter(x=>Object.hasOwn(x.attrs,'data-sonar-rec-'+key)),
  }
}
const tick=async()=>{await new Promise(ok=>setImmediate(ok));await Vue.nextTick()}

test('Vue disabled view reads no signals and no remote cover; opt-in and close are reversible',async t=>{
  const h=mount(t)
  assert.match(h.label(),/未开启/)
  assert.equal(h.io.historyReads,0)
  assert.deepEqual(h.io.reads,[])
  assert.equal(h.io.ranked,0)
  h.find('enable').attrs.onClick();await tick()
  assert.deepEqual(h.io.reads,['love'])
  assert.match(h.label(),/合成歌曲/)
  assert.equal(h.all('play').length,6)
  assert.equal(tree(h.root).some(n=>n.tag==='img'),false)
  assert.equal(h.io.queued.length,0)
  assert.deepEqual([...h.local.values()],['yes'])
  h.find('disable').attrs.onClick();await tick()
  assert.equal(h.state.entries.length,8)
  assert.doesNotMatch(h.label(),/合成歌曲/)
  assert.equal(h.local.size,0)
})
test('Vue next page replaces only suggestions, and starts only the clicked track through existing queue',async t=>{
  const h=mount(t,{stored:true,count:8})
  await tick(); const first=h.all('play').map(n=>n.attrs['aria-label'])
  h.find('next').attrs.onClick();await tick()
  const buttons=h.all('play')
  assert.equal(buttons.length,2)
  assert(buttons.every(n=>!first.includes(n.attrs['aria-label'])))
  assert.equal(h.io.queued.length,0)
  buttons[0].attrs.onClick();await tick()
  assert.equal(h.io.queued.length,1)
  assert.equal(h.io.queued[0].listId,'later')
  assert.equal(h.io.queued[0].isTop,true)
  assert.equal(h.io.next,1)
})
test('clearing history drops visible results and stale clicks even with a favorite request in flight',async t=>{
  let settle
  const h=mount(t,{stored:true,fetchFavorites:()=>new Promise(ok=>{settle=ok})})
  await tick()
  const former=h.find('play').attrs.onClick
  h.state.entries=[]
  // Hit the old callback before the next render: computed view already rejects its track.
  former()
  settle([{id:'gone',name:'Must not appear',singer:'Synthetic 0',source:'local',meta:{}}])
  await tick()
  assert.match(h.label(),/暂无足够/)
  assert.doesNotMatch(h.label(),/合成歌曲|Must not appear/)
  assert.equal(h.io.queued.length,0)
  h.cats.get('myListUpdate')(['love']);await tick()
  assert.equal(h.io.reads.length,1)
})
test('opt-in with empty history is honest and does not read the favorites',async t=>{
  const h=mount(t,{count:0})
  h.find('enable').attrs.onClick();await tick()
  assert.match(h.label(),/暂无足够/)
  assert.equal(h.all('play').length,0)
  assert.deepEqual(h.io.reads,[])
})
test('every new label is present in supported locales',()=>{
  const cn=JSON.parse(fs.readFileSync('src/lang/zh-cn.json','utf8'))
  const keys=Object.keys(cn).filter(x=>x.startsWith('local_rec_'))
  assert.equal(keys.length,16)
  for(const locale of ['en-us','zh-tw','ko-kr']){
    const t=JSON.parse(fs.readFileSync('src/lang/'+locale+'.json','utf8'))
    assert(keys.every(key=>t[key]?.trim()), locale)
  }
})
