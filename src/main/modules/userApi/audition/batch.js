// Private edition. Approval covers one immutable set of blobs, one sample and one quality.
// Nothing in this file can select the active provider, alter a queue, or fetch a script.
const { createHash } = require('node:crypto')
const { performance } = require('node:perf_hooks')
const { createGate, cleanTrack } = require('./guard')

const reject = code => { throw Error(code) }
const blobId = source => createHash('sha1').update('blob ' + Buffer.byteLength(source) + '\0').update(source).digest('hex')
const revisionId = source => createHash('sha256').update(source).digest('hex')
const nameKey = s => s.trim().normalize('NFKC').toLowerCase()
const fingerprint = ({ provider, quality, track }) => JSON.stringify([provider, quality, cleanTrack(track, provider, quality)])
function batchCode(err) {
  const code = err?.message
  return /^(HTTP_[45]\d\d|HASH|LIMIT|TIMEOUT|CONSENT|SELECTION|FORMAT|UNSUPPORTED|QUALITY|DECODE|NOT_AUDIO|NETWORK|CANCELLED|UNVERIFIED|POLICY|NO_SOURCE|STALE|SERVER|TRUNCATED|DUPLICATE|BUSY|DISK|EXPIRED)$/.test(code) ? code : 'UNVERIFIED'
}

/** @returns {Array<{ id: string, name: string, version?: string }>} */
const emptyList = () => []
/** @type {(rows: Array<{origin: string, revision: string, name: string, script: string}>, assertFresh: () => void) => Promise<unknown>} */
const noStorage = async() => { throw new Error('DISK') }
function createBatchGate(execute, {
  now = () => performance.now(),
  expires = 300_000,
  review = 90_000,
  deadline = 15_000,
  list = emptyList,
  scope = () => String(),
  save = noStorage,
} = {}) {
  const active = new Map()
  // A batch never extends an individual proof: each expires independently within 90 seconds.
  const proofs = createGate(execute, { now, expires: Math.min(expires, review, 90_000), deadline })
  const inventory = () => JSON.stringify([scope(), list().map(it => [it.id, it.name, it.version, it.personalOrigin?.sha])])
  function dispose(owner, job) {
    if (!job || active.get(owner) !== job) return
    active.delete(owner)
    clearTimeout(job.timer)
    for (const item of job.slots.values()) proofs.cancel(item, null)
    job.slots.clear()
    job.ready = []
  }
  function cancel(owner, ticket) {
    const job = active.get(owner)
    if (job && (!ticket || ticket === job.ticket)) dispose(owner, job)
  }
  function check(owner, job) {
    if (!job || active.get(owner) !== job || now() >= job.until || job.context !== inventory()) {
      dispose(owner, job)
      reject('STALE')
    }
  }
  function state(owner, input, phase) {
    const job = active.get(owner)
    if (!job || job.ticket !== input?.ticket || job.phase !== phase) reject('STALE')
    check(owner, job)
    if (job.running) reject('BUSY')
    return job
  }
  function schedule(owner, job) {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => dispose(owner, job), Math.max(1, job.until - now()))
    job.timer.unref?.()
  }
  function open(owner, input) {
    cancel(owner)
    if (input?.approved !== true) reject('CONSENT')
    const { ticket, files, provider, quality, track } = input
    if (typeof ticket !== 'string' || !/^[\w-]{16,128}$/.test(ticket) || !Array.isArray(files) || !files.length || files.length > 512) reject('SELECTION')
    const slots = new Map()
    for (const file of files) {
      const { origin, revision } = file ?? {}
      if (typeof origin !== 'string' || origin.length > 560 || !/^[\w-]+\/[\w.-]+\/.+\.js$/i.test(origin) ||
          /[\p{Cc}\\\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(origin) || origin.split('/').some(p => !p || p.startsWith('.')) ||
          slots.has(origin) || typeof revision !== 'string' || !/^[a-f0-9]{40}$/.test(revision)) reject('SELECTION')
      slots.set(origin, { origin, revision })
    }
    const selection = { provider, quality, track: cleanTrack(track, provider, quality) }
    const job = {
      ticket,
      selection,
      key: fingerprint(selection),
      phase: 'testing',
      slots,
      running: false,
      seen: new Set(),
      budget: 32_000_000,
      until: now() + expires,
      context: inventory(),
    }
    active.set(owner, job)
    schedule(owner, job)
    return { expires, count: slots.size }
  }
  async function test(owner, input) {
    const job = state(owner, input, 'testing')
    const { origin, revision, script } = input
    const slot = job.slots.get(origin)
    if (!slot || slot.revision !== revision || slot.attempted || input.id || input.track || input.provider || input.quality) reject('STALE')
    slot.attempted = true
    if (typeof script !== 'string' || !script.length || script.length > 9_000_000) reject('FORMAT')
    const bytes = Buffer.byteLength(script)
    if (bytes > 9_000_000 || bytes > job.budget) reject('LIMIT')
    if (blobId(script) !== revision) reject('HASH')
    job.budget -= bytes
    const canonical = script.trimStart()
    const hash = revisionId(canonical)
    if (job.seen.has(hash)) reject('DUPLICATE')
    job.seen.add(hash)
    const label = canonical.slice(0, 16384).split('*/')[0].match(/^\s?\*\s?@name\s(.+)$/m)?.[1]?.trim()
    if (!label || /[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(label)) reject('FORMAT')
    const name = label.length > 24 ? label.slice(0, 24) + '...' : label
    const candidate = { ...job.selection, ticket: job.ticket, approved: true, id: '', origin, revision, script: canonical }
    job.running = true
    try {
      const result = await proofs.start(slot, candidate)
      check(owner, job)
      const until = Math.min(job.until, now() + result.expires)
      slot.data = { candidate, proof: result.proof, name, ms: result.ms, until }
      return { origin, revision, name, ms: result.ms, expires: Math.max(0, until - now()) }
    } finally { job.running = false }
  }
  function finish(owner, input) {
    const job = state(owner, input, 'testing')
    const installed = list()
    const names = new Set(installed.map(api => nameKey(api.name)))
    const entries = []
    const skipped = []
    for (const item of job.slots.values()) {
      if (!item.data) continue
      const { origin, revision } = item
      const { name, proof, ms } = item.data
      let reason
      if (item.data.until <= now()) reason = 'EXPIRED'
      else if (names.has(nameKey(name))) reason = 'DUPLICATE'
      else if (installed.length + entries.length >= 20) reason = 'LIMIT'
      if (reason) {
        proofs.cancel(item, null)
        item.data = null
        skipped.push({ origin, revision, code: reason })
        continue
      }
      names.add(nameKey(name))
      entries.push({ origin, revision, name, proof, ms })
      job.until = Math.min(job.until, item.data.until)
    }
    if (!entries.length) {
      dispose(owner, job)
      return { entries, skipped, expires: 0 }
    }
    job.ready = entries.map(entry => ({ ...entry }))
    job.until = Math.min(job.until, now() + review)
    job.phase = 'review'
    schedule(owner, job)
    return { entries, skipped, expires: Math.max(0, job.until - now()) }
  }
  async function commit(owner, input) {
    const job = state(owner, input, 'review')
    // Seal the entire reviewed set before any await. Wrong or replayed proofs cannot retry a write.
    job.phase = 'committing'
    try {
      if (input.accepted !== true) reject('CONSENT')
      if (fingerprint(input) !== job.key || !Array.isArray(input.entries) || job.ready.length !== input.entries.length) reject('STALE')
      const scripts = job.ready.map(({ origin, revision, name, proof, ms }, i) => {
        const entry = input.entries[i]
        if (!entry || entry.origin !== origin || entry.revision !== revision || entry.name !== name || entry.ms !== ms ||
            entry.proof !== proof || entry.id || entry.script != null) reject('STALE')
        const item = job.slots.get(origin)
        const { script } = proofs.consume(item, { ...item.data.candidate, proof }, false)
        return { origin, revision, name, script }
      })
      check(owner, job)
      return await save(scripts, () => check(owner, job))
    } finally { dispose(owner, job) }
  }
  return { open, test, finish, commit, cancel }
}
module.exports = { createBatchGate, batchCode, blobId }
