import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import ts from 'typescript'

const read = f => readFileSync(new URL('../../src/' + f, import.meta.url), 'utf8')
const source = read('renderer/utils/sourceHub.js')
const markup = read('renderer/views/Setting/components/PrivateCatalog.vue')
const module = { exports: {} }
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
new Function('require', 'exports', code)(name => {
  if (name === 'node:crypto') return { createHash }
  assert.equal(name, 'node:https')
  return { get() { throw new Error('Real network disabled') } }
}, module.exports)
const hub = module.exports
const repo = 'fixture-only/no-real-script'
const fixture = Buffer.from('/*\n * @name Offline demo\n * @version 1.2\n */\nthrow Error("Never execute this text");\n')
const blob = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
const entry = (path, bytes = fixture) => ({ path, size: bytes.length, sha: blob(bytes), mode: '100644', type: 'blob' })
const example = { tree: [entry('first/latest.js'), entry('second/alpha.js'), entry('root.js')], truncated: false }
const transport = (data, options = {}) => (url, args, cb) => {
  const req = new EventEmitter()
  req.destroy = () => req.emit('close')
  options.trace?.push({ url, args })
  assert.equal(url.hostname, 'api.github.com')
  assert.equal(url.protocol, 'https:')
  assert.equal(url.port, '')
  assert(!args.headers.Cookie && !args.headers.Authorization)
  if (options.hang) return req
  queueMicrotask(() => {
    const res = Object.assign(new EventEmitter(), { statusCode: options.status || 200, headers: options.headers || {}, destroy() { this.aborted = true } })
    cb(res)
    if (res.aborted) return
    res.emit('data', Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data)))
    if (!res.aborted) res.emit(options.abort ? 'aborted' : 'end')
    req.emit('close')
  })
  return req
}
const opts = arg => ({ transport: transport(example), ...arg })

test('repository input is opt-in, canonical, case-insensitive, deduplicated and capped', () => {
  assert.equal(hub.normalizeRepoPath('https://github.com/' + repo + '.git'), repo)
  assert.equal(hub.normalizeRepoPath('git@github.com:' + repo + '.git'), repo)
  assert.deepEqual(hub.parseRepoList([repo, repo.toUpperCase(), 'https://github.com/' + repo]), [repo])
  assert.deepEqual(hub.parseRepoList(''), [])
  assert.equal(hub.parseRepoList(Array.from({length: 300}, (_,i) => 'a/r' + i)).length, 8)
  for (const value of ['../a', 'x/..', 'a/b/extra', 'a/b?x', 'file:/a', 'http://github.com/a/b', 'https://github.com.attacker.invalid/a/b', 'https://token@github.com/a/b', 'a/b%2f..', 'x/y#k', 'x//b']) {
    assert.equal(hub.normalizeRepoPath(value), '')
    assert.throws(() => hub.repoWebUrl(value))
  }
})
test('catalog refresh reads only GitHub HEAD metadata; tab reopen uses cache, manual refresh invalidates', async() => {
  hub.clearSourceCache(repo)
  const trace = []
  const opts = { transport: transport(example,{ trace }), now: () => 10000 }
  const found = await hub.discoverFiles(repo, opts)
  assert.equal(found.files.length, 3)
  assert.equal(found.files[0].title, 'first')
  assert.equal(trace[0].url.href, 'https://api.github.com/repos/' + repo + '/git/trees/HEAD?recursive=1')
  assert((await hub.discoverFiles(repo, opts)).cached)
  assert.equal(trace.length, 1)
  await hub.discoverFiles(repo, { ...opts, force: true })
  assert.equal(trace.length, 2)
  assert(trace.every(x => x.url.pathname.endsWith('/git/trees/HEAD')))
})
test('reject symbolic links, path tricks, undersized files, oversized entries, stale versions and truncated trees', () => {
  const values = [entry('A/latest.js'), entry('A/old.js'), entry('B.js'), entry('latest.js'), entry('.github/b.js'), entry('vendor/unsafe.js'), entry('a/../unsafe.js'), entry('z\u202ec.js'),
    { ...entry('symlink.js'), mode: '120000' }, { ...entry('too-big.js'), size: hub.FILE_LIMIT + 1 }, { ...entry('empty.js'), size: 0 }]
  assert.deepEqual(hub.parseTree(repo,{tree:values}).files.map(x=>x.path), ['A/latest.js','latest.js','B.js'])
  assert.throws(()=>hub.parseTree(repo,{ ...example, truncated: true }), /TRUNCATED/)
  const large = hub.parseTree(repo,{tree:Array.from({length:130},(_,i)=>entry(i+'.js'))})
  assert.equal(large.files.length,64)
  assert.equal(large.clipped,66)
})
test('file tests pin an exact blob, verify lengths, verify hashes and never execute received bytes', async() => {
  const trace=[]
  const file=hub.parseTree(repo,example).files[0]
  const result = await hub.inspectSource(file, {transport:transport(fixture,{trace})})
  assert.deepEqual(result.info,{name:'Offline demo',version:'1.2'})
  assert.equal(trace[0].url.pathname,'/repos/'+repo+'/git/blobs/'+file.sha)
  assert.equal(trace[0].args.headers.Accept,'application/vnd.github.raw+json')
  await assert.rejects(hub.inspectSource({...file,sha:'0'.repeat(40)},{transport:transport(fixture)}),/HASH/)
  await assert.rejects(hub.inspectSource({...file,size:fixture.length+1},{transport:transport(fixture)}),/INCOMPLETE/)
  const html=Buffer.from('<html>not a source</html>')
  await assert.rejects(hub.inspectSource({...entry('x.js',html),repo},{transport:transport(html)}),/FORMAT/)
})
test('no redirect, no silent fallback, bounded metadata and aborted responses fail closed', async() => {
  for(const [error, t] of [['HTTP',transport(null,{status:302})],['NOT_FOUND',transport(null,{status:404})],['TOO_BIG',transport(example,{headers:{'content-length':'2000001'}})],['INCOMPLETE',transport(example,{abort:true})],['TREE',transport(Buffer.from('<xml/>'))]]){
    hub.clearSourceCache(repo)
    await assert.rejects(hub.discoverFiles(repo,{transport:t}),new RegExp(error))
  }
  const ctl = new AbortController()
  hub.clearSourceCache(repo)
  const job=hub.discoverFiles(repo,{transport:transport(null,{hang:true}),signal:ctl.signal})
  ctl.abort()
  await assert.rejects(job,/CANCELLED/)
  await assert.rejects(hub.discoverFiles(repo,{...opts(),signal:ctl.signal}),/CANCELLED/)
})
test('partial outage reports stale results without background retries; removing a path clears stale cache', async() => {
  hub.clearSourceCache(repo)
  const trace=[]
  await hub.discoverFiles(repo,opts({now:()=>10000}))
  const outage={transport:transport(null,{status:429,trace}),force:true,now:()=>20000}
  assert.equal((await hub.discoverFiles(repo,outage)).error,'RATE')
  assert.equal((await hub.discoverFiles(repo,outage)).error,'RATE')
  assert.equal(trace.length,1)
  hub.clearSourceCache(repo)
  await assert.rejects(hub.discoverFiles(repo,outage),/RATE/)
  assert.equal(trace.length,2)
})
test('inspection queue is capped at two, updates match the installed ID and repository path only',async()=>{
  let count=0,peak=0
  const result=await hub.mapLimited(Array.from({length:10}),999,undefined,async(_,i)=>{
    count++;peak=Math.max(peak,count);await new Promise(r=>setTimeout(r,2));count--;return i
  })
  assert.equal(peak,2);assert.deepEqual(result.map(x=>x.value),Array.from({length:10},(_,i)=>i))
  const ref={id:'local-id',key:repo+'/latest.js',sha:blob(fixture)}
  assert.deepEqual(hub.bindingsFor(JSON.stringify([ref]),[{id:'local-id'}],[repo]),[ref])
  assert.deepEqual(hub.bindingsFor(JSON.stringify([ref]),[{id:'other'}],[repo]),[])
  assert.deepEqual(hub.bindingsFor(JSON.stringify([ref]),[{id:'local-id'}],['different/repo']),[])
})
test('manual confirmation is separated from directory reads, tests and playback',()=>{
  assert.match(markup,/if \(auto && value\) void refresh\(false\)/)
  assert.match(markup,/data-source-action="test" @click="testPage"/)
  assert.match(markup,/data-source-save @click="saveReview"/)
  assert.doesNotMatch(markup.slice(markup.indexOf('    const refresh ='),markup.indexOf('    async function saveReview')),/importUserApi|updateUserApi|updateSetting/)
  assert.doesNotMatch(markup,/'common\.apiSource'\s*:/)
  assert.doesNotMatch(source,/eval\(|new Function|http:\/\//)
  for(const lc of ['zh-cn','zh-tw','en-us','ko-kr']){
    const labels=JSON.parse(read('lang/'+lc+'.json'))
    for(const m of markup.matchAll(/\bt\('([\w_]+)'/g)) if(m[1]!=='private_repo_') assert(labels[m[1]],lc+':'+m[1])
  }
})

test('the main process rejects replacement of active sources and never reloads a replaced script',()=>{
  const text=read('main/modules/userApi/index.ts')
  const fn=text.slice(text.indexOf('export const updateApi'),text.indexOf('export const removeApi'))
  assert.match(fn,/if \(id === userApiId \|\| id === global\.lx\.appSetting\['common\.apiSource'\]\) throw new Error\('ACTIVE_SOURCE'\)/)
  assert.doesNotMatch(fn,/loadApi\(/)
})
