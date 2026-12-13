import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import ts from 'typescript'

const source = readFileSync(new URL('../../src/renderer/views/Setting/components/sourceImport.ts', import.meta.url), 'utf8')
const ix = { exports: {} }
const transpiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
new Function('require', 'module', 'exports', transpiled)(createRequire(new URL('../../src/renderer/views/Setting/components/sourceImport.ts', import.meta.url)), ix, ix.exports)
const { parseSourceImportUrl, getSourceScriptText, downloadSourceScript, MAX_IMPORT_BYTES } = ix.exports
const fixture = Buffer.from('/*\n * @name QA 纯文本\n */\nvoid 0;\n')

test('HTTPS direct URLs only and accepts only UTF-8 source format', () => {
  assert.equal(parseSourceImportUrl(' https://sample.invalid/a.js ').hostname, 'sample.invalid')
  for (const value of ['http://sample.invalid/a.js', 'file:///a.js', 'https://user:pass@sample.invalid/a.js', 'https://sample.invalid/#a', 'https://localhost/a.js', 'https://127.0.0.1/a.js', 'https://host.local/a.js', 'https://[::1]/a.js', 'not a URL']) {
    assert.throws(() => parseSourceImportUrl(value))
  }
  assert.equal(getSourceScriptText(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), fixture])), fixture.toString())
  for (const value of [Buffer.from('<html>Not a script</html>'), Buffer.from([0xff]), Buffer.concat([fixture, Buffer.of(0)]), Buffer.alloc(MAX_IMPORT_BYTES + 1)]) {
    assert.throws(() => getSourceScriptText(value))
  }
})

function transport(status, headers, data, aborted = false) {
  return (url, opt, cb) => {
    const req = new EventEmitter()
    req.destroy = err => { if (err) req.emit('error', err); req.emit('close') }
    queueMicrotask(() => {
      if (opt.signal.aborted) return req.destroy(Error('cancelled'))
      const response = new EventEmitter()
      Object.assign(response, { statusCode: status, headers, destroy() { this.destroyed = true } })
      cb(response)
      for (const chunk of data) {
        if (response.destroyed) break
        response.emit('data', chunk)
      }
      if (!response.destroyed) response.emit(aborted ? 'aborted' : 'end')
      req.emit('close')
    })
    return req
  }
}

test('network import rejects redirects, HTTP errors, oversized and truncated responses', async () => {
  const url = parseSourceImportUrl('https://sample.invalid/script.js')
  const sig = new AbortController().signal
  assert.equal(await downloadSourceScript(url, sig, transport(200, {}, [fixture.subarray(0, 9), fixture.subarray(9)])), fixture.toString())
  await assert.rejects(downloadSourceScript(url, sig, transport(302, { location: 'http://fallback.invalid' }, [])), /302/)
  await assert.rejects(downloadSourceScript(url, sig, transport(404, {}, [fixture])), /404/)
  await assert.rejects(downloadSourceScript(url, sig, transport(200, { 'content-length': MAX_IMPORT_BYTES + 1 }, [])), /SOURCE_SIZE/)
  await assert.rejects(downloadSourceScript(url, sig, transport(200, {}, [Buffer.alloc(MAX_IMPORT_BYTES), Buffer.of(1)])), /SOURCE_SIZE/)
  await assert.rejects(downloadSourceScript(url, sig, transport(200, {}, [fixture], true)), /INCOMPLETE/)
  const cancelled = new AbortController()
  cancelled.abort()
  await assert.rejects(downloadSourceScript(url, cancelled.signal, transport(200, {}, [fixture])), /cancelled/)
})

test('personal settings preserve explicit local and HTTPS import, neither preselected nor activated on removal', () => {
  const read = file => readFileSync(new URL('../../' + file,import.meta.url),'utf8')
  const settings = read('src/common/defaultSetting.ts')
  const panel = read('src/renderer/views/Setting/components/SettingSource.vue')
  const modal = read('src/renderer/views/Setting/components/UserApiModal.vue')
  const form = read('src/renderer/views/Setting/components/UserApiOnlineImportModal.vue')
  assert.match(settings, /'common\.apiSource': ''/)
  assert.match(form, /url: ''/)
  assert.match(panel, /data-source-import-local/)
  assert.match(panel, /data-source-import-online/)
  assert.match(panel, /<private-catalog/)
  assert.match(settings, /'common\.sourceRepos': ''/)
  assert.match(settings, /'common\.sourceRepoAuto': false/)
  assert.match(modal, /await removeUserApi\(\[api\.id\]\)/)
  assert.match(modal, /updateSetting\(\{ 'common\.apiSource': '' \}\)/)
  assert.doesNotMatch(modal, /userApi\.list\[0\]/)
  assert.match(read('src/renderer/utils/musicSdk/api-source-info.ts'), /> = \[\]/)
})
