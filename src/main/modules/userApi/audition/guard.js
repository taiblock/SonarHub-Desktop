// Sonar Hub personal edition. Ephemeral, sender-scoped proof; never persisted or activated.
const { createHash, randomBytes } = require('node:crypto')
const { performance } = require('node:perf_hooks')

const TTL = 90_000
const LIMIT = 15_000
const providers = new Set(['kw', 'kg', 'tx', 'wy', 'mg'])
const qualities = new Set(['128k', '320k', 'flac', 'flac24bit'])
const reject = code => { throw Error(code) }
const digest = text => createHash('sha256').update(text).digest('hex')
const stringId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s)
const printable = (s, n) => typeof s === 'string' && s.length <= n && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(s)
function cleanTrack(track, provider, quality) {
  if (!track || track.source !== provider || !providers.has(provider) || !qualities.has(quality)) reject('SELECTION')
  const validId = value => stringId(value) || (Number.isSafeInteger(value) && value >= 0)
  if (!validId(track.songmid)) reject('SELECTION')
  const clean = { source: provider, songmid: track.songmid, img: '', typeUrl: {} }
  // Never pass signed URLs, alternative providers, local paths or arbitrary metadata into a test worker.
  for (const key of ['name', 'singer', 'albumName', 'interval']) clean[key] = printable(track[key], 200) ? track[key] : ''
  for (const key of ['albumId', 'albumAudioId', 'songId', 'strMediaMid', 'albumMid', 'hash', 'copyrightId']) {
    if (validId(track[key])) clean[key] = track[key]
  }
  const types = Array.isArray(track.types) ? track.types : []
  const supported = types.filter(t => qualities.has(t?.type))
  if (supported.length && !supported.some(t => t.type === quality)) reject('QUALITY')
  const info = supported.find(t => t.type === quality) ?? {}
  const selected = { size: printable(info.size, 20) ? info.size : null }
  if (stringId(info.hash)) selected.hash = info.hash
  clean.types = [{ type: quality, ...selected }]
  clean._types = { [quality]: selected }
  return clean
}
function normalize(input) {
  if (input?.approved !== true) reject('CONSENT')
  const { script, origin, revision, id, ticket, provider, quality, track } = input
  if (!stringId(ticket) || ticket.length < 16 || !printable(origin, 560) || !origin ||
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision) || (id !== '' && !stringId(id))) reject('SELECTION')
  if (typeof script !== 'string' || Buffer.byteLength(script) > 9_000_000 || script.includes('\0') ||
      !script.startsWith('/*') || script.indexOf('*/') < 2 || script.indexOf('*/') > 16_384 ||
      !script.slice(script.indexOf('*/') + 2).trim()) reject('FORMAT')
  const sourceHash = digest(script)
  const info = { type: quality, musicInfo: cleanTrack(track, provider, quality) }
  const request = { action: 'musicUrl', source: provider, info }
  const binding = digest(JSON.stringify([ticket, sourceHash, origin, revision, id, request]))
  return { ticket, binding, script, id, request }
}
function positive(result) {
  return result && Number.isFinite(result.duration) && result.duration >= 0.50 &&
    Number.isSafeInteger(result.frames) && result.frames >= 2048 &&
    Number.isSafeInteger(result.windows) && result.windows >= 4 &&
    Number.isSafeInteger(result.bytes) && result.bytes > 64
}
function errorCode(err) {
  const code = err?.message
  return /^(HTTP_[45]\d\d|LIMIT|TIMEOUT|CONSENT|SELECTION|FORMAT|UNSUPPORTED|QUALITY|DECODE|NOT_AUDIO|NETWORK|CANCELLED|UNVERIFIED|POLICY|NO_SOURCE|STALE|SERVER|TRUNCATED)$/.test(code) ? code : 'UNVERIFIED'
}
function createGate(execute, { now = () => performance.now(), expires = TTL, deadline = LIMIT } = {}) {
  // A GUI owner can have at most one outstanding request or unconsumed token. No test worker is shared.
  const active = new Map()
  const cancel = (owner, ticket) => {
    const item = active.get(owner)
    if (!item || (ticket && ticket !== item.ticket)) return
    active.delete(owner)
    clearTimeout(item.timer)
    item.controller.abort()
  }
  const start = async(owner, input) => {
    cancel(owner)
    const candidate = normalize(input)
    const controller = new AbortController()
    const state = { ticket: candidate.ticket, controller, started: now() }
    active.set(owner, state)
    let expired = false
    state.timer = setTimeout(() => { expired = true; controller.abort() }, deadline)
    try {
      const result = await Promise.race([
        execute(candidate, controller.signal),
        new Promise((resolve, reject) => controller.signal.addEventListener('abort', () => reject(Error('CANCELLED')), { once: true })),
      ])
      clearTimeout(state.timer)
      if (active.get(owner) !== state || controller.signal.aborted) reject('CANCELLED')
      if (now() - state.started >= deadline) reject('TIMEOUT')
      if (!positive(result)) reject('UNVERIFIED')
      state.proof = randomBytes(32).toString('hex')
      state.binding = candidate.binding
      state.until = now() + expires
      state.timer = setTimeout(() => cancel(owner, state.ticket), expires)
      state.timer.unref?.()
      return { proof: state.proof, expires, ms: Math.floor(result.duration * 1000) }
    } catch (err) {
      if (active.get(owner) === state) cancel(owner)
      reject(expired ? 'TIMEOUT' : errorCode(err))
    }
  }
  const consume = (owner, input, isUpdate) => {
    const state = active.get(owner)
    if (!state?.proof || state.ticket !== input?.ticket || input.proof !== state.proof) reject('STALE')
    cancel(owner)
    const checked = normalize(input)
    if (now() >= state.until || state.binding !== checked.binding || !!checked.id !== isUpdate) reject('STALE')
    return { script: checked.script, id: checked.id, ...(isUpdate ? { origin: input.origin, revision: input.revision } : {}) }
  }
  return { start, consume, cancel }
}
module.exports = { createGate, errorCode, cleanTrack, normalize, positive }
