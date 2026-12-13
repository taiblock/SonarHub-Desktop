// Private, stateless and read-only. Never passes session headers, credentials, redirects or raw network errors.
const { lookup } = require('node:dns/promises')
const { BlockList, isIP } = require('node:net')
const { get } = require('node:https')
const denied = new BlockList()
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
]) denied.addSubnet(addr, prefix, 'ipv4')
for (const [addr, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) denied.addSubnet(addr, prefix, 'ipv6')
const reject = code => { throw Error(code) }
const publicAddress = a => {
  const family = isIP(a)
  if (family === 4) return !denied.check(a, 'ipv4')
  return family === 6 && !a.includes('%') && /^[23][a-f\d]{3}:/i.test(a) && !denied.check(a, 'ipv6')
}
function validateURL(raw) {
  if (typeof raw !== 'string' || !/^https:\/\//i.test(raw) || raw.length > 2048 || /[\p{Cc}\s\\#]/u.test(raw)) reject('POLICY')
  let url
  try { url = new URL(raw) } catch { throw Error('POLICY') }
  const host = url.hostname
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
    !host.includes('.') || host.length > 253 || isIP(host) || !host.split('.').every(p => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(p)) ||
    /\.(?:local|lan|localhost|home|internal|arpa|onion)$/i.test(host)) reject('POLICY')
  return url
}
function sourceImportOptions(raw, signal) {
  const url = validateURL(raw)
  return {
    signal,
    agent: false,
    autoSelectFamily: false,
    rejectUnauthorized: true,
    lookup: (host, opts, callback) => {
      if (host !== url.hostname || signal.aborted) { callback(Error('POLICY')); return }
      lookup(host, { all: true, verbatim: true }).then(records => {
        if (signal.aborted || !records.length || records.some(r => !publicAddress(r.address) || isIP(r.address) !== r.family)) { callback(Error('POLICY')); return }
        const result = records.find(r => r.family === 4) || records[0]
        callback(null, result.address, result.family)
      }, () => callback(Error('NETWORK')))
    },
  }
}
async function pinnedRequest(raw, mode, signal, { resolve = lookup, transport = get } = {}) {
  const url = validateURL(raw)
  const audio = mode === 'audio'
  const max = audio ? 524288 : 192 * 1024
  if (signal.aborted) reject('CANCELLED')
  let records
  try { records = await resolve(url.hostname, { all: true, verbatim: true }) } catch { reject('NETWORK') }
  if (signal.aborted) reject('CANCELLED')
  if (!records.length || records.some(r => !publicAddress(r.address) || isIP(r.address) !== r.family)) reject('POLICY')
  const { address, family } = records.find(r => r.family === 4) || records[0]
  const headers = { Accept: audio ? 'audio/*, application/octet-stream' : 'application/json, text/plain, */*', 'Accept-Encoding': 'identity', 'Cache-Control': 'no-store' }
  if (audio) headers.Range = 'bytes=0-' + (max - 1)
  // Force a fresh connection to the already checked address. TLS/SNI and certificate verification keep the original host.
  const options = {
    signal,
    headers,
    agent: false,
    family,
    autoSelectFamily: false,
    rejectUnauthorized: true,
    lookup: (host, opt, callback) => {
      if (host !== url.hostname) { callback(Error('POLICY')); return }
      callback(null, address, family)
    },
  }
  return new Promise((resolve, reject) => {
    let settled = false
    let req
    const finish = (err, value) => {
      if (settled) return
      settled = true
      if (err) reject(Error(err))
      else resolve(value)
    }
    try {
      req = transport(url, options, res => {
        const status = res.statusCode || 0
        const fail = code => { finish(code); res.destroy() }
        if (status !== 200 && (!audio || status !== 206)) {
          fail(status >= 400 && status < 600 ? 'HTTP_' + status : 'POLICY')
          return
        }
        const length = Number(res.headers['content-length'] ?? -1)
        if (!Number.isSafeInteger(length) || length < -1 || length === 0 || (!audio && length > max)) { fail('LIMIT'); return }
        if (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') { fail('UNSUPPORTED'); return }
        let expected = length
        if (status === 206) {
          const m = /^bytes 0-(\d+)\/(\d+|\*)$/i.exec(res.headers['content-range'] ?? '')
          if (!m || !Number.isSafeInteger(+m[1]) || +m[1] >= max || (m[2] !== '*' && +m[2] <= +m[1]) || (length >= 0 && length !== +m[1] + 1)) { fail('TRUNCATED'); return }
          expected = +m[1] + 1
        }
        const chunks = []
        let size = 0
        const end = () => {
          if (size === 0 || (expected >= 0 && size !== Math.min(expected, max))) { fail('TRUNCATED'); return }
          const bytes = Buffer.concat(chunks, size)
          if (audio && !recognizesAudio(bytes)) { fail('NOT_AUDIO'); return }
          finish(null, bytes)
        }
        res.on('data', chunk => {
          if (settled) return
          if (!audio && chunk.length + size > max) { fail('LIMIT'); return }
          const part = chunk.subarray(0, max - size)
          chunks.push(part)
          size += part.length
          if (size === max && audio && status === 200) { end(); res.destroy() }
        })
        res.once('end', end)
        res.once('aborted', () => finish('TRUNCATED'))
        res.once('error', () => finish('NETWORK'))
        res.once('close', () => finish('TRUNCATED'))
      })
      req.once('error', () => finish(signal.aborted ? 'CANCELLED' : 'NETWORK'))
      req.setTimeout?.(5500, () => { finish('TIMEOUT'); req.destroy() })
    } catch { finish('NETWORK') }
  })
}
function recognizesAudio(bytes) {
  if (bytes.length < 64) return false
  const header = bytes.toString('latin1', 0, 12)
  return /^(?:ID3|fLaC|OggS)/.test(header) || (header.startsWith('RIFF') && header.endsWith('WAVE')) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) || header.slice(4, 8) === 'ftyp'
}
module.exports = { pinnedRequest, publicAddress, validateURL, recognizesAudio, sourceImportOptions }
