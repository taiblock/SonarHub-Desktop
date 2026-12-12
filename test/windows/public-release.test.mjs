import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { buildImpulse, silentWave } from '../../src/renderer/utils/audio/proceduralImpulse.ts'
const require = createRequire(import.meta.url)
const {RGB_Linear_Shade: shade, RGB_Alpha_Shade: alpha} = require('../../src/common/theme/colorUtils.js')
const read = f => readFileSync(new URL('../../' + f,import.meta.url),'utf8')

test('all configured convolution presets are generated locally, stable, distinct and finite', () => {
  const source = read('src/renderer/utils/audio/effects.ts')
  const names = [...new Set([...source.matchAll(/(?:file|source): '([^']+\.wav)'/g)].map(m=>m[1]))]
  assert.equal(names.length,13)
  for (const sampleRate of [44100,48000]) {
    const context = { sampleRate, createBuffer(num,length,rate){
      assert.equal(num,2)
      assert.equal(rate,sampleRate)
      assert(length>0 && length<3*sampleRate)
      const channels=[new Float32Array(length),new Float32Array(length)]
      return { sampleRate, getChannelData(c){return channels[c]} }
    }}
    const signatures=new Set()
    for(const name of names) {
      const rendered=buildImpulse(context,name)
      const channels = [rendered.getChannelData(0),rendered.getChannelData(1)]
      assert.deepEqual(channels[0],buildImpulse(context,name).getChannelData(0))
      for (const values of channels) {
        assert(values.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
        assert(values.some(x=>Math.abs(x)>.05))
      }
      signatures.add(channels[0].length + ':' + channels[0].indexOf(channels[0].find(x=>x!==0)))
    }
    assert.equal(signatures.size,names.length)
    for (const bad of ['constructor','../file.wav','unlisted.wav','__proto__']) assert.throws(()=>buildImpulse(context,bad))
  }
})

test('Media Session uses two seconds of digital silence, not an embedded media file', () => {
  const wave=silentWave()
  const b=Buffer.from(wave)
  assert.equal(b.toString('ascii',0,4),'RIFF')
  assert.equal(b.toString('ascii',8,12),'WAVE')
  assert.equal(b.readUInt32LE(24),8000)
  assert.equal(b.readUInt32LE(40),32000)
  assert(b.subarray(44).every(v=>v===0))
})

test('the two active color operations support light, dark and alpha themes',()=>{
  assert.equal(shade(-0.1,'rgb(100, 50, 80)'),'rgb(90,45,72)')
  assert.equal(shade(0.2,'rgba(50, 100, 0, 0.5)'),'rgba(91,131,51,0.5)')
  assert.equal(alpha(0.2,'rgb(111, 22, 200)'),'rgba(111, 22, 200, 0.80)')
  assert.equal(alpha(-0.4,'rgba(100, 50, 0, 0.5)'),'rgba(100, 50, 0, 0.70)')
})

test('build and release are local-only explicit actions',()=>{
  const pkg=JSON.parse(read('package.json'))
  assert.equal(pkg.private,true)
  for(const name of Object.keys(pkg.scripts))assert.doesNotMatch(name,/install|publish|prepare|post|prepack/)
  const pack=read('tools/portable.cjs')
  assert.match(pack,/publish:'never'/)
  assert.match(pack,/signExecutable:false/)
})

test('manual updates use the only public release page and do not run automatically',async()=>{
  const markup=read('src/renderer/windows/settings/SettingOther.vue')
  const js=markup.split('<script setup>')[1].split('</script>')[0].replace(/^import .*$/gm,'')
  const calls=[]
  function simulate(openUrl){
    return new Function('ref','openUrl','pkg','useSettingsLabels',js+'; return {openReleasePage,opening,failed,releaseUrl}')(value=>({value}),openUrl,{version:'2.12.6'},()=>({}))
  }
  const page=simulate(async url=>{calls.push(url)})
  assert.deepEqual(calls,[])
  assert.match(markup,/@click="openReleasePage"/)
  assert.match(markup,/data-win-release-address.*\{\{ releaseUrl \}\}/)
  await Promise.all([page.openReleasePage(),page.openReleasePage()])
  assert.deepEqual(calls,['https://github.com/taiblock/SonarHub-Desktop/releases'])
  assert.equal(page.opening.value,false)
  const failed=simulate(async()=>{throw Error('No handler')})
  await failed.openReleasePage()
  assert(failed.failed.value)
  assert.equal(failed.opening.value,false)
  assert.doesNotMatch(read('src/renderer/core/useApp/useInitUserApi.ts'),/openUrl|updateUrl/)
  assert.doesNotMatch(read('src/main/modules/userApi/renderer/preload.js'),/updateUrl/)
  for(const lang of ['zh-cn','zh-tw','en-us','ko-kr']){
    const strings=JSON.parse(read('src/lang/'+lang+'.json'))
    assert(strings.sonar_release_address && strings.sonar_release_action && strings.sonar_release_error)
  }
})
