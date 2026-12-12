'use strict'
// Sonar Hub Windows: an explicit, local four-entry build. No publish or install scripts.
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
process.env.NODE_ENV = 'production'
const webpack = require('webpack')
const root = path.resolve(__dirname,'..')
assert.equal(process.cwd(),root)
const phases = ['main','renderer','renderer-lyric','renderer-scripts']
const destination = path.join(root,'dist')
assert(!fs.existsSync(destination), 'Use a clean build directory. Move your previous dist aside first.')
const packages = new Set()
function collect(mod) {
  for (const file of [mod.resource,mod.rootModule?.resource,mod.resourceResolveData?.path]) {
    if (!file || !path.isAbsolute(file)) continue
    const asset = path.normalize(file.split('?')[0])
    const parts = asset.split(path.sep+'node_modules'+path.sep)
    if (parts.length < 2) continue
    const prefix = parts.at(-1).split(path.sep)
    const name = prefix.slice(0,prefix[0].startsWith('@') ? 2 : 1).join('/')
    const nested = parts.slice(1,-1).join('/node_modules/').split(path.sep).join('/')
    packages.add(nested ? nested+'/node_modules/'+name : name)
  }
  if (mod.modules) for(const child of mod.modules) collect(child)
}
async function compile(stage) {
  const config = require('../build-config/' + stage + '/webpack.config.prod.js')
  config.devtool = false
  config.parallelism = 3
  config.resolve = {...config.resolve, symlinks:false}
  config.resolveLoader = {...config.resolveLoader, symlinks:false}
  for (const p of config.plugins) if(p.constructor.name === 'ESLintWebpackPlugin') p.options.cache = false
  for (const m of config.optimization?.minimizer || []) if (m?.options?.parallel) m.options.parallel = 1
  const compiler = webpack(config)
  const stats = await new Promise((resolve,reject)=>compiler.run((err,stats)=>err?reject(err):resolve(stats)))
  if (stats.hasErrors() || stats.hasWarnings()) console.log(stats.toString({all:false,errors:true,warnings:true}))
  if (stats.hasErrors()) throw Error('Build failed: '+stage)
  function inspect(compilation) {
    for (const mod of compilation.modules) collect(mod)
    for (const child of compilation.children) inspect(child)
  }
  inspect(stats.compilation)
  await new Promise((resolve,reject)=>compiler.close(err=>err?reject(err):resolve()))
  console.log('Compiled',stage)
}
;(async()=>{
  for (const phase of phases) await compile(phase)
  for (const f of ['main.js','renderer.js','renderer-lyric.js','index.html','lyric.html','user-api-preload.js','userApi/renderer/user-api.html','dbService.worker.js']) assert(fs.statSync(path.join(destination,f)).size>0,f)
  fs.writeFileSync(path.join(root,'bundle-modules.json'), JSON.stringify([...packages].sort(), null, 2)+'\n')
  // Avoid leaking the build machine or paths in webpack's unminified module labels.
  for(const f of fs.readdirSync(destination,{recursive:true})){
    if(!/\.(?:js|css|html)$/i.test(f)) continue
    const contents=fs.readFileSync(path.join(destination,f),'utf8')
    if(contents.includes(root)||contents.includes(fs.realpathSync('node_modules'))) throw Error('Absolute build path leaked into '+f)
  }
  console.log('Bundled package paths:',packages.size)
})().catch(error=>{console.error(error);process.exitCode=1})
