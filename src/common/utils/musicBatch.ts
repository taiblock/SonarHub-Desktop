// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
// Index one contiguous batch, never the long-lived list: reordering or
// replacing a playlist must not leave stale positions in memory.
export const musicBatchLookup = (list: LX.Music.MusicInfo[], count: number) => {
  const find = (id: string) => list.findIndex(row => row.id == id)
  if (count < 8 || list.length < 64) return find

  const positions = new Map<string, number>()
  for (let i = 0; i < list.length; i++) {
    const id = list[i].id
    // Some pre-v2 imports have numeric IDs. Preserve their loose equality.
    if (typeof id != 'string') return find
    if (!positions.has(id)) positions.set(id, i)
  }
  return (id: string) => typeof id == 'string' ? (positions.get(id) ?? -1) : find(id)
}
