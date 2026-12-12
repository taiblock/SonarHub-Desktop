
'use strict'
const { readFileSync, mkdtempSync, unlinkSync, rmdirSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { test } = require('node:test')
const ts = require('typescript')
const Database = require('better-sqlite3')

const root = path.resolve(__dirname, '../..')
const src = path.resolve(root, 'src')
const BASE = 'src/main/worker/dbService/modules/list/'
const dbPath = path.resolve(src, 'main/worker/dbService/db.ts')
const sources = new Map()

// Run actual SQLite statements/schema and list commands. Only database path/singleton is replaced.
function worker(db) {
  const modules = new Map()
  function get(file) {
    if (file === dbPath) return { getDB: () => db }
    if (modules.has(file)) return modules.get(file).exports
    const key = file
    if (!sources.has(key)) {
      const source = readFileSync(file, 'utf8')
      sources.set(key, ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText)
    }
    const mod = { exports: {} }
    modules.set(file, mod)
    new Function('require', 'exports', 'module', sources.get(key))(name => {
      let modulePath
      if (name.startsWith('@common/')) modulePath = path.resolve(src, name.slice(1))
      else if (name.startsWith('.')) modulePath = path.resolve(path.dirname(file), name)
      else return require(name)
      return get(modulePath + '.ts')
    }, mod.exports, mod)
    return mod.exports
  }
  return { commands: get(path.resolve(root, BASE, 'index.ts')), tables: get(path.resolve(src, 'main/worker/dbService/tables.ts')).default }
}

const song = id => ({ id, name: '曲目'+id, singer: '测试歌手', source: 'kw', interval: '02:18', meta: { quality: '320k', note: 'playlist-fixture' } })
const series = (count, prefix='s') => Array.from({length:count}, (_,n) => song(prefix+n))
const ids = list => list.map(s => s.id)
const total = db => db.prepare('select total_changes() as n').get().n
function seeded(count) {
  const db = new Database(':memory:')
  const { commands, tables } = worker(db)
  db.exec([...tables.values()].join('\n'))
  commands.musicOverwrite('P',series(count))
  return {db, commands}
}

{
  test('置顶操作只写新歌曲和定位两行；重复收藏不写数据库',()=>{
    const {db,commands}=seeded(2000)
    try{
      const n=total(db)
      commands.musicsAdd('P',[song('new'),song('new'),song('s1')],'top')
      assert.equal(total(db)-n,2)
      commands.musicsAdd('P',[song('new'),song('s1')],'top')
      assert.equal(total(db)-n,2)
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')),['new',...ids(series(2000))])
    } finally{db.close()}
  })
  test('连续置顶、置尾、删除、重排，读回的顺序与缓存完全一致',()=>{
    const {db,commands}=seeded(4)
    try{
      commands.musicsAdd('P',[song('a'),song('b')],'top')
      commands.musicsRemove('P',['a','s1'])
      commands.musicsAdd('P',[song('tail')],'bottom')
      commands.musicsAdd('P',[song('c'),song('d')],'top')
      const expected=['c','d','b','s0','s2','s3','tail']
      assert.deepEqual(ids(commands.getListMusics('P')), expected)
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')), expected)
      commands.musicsPositionUpdate('P',0,['tail','c'])
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')), ['tail','c','d','b','s0','s2','s3'])
    } finally{db.close()}
  })
  test('旧库首行缺少排序值时，安全修复排序且仍然置顶',()=>{
    const {db}=seeded(3)
    try{
      db.prepare('delete from my_list_music_info_order where listId=? and musicInfoId=?').run('P','s0')
      const commands=worker(db).commands
      commands.musicsAdd('P',[song('new')],'top')
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')),['new','s0','s1','s2'])
    } finally{db.close()}
  })
  test('empty playlist and legacy tied sort ranks stay deterministic',()=>{
    const {db,commands}=seeded(0)
    try{
      commands.musicsAdd('P',[song('s0'),song('s1')],'top')
      db.prepare('update my_list_music_info_order set "order" = 0 where listId = ?').run('P')
      const c=worker(db).commands
      assert.deepEqual(ids(c.getListMusics('P')),['s0','s1'])
      c.musicsAdd('P',[song('top')],'top')
      c.musicsAdd('P',[song('last')],'bottom')
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')),['top','s0','s1','last'])
    } finally{db.close()}
  })
  test('现格式物理 SQLite 文件重开后，重开后读取新排序',()=>{
    const dir=mkdtempSync(path.join(tmpdir(),'sonar-playlist-fixture-'))
    const file=path.join(dir,'fixture.db')
    let db=new Database(file)
    try{
      const old=worker(db)
      db.exec([...old.tables.values()].join('\n'))
      old.commands.musicOverwrite('P',series(3))
      db.close()
      db=new Database(file)
      worker(db).commands.musicsAdd('P',[song('a'),song('b')],'top')
      db.close()
      db=new Database(file,{fileMustExist:true})
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')),['a','b','s0','s1','s2'])
    } finally{if(db.open)db.close();unlinkSync(file);rmdirSync(dir)}
  })
  test('写入中断则旧歌和缓存不变，解除故障后仍可重试',()=>{
    const {db,commands}=seeded(3)
    try{
      db.exec(`create trigger fixture_failure before insert on my_list_music_info_order when new.musicInfoId='b' begin select raise(ABORT,'fixture_failure'); end;`)
      assert.throws(()=>commands.musicsAdd('P',[song('a'),song('b')],'top'),/fixture_failure/)
      assert.deepEqual(ids(commands.getListMusics('P')),['s0','s1','s2'])
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')),['s0','s1','s2'])
      db.exec('drop trigger fixture_failure')
      commands.musicsAdd('P',[song('a'),song('b')],'top')
      assert.deepEqual(ids(worker(db).commands.getListMusics('P')),['a','b','s0','s1','s2'])
    } finally{db.close()}
  })
}
