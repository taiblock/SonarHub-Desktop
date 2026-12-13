// The renderer never decides that a URL is playable. Only the main process issues a reviewed proof.
async function auditionBatch({ sample, files, priority, signal, inspect, send, onRow, now = () => performance.now() }) {
  if (sample?.approved !== true || !Array.isArray(files) || !files.length) throw Error('CONSENT')
  const { ticket } = sample
  const snapshot = files.map(({ key, sha, path, size, repo }) => ({ key, sha, path, size, repo }))
  const keyOf = file => JSON.stringify([file.key, file.sha])
  // Prefer untested revisions next time, without reordering the live review or reusing its proofs.
  if (priority?.size) {
    const order = new Map(Array.from(priority, (key, index) => [key, index]))
    snapshot.sort((a, b) => (order.get(keyOf(a)) ?? order.size) - (order.get(keyOf(b)) ?? order.size))
  }
  const pending = []
  const active = () => { if (signal.aborted) throw Error('CANCELLED') }
  active()
  const start = now()
  const group = await send('open', { ...sample, files: snapshot.map(({ key, sha }) => ({ origin: key, revision: sha })) })
  active()
  if (!group?.ok || group.count !== snapshot.length || !Number.isFinite(group.expires)) throw Error(group?.code ?? 'UNVERIFIED')
  let deadline = start + group.expires
  let budget = 32_000_000
  let pause = ''
  let positive = 0
  let deferred = 0
  let finished = 0
  const failed = new Map()
  const record = (file, code, ms) => {
    if (code === 'DEFERRED' || code === 'BUDGET') {
      deferred++
      pending.push(keyOf(file))
    }
    if (code !== 'RUNNING') finished++
    if (code === 'PASS') positive++
    else if (code !== 'RUNNING') failed.set(file.key, code)
    onRow({ key: file.key, code, ms, finished, positive, total: snapshot.length })
  }
  for (const file of snapshot) {
    active()
    // Leave time for one 12 s file request + 15 s decoder and user review.
    if (deadline - now() < 42000) pause = 'DEFERRED'
    if (pause) { record(file, pause); continue }
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > budget) { record(file, 'BUDGET'); continue }
    budget -= file.size
    record(file, 'RUNNING')
    try {
      const { script } = await inspect(file, { signal, exact: true })
      active()
      const started = now()
      const result = await send('test', { ticket, origin: file.key, revision: file.sha, script })
      active()
      if (!result?.ok) throw Error(result?.code ?? 'UNVERIFIED')
      if (result.origin !== file.key || result.revision !== file.sha || !Number.isFinite(result.expires) ||
          !Number.isFinite(result.ms) || result.ms < 500) throw Error('UNVERIFIED')
      deadline = Math.min(deadline, started + result.expires)
      record(file, 'PASS', result.ms)
    } catch (err) {
      active()
      if (err.message === 'STALE' || err.message === 'CANCELLED') throw err
      if (err.message === 'RATE') pause = 'RATE'
      record(file, err.message || 'UNVERIFIED')
    }
  }
  active()
  const t = now()
  const review = await send('finish', { ticket })
  active()
  if (!review?.ok || !Array.isArray(review.entries) || !Array.isArray(review.skipped) ||
      !Number.isFinite(review.expires)) throw Error(review?.code ?? 'UNVERIFIED')
  for (const item of review.skipped) {
    failed.set(item.origin, item.code)
    onRow({ key: item.origin, code: item.code, finished, positive, total: snapshot.length })
  }
  const seen = new Set()
  for (const entry of review.entries) {
    if (!snapshot.some(f => f.key === entry.origin && f.sha === entry.revision) || failed.has(entry.origin) ||
        seen.has(entry.origin) || !entry.proof || !entry.name) throw Error('STALE')
    seen.add(entry.origin)
  }
  return {
    entries: review.entries,
    deadline: t + Math.max(0, review.expires - 1000),
    positive,
    deferred,
    attempted: finished - deferred,
    skipped: failed.size,
    pending,
  }
}
module.exports = { auditionBatch }
