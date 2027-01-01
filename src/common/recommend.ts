// Local recommendation: no IO, telemetry, random input, or mutation.
export const BATCH_SIZE = 6
const MAX_OUTPUT = 24
const MAX_HISTORY = 1000
const MAX_FAVORITES = 1800
const DAY = 86_400_000
const SOURCE = new Set(['local', 'kw', 'kg', 'tx', 'wy', 'mg'])

type Track = { id: string, name: string, singer: string, source: string, meta: object }
type Heard = { playedAt: number, track?: Track }
type Reason = 'favorite_replay' | 'artist' | 'replay'
type Choice = { key: string, track: Track, reason: Reason }
type Ranked = Choice & { score: number, artist: string, at: number }
const normal = (s: string) => s.slice(0, 512).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const valid = (t: Track | undefined): t is Track => !!t && typeof t.id === 'string' && !!t.id &&
  typeof t.name === 'string' && !!t.name.trim() && typeof t.singer === 'string' &&
  SOURCE.has(t.source) && !!t.meta && typeof t.meta === 'object' && !Array.isArray(t.meta)
const artistOf = (t: Track) => normal(t.singer)
const keyFor = (t: Track) => JSON.stringify(artistOf(t) ? [normal(t.name), artistOf(t)] : [t.source, t.id])

export const recommendLocal = (history: readonly Heard[], favorites: readonly Track[], now: number): Choice[] => {
  if (!Number.isFinite(now)) return []
  const recent = new Map<string, { track: Track, at: number, count: number, fresh: number }>()
  const singers = new Map<string, number>()
  for (let i = Math.max(0, history.length - MAX_HISTORY); i < history.length; i++) {
    const entry = history[i]
    if (!entry) continue
    const { track, playedAt } = entry
    const age = (now - playedAt) / DAY
    if (!valid(track) || !Number.isFinite(age) || age < 0 || age > 120) continue
    const key = keyFor(track)
    const fresh = 1 / (1 + age / 14)
    const previous = recent.get(key)
    if (previous) {
      previous.count = Math.min(8, previous.count + 1)
      if (playedAt > previous.at) { previous.track = track; previous.at = playedAt; previous.fresh = fresh }
    } else {
      recent.set(key, { track, at: playedAt, count: 1, fresh })
    }
    const artist = artistOf(track)
    if (artist) singers.set(artist, Math.min(8, (singers.get(artist) ?? 0) + fresh))
  }
  if (!recent.size) return []
  const saved = new Map<string, Track>()
  for (const track of favorites.slice(0, MAX_FAVORITES)) {
    if (!valid(track)) continue
    const key = keyFor(track)
    if (!saved.has(key)) saved.set(key, track)
  }
  const pool: Ranked[] = []
  for (const [key, item] of recent) {
    const liked = saved.delete(key)
    pool.push({ key, track: item.track, reason: liked ? 'favorite_replay' : 'replay',
      artist: artistOf(item.track) || key, at: item.at, score: 1 + item.fresh * 2 + Math.log2(item.count) + (liked ? 1.5 : 0) })
  }
  for (const [key, track] of saved) {
    const artist = artistOf(track)
    const strength = singers.get(artist)
    if (!strength) continue
    pool.push({ key, track, reason: 'artist', artist, at: 0, score: 1.5 + Math.min(2, strength / 2) })
  }
  pool.sort((a, b) => b.score - a.score || b.at - a.at || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const out: Choice[] = []
  while (pool.length && out.length < MAX_OUTPUT) {
    const selected = new Set<string>()
    const block: Ranked[] = []
    for (let i = 0; i < pool.length && block.length < BATCH_SIZE;) {
      const item = pool[i]
      if (selected.has(item.artist)) { i++; continue }
      selected.add(item.artist)
      block.push(item)
      pool.splice(i, 1)
    }
    if (block.length < BATCH_SIZE) block.push(...pool.splice(0, BATCH_SIZE - block.length))
    for (const { key, track, reason } of block) out.push({ key, track, reason })
  }
  return out
}
