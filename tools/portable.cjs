'use strict'
// Build only a local Windows x64 unpacked folder. No remote publication or signing hooks.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const { build, Platform, Arch } = require('electron-builder')
const asar = require('@electron/asar')
const root = path.resolve(__dirname, '..')
assert.equal(process.platform, 'win32')
assert.equal(process.arch, 'x64')
assert.equal(process.cwd(), root)
const pkg = require('../package.json')
const lock = require('../package-lock.json')
const version = require('electron/package.json').version
const electronDist = process.argv[2] ? path.resolve(process.argv[2]) : ''
const md = x => crypto.createHash('sha256').update(x).digest('hex')
assert.equal(path.basename(electronDist), 'electron-v'+version+'-win32-x64.zip', 'Provide a verified Electron Windows distribution archive')
assert.equal(md(fs.readFileSync(electronDist)),require('electron/checksums.json')[path.basename(electronDist)],'Electron checksum mismatch')
assert.equal(version,lock.packages['node_modules/electron'].version)
const projectDir = path.join(root,'release','payload')
const output = path.join(root,'release','target')
assert(!fs.existsSync(path.dirname(projectDir)), 'Move the old release directory aside before continuing.')
const meta = {name:pkg.name,main:pkg.main,author:pkg.author,description:pkg.description,version:pkg.version,license:pkg.license,private:true,dependencies:{}}
function write(f,data) {
  fs.mkdirSync(path.dirname(f),{recursive:true})
  fs.writeFileSync(f,data,{flag:'wx'})
}
function copy(f,out) {
  assert(!fs.lstatSync(f).isSymbolicLink(),f)
  if (fs.statSync(f).isDirectory()) {
    for (const e of fs.readdirSync(f)) copy(path.join(f,e),path.join(out,e))
  } else write(out,fs.readFileSync(f))
}
const inTree = p => path.resolve(root,'node_modules',p)
const notices = path.join(root,'release','notices')
const legalFiles = dir => fs.readdirSync(dir).filter(f=>/^(?:licen[sc]e|copying|notice)(?:[.-].+)?$/i.test(f)&&fs.statSync(path.join(dir,f)).isFile())
const explicit = {
  'font-list':['index.js','libs/core.js','libs/standardize.js','libs/win32'],
  'better-sqlite3':['lib','build/Release/better_sqlite3.node'],
  bufferutil:['index.js','fallback.js','prebuilds/win32-x64'],
  'utf-8-validate':['index.js','fallback.js','prebuilds/win32-x64'],
  'node-gyp-build':['index.js','node-gyp-build.js'],
  'node-addon-api':['index.js'],
  jschardet:['index.js','src','CONTRIBUTORS'],
}
const bundled = JSON.parse(fs.readFileSync('bundle-modules.json','utf8'))
// The distributed browser bundle of svg-baker-runtime embeds these libraries.
for (const name of ['deepmerge','mitt']) {
  const nested='svg-baker-runtime/node_modules/'+name
  bundled.push(fs.existsSync(inTree(nested)) ? nested : name)
}
assert(!bundled.some(n=>n.endsWith('jschardet')),'The LGPL code must stay outside the compiled program.')
const records = []
for (const name of [...new Set([...bundled,...Object.keys(explicit)])].sort()) {
  assert(/^(?:@?[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/.test(name) && !name.includes('..'))
  const mod = inTree(name)
  const info = JSON.parse(fs.readFileSync(path.join(mod,'package.json'),'utf8'))
  const locked = lock.packages['node_modules/'+name]
  assert(locked && locked.version===info.version,'Dependency not pinned: '+name)
  const licenses=legalFiles(mod)
  const slug=name.replaceAll('/','__')+'-'+info.version
  if (!licenses.length && name==='@vue/devtools-api' && info.version==='6.6.4') {
    copy('docs/third-party/vue-devtools-api.txt',path.join(notices,slug,'LICENSE'))
  } else if (!licenses.length && name==='svg-baker-runtime' && info.version==='1.4.7') {
    copy('docs/third-party/svg-baker-runtime.txt',path.join(notices,slug,'LICENSE'))
  } else {
    assert(licenses.length,'No license file: '+name)
    for (const f of licenses) copy(path.join(mod,f),path.join(notices,slug,f))
  }
  records.push([name,info.version,info.license||locked.license,slug])
  if (!Object.hasOwn(explicit,name)) continue
  meta.dependencies[name]=info.version
  const installed = path.join(projectDir,'node_modules',name)
  const fields=['name','version','main','type','license','exports','author','description','dependencies']
  const manifest=Object.fromEntries(fields.filter(key=>Object.hasOwn(info,key)).map(key=>[key,info[key]]))
  write(path.join(installed,'package.json'),JSON.stringify(manifest,null,2)+'\n')
  for (const f of [...explicit[name],...licenses]) copy(path.join(mod,f),path.join(installed,f))
}
write(path.join(notices,'PACKAGES.tsv'),['Name\tVersion\tDeclared license\tNotice directory',...records.map(r=>r.join('\t'))].join('\n')+'\n')
for(const n of ['LICENSE','NOTICE','licenses/license_zh.txt','licenses/license_en.txt','docs/COMPONENTS.md','docs/CHANGES.md','README.md','docs/third-party'])copy(n,path.join(notices,n))
copy('src/renderer/utils/simplify-chinese-main/LICENSE.md',path.join(notices,'simplify-chinese-MIT.txt'))
copy('dist',path.join(projectDir,'dist'))
copy('resources/icons/icon.ico',path.join(projectDir,'resources/icons/icon.ico'))
write(path.join(projectDir,'package.json'),JSON.stringify(meta,null,2)+'\n')
for(const key of Object.keys(process.env)) if(/^(?:CSC_|WIN_CSC_|GH_TOKEN|GITHUB_TOKEN)/i.test(key))delete process.env[key]
process.env.CSC_IDENTITY_AUTO_DISCOVERY='false'
process.env.npm_config_offline='true'
;(async()=>{
  await build({projectDir,targets:Platform.WINDOWS.createTarget(['dir'],Arch.x64),publish:'never',config:{
    appId:'cn.sonarhub.desktop',productName:'sonar-hub',electronVersion:version,electronDist,
    directories:{output,buildResources:'resources'},
    npmRebuild:false,asar:{smartUnpack:false},
    asarUnpack:['**/*.node','**/font-list/libs/win32/*.vbs','**/jschardet/**/*'],
    files:['dist/**/*','node_modules/**/*','package.json'],
    win:{icon:'resources/icons/icon.ico',legalTrademarks:'音枢 Sonar Hub',signExecutable:false},
    extraResources:[{from:notices,to:'licenses'}],publish:null,
  }})
  const app = path.join(output,'win-unpacked')
  const file = path.join(app,'resources','app.asar')
  const paths=asar.listPackage(file).map(f=>f.replaceAll('\\','/').replace(/^\/+/,'')).filter(n=>asar.statFile(file,path.normalize(n)).size!=null)
  for(const fileName of paths){
    assert(/^(?:dist\/|node_modules\/|package\.json$)/.test(fileName),fileName)
    assert(!/(?:\.(?:map|pem|key|pfx|p12|bak|log|mp3|wav|jpe?g|db|sqlite)$|^dist\/theme_images\/)/i.test(fileName),fileName)
    if(fileName.startsWith('dist/'))assert.equal(md(asar.extractFile(file,path.normalize(fileName))),md(fs.readFileSync(path.join(projectDir,fileName))),fileName)
  }
  for(const f of ['jschardet/index.js','jschardet/src/index.js','jschardet/LICENSE','better-sqlite3/build/Release/better_sqlite3.node','bufferutil/prebuilds/win32-x64/bufferutil.node','utf-8-validate/prebuilds/win32-x64/utf-8-validate.node']) {
    const installed=path.join(file+'.unpacked','node_modules',f)
    assert.equal(md(fs.readFileSync(installed)),md(fs.readFileSync(inTree(f))),f)
  }
  const sourceFiles=fs.readdirSync('node_modules/jschardet/src',{recursive:true,withFileTypes:true}).filter(x=>x.isFile())
  for(const f of sourceFiles){
    const rel=path.relative('node_modules/jschardet/src',path.join(f.parentPath,f.name))
    assert.equal(md(fs.readFileSync(path.join(file+'.unpacked','node_modules/jschardet/src',rel))),md(fs.readFileSync(inTree('jschardet/src/'+rel))))
  }
  write(path.join(app,'portable','README.txt'),'这是独立的音枢 Windows 免安装版。请完整解压到可写目录，保留 portable 文件夹。首次运行会在此创建个人配置。请勿将使用后的目录重新分发。\n')
  console.log('LOCAL_PORTABLE_CHECKED',paths.length,'files;',records.length,'packages;',sourceFiles.length,'replaceable LGPL sources')
})().catch(e=>{console.error(e);process.exitCode=1})
