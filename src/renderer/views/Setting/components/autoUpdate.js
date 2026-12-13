// The only automatic path: approved immutable catalog snapshot -> actual decode in main -> one write.
// The renderer never constructs a test song, grants a proof or switches the active source.
async function runAutoUpdate({ ticket, approved, files, priority, signal, inspect, send, onRow, onCommit, now = () => performance.now() }) {
  if (approved !== true || !Array.isArray(files) || !files.length) throw Error('CONSENT')
  const pending = []
  const snapshot = files.map(item => ({ ...item }))
  const keyOf = item => JSON.stringify([item.key, item.sha])
  const rank = new Map((priority ?? []).map((key, i) => [key, i]))
  snapshot.sort((a, b) => (rank.get(keyOf(a)) ?? rank.size) - (rank.get(keyOf(b)) ?? rank.size))
  const active = () => { if (signal.aborted) throw Error('CANCELLED') }
  active()
  const start = now()
  const group = await send('open', {
    ticket,
    approved,
    files: snapshot.map(f => ({ origin: f.key, revision: f.sha, id: f.id, previous: f.previous })),
  })
  active()
  if (!group?.ok || group.count !== snapshot.length || !Number.isFinite(group.expires)) throw Error(group?.code ?? 'UNVERIFIED')
  let deadline = start + group.expires
  let budget = 32_000_000
  let paused = ''
  let done = 0
  let positive = 0
  const passed = new Set()
  const row = (file, code, provider = '', ms = 0) => {
    if (code === 'PASS') {
      positive++
      passed.add(file.key)
    }
    if (code === 'DEFERRED' || code === 'BUDGET' || code === 'RATE') pending.push(keyOf(file))
    if (code !== 'RUNNING') done++
    onRow({ key: file.key, code, provider, ms, done, positive, count: snapshot.length })
  }
  for (const file of snapshot) {
    active()
    if (deadline - now() < 33000) paused = 'DEFERRED'
    if (paused) { row(file, paused); continue }
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > budget) { row(file, 'BUDGET'); continue }
    budget -= file.size
    row(file, 'RUNNING')
    try {
      const { script } = await inspect(file, { signal, exact: true })
      active()
      const t = now()
      const reply = await send('test', { ticket, origin: file.key, revision: file.sha, script })
      active()
      if (!reply?.ok) throw Error(reply?.code ?? 'UNVERIFIED')
      if (reply.origin !== file.key || reply.revision !== file.sha || !Number.isFinite(reply.expires) ||
          !Number.isSafeInteger(reply.ms) || reply.ms < 500 || !group.providers?.includes(reply.provider)) throw Error('STALE')
      deadline = Math.min(deadline, t + reply.expires)
      row(file, 'PASS', reply.provider, reply.ms)
    } catch (err) {
      active()
      if (['STALE', 'CANCELLED', 'BUSY', 'ACTIVE_SOURCE'].includes(err.message)) throw err
      if (err.message === 'RATE') paused = 'RATE'
      row(file, err.message || 'UNVERIFIED')
    }
  }
  active()
  if (now() >= deadline) throw Error('STALE')
  onCommit()
  const result = await send('commit', { ticket })
  if (!result?.ok || !Array.isArray(result.added) || !Array.isArray(result.updated) ||
      !Array.isArray(result.skipped) || !Array.isArray(result.apiList)) throw Error(result?.code ?? 'DISK')
  const consumed = new Set()
  for (const item of [...result.added, ...result.updated, ...result.skipped]) {
    if (!passed.has(item.origin) || consumed.has(item.origin) ||
       !snapshot.some(f => f.key === item.origin && f.sha === item.revision)) throw Error('STALE')
    consumed.add(item.origin)
    if (item.code) onRow({ key: item.origin, code: item.code, done, positive, count: snapshot.length })
  }
  if (consumed.size !== passed.size) throw Error('STALE')
  return { ...result, pending }
}
module.exports = { runAutoUpdate }
