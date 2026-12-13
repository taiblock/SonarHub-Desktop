// Sonar Hub desktop, 2026-12-13. See NOTICE.
// File-only path. No audition, eval, playback settings mutation or implicit activation.
// The renderer can request visible Git revisions, never submit scripts, URLs, IDs or replacements.
const { performance } = require('node:perf_hooks')
const { createHash } = require('node:crypto')
const fail = reason => { throw Error(reason) }
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
const visible = s => typeof s === 'string' && !!s.trim() && !/[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(s)
const codeOf = error => /^(RATE|HTTP|TIMEOUT|HASH|NOT_FOUND|CANCELLED|TREE|FILE|BUDGET|TRUNCATED|INCOMPLETE|FORMAT|TOO_BIG|STALE|SELECTION|DUPLICATE|LIMIT|DISK|BUSY)$/.test(error?.message) ? error.message : 'NETWORK'

function fileEntry(file, raw) {
  if (typeof raw !== 'string' || raw.length > 9000000) fail('FORMAT')
  const size = Buffer.byteLength(raw)
  if (size !== file.size || size > 9000000) fail('INCOMPLETE')
  if (createHash('sha1').update('blob ' + size + '\0').update(raw).digest('hex') !== file.sha) fail('HASH')
  const script = raw.trimStart()
  const end = script.indexOf('*/')
  if (!script.startsWith('/*') || end < 2 || end > 16384 || script.includes('\0')) fail('FORMAT')
  const header = script.slice(0, end)
  const body = script.slice(end + 2).trimStart()
  if (!body || body[0] === '<' || /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(header)) fail('FORMAT')
  const names = Array.from(header.matchAll(/^\s?\*\s?@name\s(.+)$/gm))
  if (names.length !== 1 || !visible(names[0][1])) fail('FORMAT')
  const name = names[0][1].trim()
  return { origin: file.key, revision: file.sha, name: name.length > 24 ? name.slice(0, 24) + '...' : name, script: raw }
}

function createFileGate({ hub, list, settings, active, generation, save, now = () => performance.now() }) {
  const jobs = new Map()
  const snapshot = () => {
    const config = settings()
    return JSON.stringify([generation(), active(), config['common.apiSource'], config['common.sourceRepos'],
      config['common.sourceInstallOrigins'], list().map(x => [x.id, x.name, x.version, x.personalOrigin])])
  }
  function cancel(owner, ticket) {
    const job = jobs.get(owner)
    if (!job || (ticket != null && job.ticket !== ticket)) return
    jobs.delete(owner)
    clearTimeout(job.timer)
    job.controller.abort()
    job.entries.length = 0
  }
  const check = (owner, job) => {
    if (jobs.get(owner) !== job || job.controller.signal.aborted) fail('CANCELLED')
    if (now() >= job.until) fail('TIMEOUT')
    if (job.before !== snapshot()) fail('STALE')
  }
  async function inspect(owner, input) {
    if (!exact(input, ['ticket', 'files']) || typeof input.ticket !== 'string' || !/^[\w-]{16,128}$/.test(input.ticket) ||
        !Array.isArray(input.files) || !input.files.length || input.files.length > 512) fail('SELECTION')
    if (jobs.has(owner)) fail('BUSY')
    const config = settings()
    const repos = hub.parseRepoList(config['common.sourceRepos'])
    const links = hub.bindingsFor(config['common.sourceInstallOrigins'], list(), repos)
    const targets = new Map()
    const requests = new Set()
    for (const file of input.files) {
      if (!exact(file, ['key', 'sha', 'size']) || !visible(file.key) || file.key.length > 560 ||
          !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 9000000 ||
          typeof file.sha !== 'string' || !/^[a-f0-9]{40}$/.test(file.sha) || targets.has(file.key)) fail('SELECTION')
      const repo = repos.find(repo => file.key.startsWith(repo.toLowerCase() + '/'))
      if (!repo || links.some(link => link.key === file.key)) fail('STALE')
      requests.add(repo)
      targets.set(file.key, { ...file, repo })
    }
    if (list().length >= 20) fail('LIMIT')
    const job = {
      ticket: input.ticket,
      controller: new AbortController(),
      before: snapshot(),
      until: now() + 60000,
      entries: [],
      phase: 'reading',
      timer: null,
    }
    jobs.set(owner, job)
    job.timer = setTimeout(() => { if (jobs.get(owner) === job) cancel(owner, job.ticket) }, 61000)
    job.timer.unref?.()
    const signal = job.controller.signal
    try {
      const names = [...requests]
      const trees = await hub.mapLimited(names, 2, signal, async repo => {
        const tree = await hub.discoverFiles(repo, { force: true, signal })
        if (tree.error || tree.cached) fail(tree.error || 'STALE')
        return tree.files
      })
      check(owner, job)
      const directory = new Map(names.map((repo, i) => [repo, trees[i]]))
      let budget = 32000000
      let limited = false
      const results = await hub.mapLimited([...targets.values()], 2, signal, async item => {
        check(owner, job)
        const tree = directory.get(item.repo)
        if (!tree?.value) fail(tree?.error || 'TREE')
        const file = tree.value.find(x => x.key === item.key)
        if (!file || file.repo !== item.repo || file.sha !== item.sha || file.size !== item.size) fail('STALE')
        if (limited) fail('RATE')
        if (file.size > budget) fail('BUDGET')
        budget -= file.size
        try {
          const { script } = await hub.inspectSource(file, { signal, exact: true })
          check(owner, job)
          return fileEntry(file, script)
        } catch (err) {
          if (err.message === 'RATE') limited = true
          throw err
        }
      })
      check(owner, job)
      const rows = []
      Array.from(targets.values()).forEach((item, i) => {
        const { value, error } = results[i]
        if (value) job.entries.push(value)
        rows.push({ key: item.key, sha: item.sha, code: value ? 'READABLE' : codeOf(Error(error)) })
      })
      job.phase = 'ready'
      return { rows, count: job.entries.length }
    } catch (err) {
      if (jobs.get(owner) === job) cancel(owner, job.ticket)
      throw err
    }
  }
  async function commit(owner, input) {
    if (!exact(input, ['ticket'])) fail('SELECTION')
    const job = jobs.get(owner)
    if (!job || job.ticket !== input.ticket || job.phase !== 'ready') fail('STALE')
    job.phase = 'writing'
    try {
      const fresh = () => check(owner, job)
      fresh()
      if (!job.entries.length) return { added: [], skipped: [], apiList: list() }
      return await save(job.entries, fresh)
    } finally {
      if (jobs.get(owner) === job) cancel(owner, job.ticket)
    }
  }
  return { inspect, commit, cancel }
}
module.exports = { createFileGate, fileEntry, codeOf }
