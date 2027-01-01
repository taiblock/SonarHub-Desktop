import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {compileFunction} from 'node:vm'
const sfc=fs.readFileSync('src/renderer/views/Setting/index.vue','utf8')
const src=sfc.split('<script>')[1].split('</script>')[0].replace(/^import [^\n]*\n/gm,'').replace('export default','return')
const components=Array.from(sfc.matchAll(/import (Setting\w+) from/g),m=>m[1])
function setup(){
 const watches=[]
 const deps={ref:value=>({value}),computed:f=>({get value(){return f()}}),useI18n:()=>k=>k,useRoute:()=>({query:{}}),onMounted(){},onBeforeUnmount(){},watch:(ref,fn)=>watches.push([ref,fn]),...Object.fromEntries(components.map(k=>[k,null]))}
 const page=compileFunction(src,Object.keys(deps))(...Object.values(deps)).setup()
 const cards=['Output device: USB · stereo','output device: HDMI','USB import'].map(textContent=>({textContent,hidden:false,setAttribute(){this.hidden=true},removeAttribute(){this.hidden=false}}))
 page.dom_body_ref.value={querySelectorAll:()=>cards,scrollTo(){}}
 return {page,cards,filter:q=>{page.setKeyword(q);watches.find(([r])=>r===page.keyword)[1]()}}
}
test('settings: width-folded out-of-order words match on the same card; clearing restores all cards',()=>{
 const {page,cards,filter}=setup()
 filter(' ｕｓｂ  OUTPUT ');assert.deepEqual(cards.map(c=>c.hidden),[false,true,true]);assert.equal(page.matchCount.value,1)
 filter('unknown');assert.equal(page.matchCount.value,0)
 filter('  ');assert.ok(cards.every(c=>!c.hidden))
})
