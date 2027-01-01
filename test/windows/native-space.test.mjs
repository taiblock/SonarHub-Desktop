import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require=createRequire(import.meta.url)
const ts=require('typescript')
const js=ts.transpileModule(readFileSync(new URL('../../src/renderer/utils/keyBind.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function harness() {
 const listeners=new Map(),actions=[],api={}
 const document={addEventListener:(kind,fn)=>listeners.set(kind,fn),removeEventListener:kind=>listeners.delete(kind)}
 new Function('require','exports','document',js)(id=>id==='@common/utils'?{isMac:false}:require(id),api,document)
 api.default.bindKey((key,event,type)=>actions.push([key,type]))
 function press(tag,type='',binding=false,ctrl=false){const target={tagName:tag,type,isContentEditable:false,classList:{contains:c=>binding&&c==='key-bind'},closest:selector=> selector==='.key-bind' ? binding?target:null : (tag==='BUTTON'||tag==='INPUT'&&['checkbox','radio','button','submit','reset'].includes(type))?target:null}
 return ['keydown','keyup'].map(kind=>{let prevented=false;listeners.get(kind)({key:' ',code:'Space',target,ctrlKey:ctrl,preventDefault:()=>{prevented=true}});return prevented})}
 return {press,actions}
}
test('focused native checkbox, radio and button own unmodified Space down/up; not a playback shortcut',()=>{
 for(const [tag,type] of [['INPUT','checkbox'],['INPUT','radio'],['BUTTON',''],['INPUT','button']]){const h=harness();assert.deepEqual(h.press(tag,type),[false,false]);assert.deepEqual(h.actions,[])}
})
test('background Space, modified Space, and opt-in hotkey capture retain matching key-down and key-up',()=>{
 for(const [tag,type,binding,ctrl,key] of [['DIV','',false,false,'space'],['BUTTON','',false,true,'mod+space'],['INPUT','checkbox',true,false,'space']]){const h=harness();h.press(tag,type,binding,ctrl);assert.deepEqual(h.actions,[[key,'down'],[key,'up']])}
})
