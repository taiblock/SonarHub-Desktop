'use strict'
// Offline fixtures only; no network or user library. The test source may resolve only this generated tone.
const { EventEmitter } = require('node:events')
const { createHash } = require('node:crypto')
function wave(ms = 1400, silent = false) {
  const rate = 24000
  const n = Math.floor(rate * ms / 1000)
  const b = Buffer.alloc(44 + 2 * n)
  b.write('RIFF'); b.writeUInt32LE(36 + 2 * n, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  if (!silent) for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(5000 * Math.sin(2 * Math.PI * 330 * i / rate)), 44 + i * 2)
  return b
}
const base = 'https://sonar-audio-test.invalid/'
function sample(kind, opts = {}) {
  const script = [
    '/*\n * @name SonarQA-' + kind + '\n * @version 1.0\n */',
    "if (typeof process !== 'undefined' || typeof require !== 'undefined' || typeof document !== 'undefined' || typeof ipcRenderer !== 'undefined') throw Error('Not isolated')",
    "lx.on('request', async ({ source, action, info }) => {",
    "  if (source !== 'wy' || action !== 'musicUrl' || info.type !== '128k' || String(info.musicInfo.songmid) !== '1234') throw Error('wrong pick')",
    "  if (info.musicInfo.filePath || info.musicInfo.img || info.musicInfo._types['320k']) throw Error('extra data')",
    kind === 'timeout' ? '  return new Promise(() => {})' : '',
    kind === 'metadata' ? "  return new Promise((resolve, reject) => lx.request('" + base + "lookup',{method:'GET'},(err, res) => err ? reject(err) : resolve(res.body.track)))" : '',
    "  return '" + base + kind + "'",
    '})',
    "lx.send('inited', { sources: { wy: { type: 'music', actions: ['musicUrl'], qualitys: ['128k'] } } })",
  ].join('\n')
  const revision = createHash('sha1').update('blob ' + Buffer.byteLength(script) + '\0').update(script).digest('hex')
  return {
    approved: true, id: '', script, origin: 'fixture/' + kind, revision,
    ticket: 'audition-fixture-' + kind, provider: 'wy', quality: '128k',
    track: { source: 'wy', songmid: '1234', name: 'Local test tone', filePath: 'redacted', img: 'not included' },
    ...opts,
  }
}
const resolve = async host => {
  if (!['sonar-audio-test.invalid', 'api.github.com'].includes(host)) throw Error('offline fixture only')
  return [{ address: '93.184.216.34', family: 4 }]
}
function transport(url, options, cb) {
  const req = new EventEmitter()
  req.destroy = () => req.emit('close')
  req.setTimeout = () => req
  queueMicrotask(() => {
    if (options.signal?.aborted) { req.emit('error', Error('cancelled')); return }
    const kind = url.pathname.slice(1)
    let statusCode = 200
    let bytes
    let type = 'audio/wav'
    if (url.hostname === 'api.github.com') {
      const entries = ['521', 'html', 'bad', 'valid', 'timeout'].map(k => sample(k))
      if (url.pathname.endsWith('/git/trees/HEAD')) {
        bytes = Buffer.from(JSON.stringify({ tree: entries.map((x, idx) => ({ path: ['521', 'html', 'bad', 'valid', 'timeout'][idx] + '.js', type: 'blob', sha: x.revision, size: Buffer.byteLength(x.script), mode: '100644' })) }))
      } else bytes = Buffer.from(entries.find(x => url.pathname.endsWith(x.revision))?.script ?? '')
    } else if (url.hostname !== 'sonar-audio-test.invalid') { req.emit('error', Error('network disabled')); return } else {
      switch (kind) {
        case 'valid':
        case 'metadata':
          bytes = wave(); statusCode = 206; break
        case 'lookup': bytes = Buffer.from(JSON.stringify({ track: base + 'valid' })); break
        case '521': bytes = wave(); statusCode = 521; break
        case 'html': bytes = Buffer.from('<!doctype html><title>not audio</title>' + 'x'.repeat(100)); break
        case 'bad': bytes = Buffer.concat([Buffer.from('RIFF1234WAVE'), Buffer.alloc(1600)]); break
        case 'short': bytes = wave(120); break
        case 'silent': bytes = wave(1000, true); break
        case 'redirect': bytes = wave(); statusCode = 302; break
        case 'source.js': bytes = Buffer.from(sample('metadata').script); type = 'application/javascript'; break
        default: bytes = Buffer.alloc(0); statusCode = 404
      }
    }
    const headers = { 'content-type': type, 'content-length': String(bytes.length) }
    if (statusCode === 206) headers['content-range'] = 'bytes 0-' + (bytes.length - 1) + '/' + bytes.length
    const resp = Object.assign(new EventEmitter(), { statusCode, headers, destroy() { this.destroyed = true } })
    cb(resp)
    if (!resp.destroyed) resp.emit('data', bytes)
    if (!resp.destroyed) resp.emit('end')
    resp.emit('close')
    req.emit('close')
  })
  return req
}
module.exports = { sample, wave, resolve, transport }
