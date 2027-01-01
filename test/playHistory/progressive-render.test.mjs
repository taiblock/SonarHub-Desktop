
import { strict as assert } from 'node:assert'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { ref, nextTick, createRenderer } from 'vue'
registerHooks({resolve(s,c,n){return s==='@common/utils/vueTools'?n(new URL('../../src/common/utils/vueTools.ts',import.meta.url).href,c):n(s,c)}})
const {default:useProgressiveRender}=await import('../../src/renderer/utils/useProgressiveRender.ts')
test('discard a queued batch when switching between equal-length lists',async()=>{
  const f=fixture();await nextTick()
  try{
    f.observers[0].cb([{isIntersecting:true}]);f.tick()
    f.key.value='B';f.source.value=Array.from({length:100},(_,i)=>'B'+i)
    await nextTick();f.tick()
    assert.equal(f.model.shown.value,10)
    assert.equal(f.model.visible.value.at(0),'B0')
    f.observers.at(-1).cb([{isIntersecting:true}]);f.tick();f.tick()
    assert.equal(f.model.shown.value,20)
  }finally{f.app.unmount()}
})
test('a replaced sentinel cannot schedule or commit old work',async()=>{
  const f=fixture();await nextTick()
  try{
    const old=f.observers[0]
    old.cb([{isIntersecting:true}]);f.tick()
    f.model.sentinel.value={};await nextTick();f.tick()
    assert.equal(f.model.shown.value,10)
    old.cb([{isIntersecting:true}]);f.tick();f.tick()
    assert.equal(f.model.shown.value,10)
    f.observers.at(-1).cb([{isIntersecting:true}]);f.tick();f.tick()
    assert.equal(f.model.shown.value,20)
  }finally{f.app.unmount()}
})
function fixture(){
  const source=ref(Array.from({length:100},(_,i)=>'A'+i)),key=ref('A'),observers=[],frames=new Map()
  let count=0
  globalThis.requestAnimationFrame=fn=>{frames.set(++count,fn);return count}
  globalThis.cancelAnimationFrame=id=>frames.delete(id)
  globalThis.IntersectionObserver=class {
    constructor(cb){this.cb=cb;observers.push(this)}
    observe(){}
    disconnect(){}
  }
  const host = {insert(){},remove(){},patchProp(){},createElement(){return{}},createText(){return{}},createComment(){return{}},setText(){},setElementText(){},parentNode(){return null},nextSibling(){return null}}
  let model
  const app=createRenderer(host).createApp({setup(){model=useProgressiveRender(source,{batch:10,key});return ()=>null}})
  app.mount({})
  model.sentinel.value={}
  return {source,key,observers,model,app,tick(){const jobs=[...frames.values()];frames.clear();for(const run of jobs)run()}}
}
