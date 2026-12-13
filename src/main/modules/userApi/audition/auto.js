// Automatic mode is deliberately separate from the manual proof IPC. The renderer never picks an
// automatic track, submits a proof, replaces an arbitrary ID or receives saved candidate bytes.
const { performance } = require('node:perf_hooks')
const { createHash } = require('node:crypto')
const { normalize, positive } = require('./guard')
const { blobId, batchCode } = require('./batch')
const { loadSamples } = require('./catalog')
const reject = code => { throw Error(code) }
const sha = text => createHash('sha256').update(text).digest('hex')
const hash = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s)
const only = (input, keys) => input && typeof input === 'object' && !Array.isArray(input) &&
  Object.keys(input).length === keys.length && keys.every(k => Object.hasOwn(input, k))
function autoCode(err) {
  return ['NO_SAMPLE', 'ACTIVE_SOURCE', 'UNCHANGED'].includes(err?.message) ? err.message : batchCode(err)
}
function readLegacy(raw) {
  if (typeof raw !== 'string' || raw.length > 42000) return []
  try {
    const links = JSON.parse(raw)
    return Array.isArray(links) ? links.slice(0, 20) : []
  } catch { return [] }
}
function checkedFiles(files, installed, config, current) {
  if (!Array.isArray(files) || !files.length || files.length > 512) reject('SELECTION')
  // Same strict repository normalization as the UI, including existing full URL and SSH-style settings.
  const raw = config['common.sourceRepos']
  const lines = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\r?\n/) : []
  const allowed = []
  for (const text of lines) {
    if (typeof text !== 'string') continue
    const value = text.trim().toLowerCase()
    if (!value || value.length > 512 || /[\s?#\\%]/.test(value)) continue
    const m = /^(?:(?:https:\/\/(?:www\.)?|)github\.com\/|git@github\.com:)?([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/([\w.-]{1,104})\/?$/.exec(value)
    if (!m || m[1].includes('--')) continue
    const repo = m[2].replace(/\.git$/, '')
    const key = m[1] + '/' + repo
    if (!repo || repo.length > 100 || /^\.{1,2}$/.test(repo) || allowed.includes(key)) continue
    allowed.push(key)
    if (allowed.length === 8) break
  }
  const legacy = readLegacy(config['common.sourceInstallOrigins'])
  const slots = new Map()
  const linked = new Map()
  for (const item of installed) {
    const existing = item.personalOrigin ?? legacy.find(row => row?.id === item.id)
    if (!existing?.key || !hash(existing.sha)) continue
    if (linked.has(existing.key)) reject('STALE')
    linked.set(existing.key, { id: item.id, sha: existing.sha, pending: item.personalOrigin?.playbackPending === true })
  }
  for (const row of files) {
    if (!only(row, ['origin', 'revision', 'id', 'previous'])) reject('SELECTION')
    const { origin, revision, id, previous } = row
    if (typeof origin !== 'string' || origin.length > 560 || !/\.js$/i.test(origin) ||
        !allowed.some(repo => origin.startsWith(repo + '/')) || /[\p{Cc}\\\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(origin) ||
        origin.split('/').some(p => !p.trim() || p.startsWith('.')) || slots.has(origin) || !hash(revision)) reject('SELECTION')
    const target = linked.get(origin)
    if (target) {
      if (target.id !== id || target.sha !== previous || !id || !hash(previous)) reject('STALE')
      if (id === current || id === config['common.apiSource']) reject('ACTIVE_SOURCE')
      if (previous === revision && !target.pending) reject('UNCHANGED')
    } else if (id !== '' || previous !== '') reject('STALE')
    slots.set(origin, { origin, revision, id, previous })
  }
  return slots
}
async function bounded(job, ms, operation) {
  const ctl = new AbortController()
  const stop = () => ctl.abort()
  job.ctl.signal.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(stop, ms)
  try {
    if (job.ctl.signal.aborted) reject('CANCELLED')
    return await Promise.race([
      new Promise((resolve, reject) => ctl.signal.addEventListener('abort', () => reject(Error(job.ctl.signal.aborted ? 'CANCELLED' : 'TIMEOUT')), { once: true })),
      operation(ctl.signal),
    ])
  } finally {
    clearTimeout(timer)
    job.ctl.signal.removeEventListener('abort', stop)
    stop()
  }
}
function createAutoGate(execute, { list, settings, active, save, load = loadSamples, now = () => performance.now(), generation = () => 0 }) {
  const jobs = new Map()
  const snapshot = () => {
    const config = settings()
    return sha(JSON.stringify([generation(), active(), config['common.apiSource'], config['common.sourceRepos'],
      config['common.sourceInstallOrigins'], list().map(api => [api.id, api.name, api.version, api.personalOrigin])]))
  }
  function cancel(owner, ticket) {
    const job = jobs.get(owner)
    if (!job || (ticket && ticket !== job.ticket)) return
    jobs.delete(owner)
    job.ctl.abort()
    clearTimeout(job.timer)
    job.slots.clear()
    job.verified.length = 0
  }
  const alive = (owner, job) => {
    if (jobs.get(owner) !== job || job.ctl.signal.aborted) reject('CANCELLED')
    if (job.until <= now() || job.snapshot !== snapshot()) { cancel(owner, job.ticket); reject('STALE') }
  }
  function state(owner, ticket) {
    const job = jobs.get(owner)
    if (!job || job.ticket !== ticket || job.phase !== 'testing') reject('STALE')
    alive(owner, job)
    if (job.running) reject('BUSY')
    return job
  }
  const schedule = (owner, job) => {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => {
      if (jobs.get(owner) === job) cancel(owner, job.ticket)
    }, Math.max(1, job.until - now()))
    job.timer.unref?.()
  }
  async function open(owner, input) {
    cancel(owner)
    if (!only(input, ['approved', 'ticket', 'files']) || input.approved !== true) reject('CONSENT')
    const { ticket, files } = input
    if (typeof ticket !== 'string' || !/^[\w-]{16,128}$/.test(ticket)) reject('SELECTION')
    const slots = checkedFiles(files, list(), settings(), active())
    const job = {
      ticket,
      slots,
      ctl: new AbortController(),
      phase: 'lookup',
      running: false,
      until: now() + 300000,
      snapshot: snapshot(),
      verified: [],
      budget: 32_000_000,
      seen: new Set(),
    }
    jobs.set(owner, job)
    schedule(owner, job)
    try {
      const options = await bounded(job, 8000, signal => load(signal))
      alive(owner, job)
      if (!options?.length) reject('NO_SAMPLE')
      job.options = options
      job.phase = 'testing'
      return { count: slots.size, expires: Math.floor(job.until - now()), providers: options.map(item => item.provider) }
    } catch (err) {
      if (jobs.get(owner) === job) cancel(owner, ticket)
      throw err
    }
  }
  async function test(owner, input) {
    if (!only(input, ['ticket', 'origin', 'revision', 'script'])) reject('SELECTION')
    const job = state(owner, input.ticket)
    const { origin, revision, script } = input
    const slot = job.slots.get(origin)
    if (!slot || revision !== slot.revision || slot.attempted) reject('STALE')
    slot.attempted = true
    if (typeof script !== 'string' || !script.length || script.length > 9_000_000) reject('FORMAT')
    const bytes = Buffer.byteLength(script)
    if (bytes > 9_000_000 || bytes > job.budget) reject('LIMIT')
    job.budget -= bytes
    if (blobId(script) !== revision) reject('HASH')
    const source = script.trimStart()
    const signature = sha(source)
    if (job.seen.has(signature)) reject('DUPLICATE')
    job.seen.add(signature)
    const label = source.slice(0, 16384).split('*/')[0].match(/^\s?\*\s?@name\s(.+)$/m)?.[1]?.trim()
    if (!label || /[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(label)) reject('FORMAT')
    const name = label.length > 24 ? label.slice(0, 24) + '...' : label
    const candidates = job.options.map(option => normalize({
      ...option, ticket: job.ticket, approved: true, origin, revision, id: slot.id, script: source,
    }))
    const started = now()
    job.running = true
    try {
      const result = await bounded(job, 15000, signal => execute({
        ...candidates[0], choices: candidates.map(item => item.request),
      }, signal))
      alive(owner, job)
      if (now() - started >= 15000) reject('TIMEOUT')
      const pick = candidates.find(item => item.request.source === result?.provider)
      if (!pick || !positive(result)) reject('UNVERIFIED')
      // A non-transferable, one-shot capability: only this exact verified candidate retained in main
      // can be committed. Its hash includes the chosen provider, track, quality, ID and revision.
      const until = Math.min(job.until, now() + 90000)
      job.verified.push({
        origin,
        revision,
        name,
        script: source,
        id: slot.id,
        previous: slot.previous,
        provider: result.provider,
        until,
        binding: pick.binding,
      })
      job.until = until
      schedule(owner, job)
      return { origin, revision, provider: result.provider, expires: Math.floor(until - now()), ms: Math.floor(result.duration * 1000) }
    } finally { job.running = false }
  }
  async function commit(owner, input) {
    if (!only(input, ['ticket'])) reject('SELECTION')
    const job = state(owner, input.ticket)
    job.phase = 'committing'
    try {
      const rows = job.verified.map(({ origin, revision, id, previous, name, script, provider, until, binding }) => {
        const option = job.options.find(item => item.provider === provider)
        if (until <= now() || !option ||
            normalize({ ...option, ticket: job.ticket, approved: true, origin, revision, id, script }).binding !== binding) reject('STALE')
        return { origin, revision, name, script, id, previous }
      })
      const fresh = () => alive(owner, job)
      fresh()
      if (!rows.length) return { added: [], updated: [], skipped: [], apiList: list() }
      return await save(rows, fresh)
    } finally {
      if (jobs.get(owner) === job) cancel(owner, job.ticket)
    }
  }
  return { open, test, commit, cancel }
}
module.exports = { createAutoGate, checkedFiles, autoCode }
