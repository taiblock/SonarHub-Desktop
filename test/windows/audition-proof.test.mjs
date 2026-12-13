import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { sample, transport, resolve, wave } = require('./audition-fixture.cjs')
const { createGate, normalize, positive, errorCode } = require('../../src/main/modules/userApi/audition/guard.js')
const { validateURL, publicAddress, pinnedRequest, recognizesAudio } = require('../../src/main/modules/userApi/audition/network.js')
const { withoutSourceSettings } = require('../../src/renderer/views/Setting/components/sourceBackup.js')
const { createSourceCache } = require('../../src/renderer/utils/activeSourceCache.js')
const yes = { duration: 0.55, frames: 4096, windows: 4, bytes: wave().length }
const base = () => sample('valid')
const owner = {}
test('explicit consent and selection before any work; files and unrelated URLs are never delegated', async () => {
  let invoked = 0
  const gate = createGate(async () => { invoked++; return yes })
  for (const patch of [{ approved: false }, { approved: 1 }, { quality: '' }, { provider: 'local' }, { provider: 'mg' }, { track: { source: 'wy' } }, { script: 'html' }, { revision: 'invalid' }, { script: '/*x*/' }]) {
    await assert.rejects(gate.start(owner, { ...base(), ...patch }))
  }
  assert.equal(invoked, 0)
  const r = normalize(base()).request
  assert.deepEqual([r.action, r.source, r.info.type, r.info.musicInfo.songmid], ['musicUrl', 'wy', '128k', '1234'])
  assert.equal(r.info.musicInfo.img, '')
  assert.equal(r.info.musicInfo.filePath, undefined)
  assert.equal(errorCode(Error('secret path, query or headers')), 'UNVERIFIED')
})
test('no proof for a URL, incomplete observations, nonfinite clocks, or unsupported output', async () => {
  for (const x of [null, 'https://domain.invalid', {}, { ...yes, duration: NaN }, { ...yes, duration: .499 }, { ...yes, frames: 2047 }, { ...yes, windows: 3 }, { ...yes, bytes: 32 }]) {
    assert.equal(Boolean(positive(x)), false)
    await assert.rejects(createGate(async () => x).start(owner, base()), /UNVERIFIED/)
  }
})
test('single-use, owner bound, scope and version bound', async () => {
  const gate = createGate(async () => yes)
  const x = base()
  const response = await gate.start(owner, x)
  const req = { ...x, ...response }
  assert.throws(() => gate.consume({}, req, false), /STALE/)
  assert.deepEqual(gate.consume(owner, req, false), { id: '', script: x.script })
  assert.throws(() => gate.consume(owner, req, false), /STALE/)
  const changes = [{ origin: 'other' }, { revision: 'b'.repeat(40) }, { ticket: 'changed-ticket-99999' }, { script: x.script + '\n' }, { id: 'existing' }, { provider: 'kw', track: { source: 'kw', songmid: '1234' } }, { quality: 'flac' }, { track: { ...x.track, songmid: '5678' } }]
  for (const change of changes) {
    const payload = { ...x, ...await gate.start(owner, x), ...change }
    assert.throws(() => gate.consume(owner, payload, false), /STALE/)
  }
})
test('update requires same proved target, expiring tokens never restore', async () => {
  let ms = 0
  const gate = createGate(async () => yes, { now: () => ms, expires: 30 })
  const x = { ...base(), id: 'existing' }
  const response = await gate.start(owner, x)
  ms += 30
  assert.throws(() => gate.consume(owner, { ...x, ...response }, true), /STALE/)
  const y = { ...x, ...await gate.start(owner, x) }
  assert.throws(() => gate.consume(owner, y, false), /STALE/)
  const z = { ...x, ...await gate.start(owner, x) }
  assert.equal(gate.consume(owner, z, true).id, 'existing')
})
test('lost focus or new selection cancels a pending request; timeout cannot leave a token', async () => {
  const stall = () => new Promise(() => {})
  const gate = createGate(stall, { deadline: 10 })
  const pending = gate.start(owner, base())
  gate.cancel(owner, base().ticket)
  await assert.rejects(pending, /CANCELLED/)
  await assert.rejects(gate.start(owner, base()), /TIMEOUT/)
  assert.throws(() => gate.consume(owner, base(), false), /STALE/)
})
test('public HTTPS only, no aliases or partially private DNS pool', async () => {
  for (const x of ['http://foo.example', 'https://user@host.invalid', 'file:///a', 'https://127.0.0.1/a', 'https://[::1]/', 'https://localhost/', 'https://foo.local/', 'https://example.com:99/x', 'https://foo.org/#test', 'https://0x7f000001/']) assert.throws(() => validateURL(x))
  for (const x of ['127.1.2.3', '0.0.0.0', '100.64.1.3', '10.0.0.15', '169.254.169.254', 'fe80::1', '::ffff:127.0.0.1', '2001:db8::1', 'fc00::1', '224.1.1.1', '192.168.0.1']) assert.equal(publicAddress(x), false)
  await assert.rejects(pinnedRequest('https://abc.invalid/audio', 'audio', new AbortController().signal, { resolve: async () => [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.1', family: 4 }], transport: () => { throw Error('any request forbidden') } }), /POLICY/)
})
test('real bytes via bounded, anonymous GET; no 521 / 200 HTML / redirects', async () => {
  const request = k => pinnedRequest('https://sonar-audio-test.invalid/' + k, 'audio', new AbortController().signal, { resolve, transport(url, opts, cb) {
    assert.equal(opts.agent, false)
    assert.equal(opts.rejectUnauthorized, true)
    assert.equal(opts.headers.Range, 'bytes=0-524287')
    assert.ok(!Object.keys(opts.headers).some(h => /cookie|authorization|referer|token/i.test(h)))
    return transport(url, opts, cb)
  } })
  const b = await request('valid')
  assert.deepEqual(b, wave())
  assert.ok(recognizesAudio(b))
  await assert.rejects(request('521'), /HTTP_521/)
  await assert.rejects(request('html'), /NOT_AUDIO/)
  await assert.rejects(request('redirect'), /POLICY/)
})
test('portable backups exclude local source trust and do not modify ordinary settings', () => {
  const local = { 'common.apiSource': 'personal', 'common.sourceRepos': 'personal', 'common.sourceRepoAuto': true, 'common.sourceInstallOrigins': 'private', 'player.volume': .3 }
  assert.deepEqual(withoutSourceSettings(local), { 'player.volume': .3 })
  const incoming = { ...local, 'common.apiSource': 'unexpected', 'player.volume': .7 }
  assert.deepEqual({ ...local, ...withoutSourceSettings(incoming) }, { ...local, 'player.volume': .7 })
})
test('signed URL cache does not transfer old successes across A/B/A, disable, expiration or out-of-order writes', () => {
  let ms = 0
  const c = createSourceCache(() => ms)
  c.select('user_api_a')
  const a = c.current()
  c.save('id','a',a)
  assert.equal(c.get('id'),'a')
  c.select('user_api_b')
  assert.equal(c.get('id'),'')
  c.select('user_api_a')
  c.save('id','stale',a)
  assert.equal(c.get('id'),'')
  c.save('id','fresh',c.current())
  ms += 300000
  assert.equal(c.get('id'),'')
  c.select('')
  c.save('id','bad',c.current())
  assert.equal(c.get('id'),'')
})
