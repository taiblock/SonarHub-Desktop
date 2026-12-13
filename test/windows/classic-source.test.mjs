// Offline checks exercise the actual Vue setup methods; no user library or real network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as vue from 'vue'
import ts from 'typescript'

const read = path => readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8')
const component = name => read('renderer/views/Setting/components/' + name + '.vue')
const labels = JSON.parse(read('lang/zh-cn.json'))
function compile(source, deps, style) {
  const out = {}
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require','exports','getComputedStyle',code)(name => {
    assert(Object.hasOwn(deps,name),name)
    return deps[name]
  },out,style)
  return out
}
const hub = compile(read('renderer/utils/sourceHub.js'),{'node:crypto':{createHash},'node:https':{get(){throw Error('No network')}}})
const fixture = (rows = []) => {
  const events = [], confirmations = []
  const settings = vue.reactive({'common.sourceRepos':'','common.apiSource':'','common.sourceRepoAuto':false})
  const userApi = vue.reactive({list:rows,status:false})
  const gate = { allowed:false, before:()=>{}, files:[] }
  const deps = {
    'node:crypto':{createHash},
    './PrivateCatalog.vue':{}, './SourceAudition.vue':{}, './UserApiModal.vue':{}, './autoUpdate':{},
    '@common/utils/vueTools':{...vue,onBeforeUnmount(){}},
    '@renderer/plugins/i18n':{useI18n:()=>key=>labels[key] || key},
    '@renderer/store/setting':{appSetting:settings, updateSetting:values=>Object.assign(settings,values)},
    '@renderer/store':{userApi},
    '@renderer/plugins/Dialog':{dialog:{confirm:async()=>{confirmations.push(true);gate.before();return gate.allowed}}},
    '@renderer/utils/ipc':new Proxy({
      checkPersonalFiles:async(step,data)=>{
        events.push(['address',step])
        if(step==='inspect'){
          gate.files=data.files
          return {ok:true,rows:data.files.map(f=>({...f,code:f.key.includes('/stale/')?'STALE':'READABLE'}))}
        }
        if(step==='commit'){
          const rows=gate.files.filter(f=>!f.key.includes('/stale/'))
          const added=rows.map((f,i)=>({origin:f.key,id:'test'+i}))
          return {ok:true,apiList:[...userApi.list,...rows.map((f,i)=>({name:'U'+i,id:'test'+i,personalOrigin:{key:f.key,sha:f.sha,playbackPending:true}}))],added,skipped:[]}
        }
        throw Error('No other IPC')
      },
    },{get(obj,name){if(name in obj)return obj[name];throw Error('No playback / installation: '+String(name))}}),
    '@renderer/utils/sourceHub':{...hub,
      discoverFiles:async(repo,{force})=>{
        events.push(['tree',repo,force])
        return {files:[{repo,key:repo+'/a.js',path:'a.js',size:40,sha:'a'.repeat(40)}],cached:repo==='test/stale',error:repo==='test/stale'?'OFFLINE':''}
      },
      inspectSource:async file=>{events.push(['file',file.repo]);return {info:{name:'Sample'}}},
    },
  }
  const setup = name => compile(component(name).split('<script>')[1].split('</script>')[0],deps,()=>({gridTemplateColumns:'240px 240px 240px'})).default.setup({locked:false},{emit(){}})
  const catalog = setup('PrivateCatalog'), view=setup('SettingSource')
  const add = async path => { catalog.edit();catalog.draft.value=path;catalog.add();await vue.nextTick() }
  return {catalog,view,add,events,settings,userApi,gate,confirmations}
}
test('classic: top actions precede path and installed slots; four languages are complete',()=>{
  const html=component('PrivateCatalog')
  const sequence=['data-source-action="fetch"','data-source-action="test"','data-source-action="update"','slot name="manager"','data-source-action="auto"','data-source-paths','slot name="installed"','data-source-available']
  const indices=sequence.map(mark=>html.indexOf(mark))
  assert(indices.every((x,i)=>x>=0&&(!i||x>indices[i-1])))
  for(const locale of ['zh-cn','zh-tw','en-us','ko-kr']){
    const strings=JSON.parse(read('lang/'+locale+'.json'))
    for(const m of (component('SettingSource')+html).matchAll(/'((?:setting_source|private_repo|audition|auto)_[\w]+)'/g)) assert(strings[m[1]],locale+':'+m[1])
  }
})
test('classic: saved shorthand, canonical URL and duplicate/invalid URLs, no implicit fetch',async()=>{
  const {catalog,add,events,settings}=fixture()
  assert.equal(catalog.canRead.value,false)
  await add('https://github.com/test/one.git')
  assert.equal(settings['common.sourceRepos'],'test/one')
  assert.equal(catalog.repoWebUrl(catalog.repos.value[0]),'https://github.com/test/one')
  await add('TEST/ONE')
  assert.equal(catalog.note.value,labels.setting_source_path_exist)
  catalog.cancelEdit()
  await add('https://github.com.invalid/example/name')
  assert.equal(catalog.note.value,labels.setting_source_path_invalid)
  catalog.cancelEdit()
  await add('test/two')
  assert.equal(catalog.canRead.value,true)
  assert.deepEqual(events,[])
  catalog.remove('test/one')
  catalog.remove('test/two')
  assert.equal(settings['common.sourceRepos'],'')
})
test('classic: connection fetches current files only, not stale caches; SHA drift overrides status',async()=>{
  const {catalog,add,events,settings,userApi}=fixture([{id:'one',name:'A',personalOrigin:{key:'test/one/a.js',sha:'a'.repeat(40)}}])
  await add('test/one');await add('test/stale')
  await catalog.testPage()
  assert.deepEqual(events,[['tree','test/one',true],['tree','test/stale',true],['file','test/one']])
  assert.equal(catalog.statuses.value.one.code,'file')
  assert.match(catalog.note.value,/未试播/)
  assert.equal(catalog.autoPlan.value,null)
  assert.equal(settings['common.apiSource'],'')
  catalog.reportBatch({key:'test/one/a.js',code:'PASS'})
  assert.equal(catalog.statuses.value.one.code,'played')
  userApi.list[0].personalOrigin.sha='b'.repeat(40)
  assert.equal(catalog.statuses.value.one.code,'changed')
  await catalog.refresh(true,true)
  assert.equal(events.filter(e=>e[0]==='file').length,1)
  assert.equal(userApi.list[0].personalOrigin.sha,'b'.repeat(40))
})
test('classic: six of nine, current kept visible, arrows move focus only, stale activation rejected',async()=>{
  const {view,settings,userApi,gate,confirmations}=fixture(Array.from({length:9},(_,i)=>({id:'id'+i,name:'F'+i,version:'1'})))
  settings['common.apiSource']='id8';await vue.nextTick()
  assert.equal(view.visible.value.length,6)
  assert.equal(view.visible.value[0].id,'id8')
  view.expanded.value=true
  assert.equal(view.visible.value.length,9)
  const visited=[],buttons=view.visible.value.map((_,i)=>({focus:()=>visited.push(i)}))
  for(const key of ['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Home','End']){
    view.moveFocus({key,target:buttons[0],currentTarget:{querySelectorAll:()=>buttons},preventDefault(){},stopPropagation(){}})
  }
  assert.deepEqual(visited,[1,8,3,6,0,8])
  assert.equal(confirmations.length,0)
  await view.toggle(userApi.list[0]);assert.equal(settings['common.apiSource'],'id8')
  gate.allowed=true
  gate.before=()=>{userApi.list[0]={...userApi.list[0],version:'2'}}
  await view.toggle(userApi.list[0]);assert.equal(settings['common.apiSource'],'id8')
  gate.before=()=>{}
  await view.toggle(userApi.list[0]);assert.equal(settings['common.apiSource'],'id0')
  await view.toggle(userApi.list[0]);assert.equal(settings['common.apiSource'],'')
  assert.equal(confirmations.length,3)
})

test('manager: opening the live catalog never executes, downloads or grants an activation', async()=>{
  const {catalog,add,events,settings}=fixture()
  assert.deepEqual(catalog.managerView.value.rows,[])
  await add('test/one')
  await catalog.refresh(true)
  const view=catalog.managerView.value
  assert.equal(view.rows.length,1)
  assert.equal(view.newCount,1)
  assert.equal(view.hasPath,true)
  assert.deepEqual(Object.keys(view.rows[0]).sort(),['key','revision','state','title','version'])
  assert.deepEqual(events,[['tree','test/one',true]])
  assert.equal(settings['common.apiSource'],'')
})
test('manager: after cancelled audition, one click checks only addresses; no script/song/proof is sent',async()=>{
  const {catalog,add,events,settings,gate,userApi}=fixture()
  await add('test/one')
  await catalog.refresh(true,false,true)
  assert.equal(catalog.autoPlan.value.add,1)
  catalog.cancelPlan()
  assert.equal(catalog.autoPlan.value,null)
  assert.match(catalog.note.value,/未保存/)
  await catalog.requestManagerAction('import')
  assert.equal(catalog.autoPlan.value,null)
  assert.deepEqual(events.map(row=>row[0]),['tree','address','address'])
  assert.deepEqual(Object.keys(gate.files[0]).sort(),['key','sha','size'])
  assert.equal(catalog.managerView.value.rows[0].state,labels.manager_unverified)
  assert.equal(userApi.list.length,1)
  assert.equal(settings['common.apiSource'],'')
  await catalog.importChecked()
  assert.equal(events.length,3)
  await catalog.refresh(true,false,true)
  assert.equal(catalog.autoPlan.value.changed,1)
  assert.equal(catalog.autoPlan.value.candidates[0].id,'test0')
  catalog.cancelPlan()
})
test('manager: address-only excludes installed sources, rejects stale and does not switch',async()=>{
  const {catalog,add,settings,gate,userApi}=fixture([{id:'existing',name:'Sample',personalOrigin:{key:'test/one/a.js',sha:'b'.repeat(40)}}])
  await add('test/one');await add('test/two');await add('test/stale')
  await catalog.refresh(true)
  assert.equal(catalog.managerView.value.newCount,2)
  await catalog.requestManagerAction('import')
  assert.deepEqual(gate.files.map(f=>f.key),['test/two/a.js','test/stale/a.js'])
  assert.deepEqual(userApi.list.map(f=>f.personalOrigin.key),['test/one/a.js','test/two/a.js'])
  assert.equal(userApi.list[0].personalOrigin.sha,'b'.repeat(40))
  assert.equal(settings['common.apiSource'],'')
  assert.equal(catalog.autoPlan.value,null)
})
test('manager: stale row cannot be auditioned after catalog changes',async()=>{
  const {catalog,add,events}=fixture()
  await add('test/one')
  await catalog.refresh(true)
  const row=catalog.managerView.value.rows[0]
  catalog.files.value[0].sha='c'.repeat(40)
  await catalog.requestManagerAction('trial',row)
  assert.equal(catalog.note.value,labels.auto_expired)
  assert.equal(catalog.review.value,null)
  assert.deepEqual(events.map(row=>row[0]),['tree'])
})
test('manager: manual playback proof still has its own dedicated consent-and-save button',async()=>{
  assert.match(component('SourceAudition'),/data-batch-confirm @click="commitBatch"/)
  assert.match(component('SourceAudition'),/await dialog.confirm/)
  assert.doesNotMatch(component('PrivateCatalog'),/commitBatch\(\)|manager_import_confirm|manager_import_consent/)
  const {catalog,events}=fixture()
  catalog.batchRef.value={commitBatch:async()=>{throw Error('must not commit playback proof')}}
  catalog.batchCount.value=1
  await catalog.importChecked()
  assert.deepEqual(events,[])
})
test('manager: no click-through when the current job is writing or the path editor is open',async()=>{
  const {catalog,add,events}=fixture()
  await add('test/one')
  await catalog.refresh(true)
  catalog.saving.value=true
  await catalog.requestManagerAction('import')
  catalog.saving.value=false
  catalog.edit()
  await catalog.importChecked()
  assert.equal(catalog.autoPlan.value,null)
  assert.equal(events.length,1)
})
test('manager: translations and native dialog are present in every UI language',()=>{
  const html=component('UserApiModal')
  assert.match(html,/panel.showModal\(\)/)
  assert.match(html,/data-manager-installed/)
  assert.match(html,/data-manager-candidates/)
  for(const name of ['zh-cn','zh-tw','en-us','ko-kr']){
    const strings=JSON.parse(read('lang/'+name+'.json'))
    for(const [,key] of (html+component('PrivateCatalog')).matchAll(/'(manager_[\w]+)'/g))assert.ok(strings[key],name+':'+key)
  }
})
