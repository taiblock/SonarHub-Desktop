// Modified by Sonar Hub contributors, 2026-12-14. See NOTICE.
type Identified = { id: string; source: string }
export const sameSong = <T extends Identified>(a: T, b: T) => a.id === b.id && a.source === b.source
type Result = 'started' | 'partial' | 'empty' | 'unsupported' | 'failed' | 'superseded'
export function createCollectionQueue<T extends Identified>(deps: {
  save: (key: string, songs: T[]) => Promise<void>
  play: (song: T, ordered: boolean, requested: number) => boolean
  active: (key: string) => boolean
  playable: (song: T) => boolean
}) {
  let revision = 0
  let writes = Promise.resolve()
  const isCurrent = (id: number) => id === revision
  async function commit(key: string, songs: T[], id: number, after?: () => boolean) {
    const pending = writes.then(async () => {
      if (!isCurrent(id) || (after && !after())) return false
      await deps.save(key, [...songs])
      return isCurrent(id)
    })
    writes = pending.then(() => undefined, () => undefined)
    return pending
  }
  async function play(key: string, first: () => Promise<T[]>, all: () => Promise<T[]>,
    options: { index?: number; ordered?: boolean } = {}): Promise<Result> {
    const id = ++revision
    try {
      let songs = await first()
      if (!isCurrent(id)) return 'superseded'
      let loadedAll = false
      if (!songs.length) {
        songs = await all()
        if (!isCurrent(id)) return 'superseded'
        loadedAll = true
      }
      if (!songs.length) return 'empty'
      const pick = options.ordered ? songs.find(deps.playable) : songs[options.index ?? 0]
      if (!pick || !deps.playable(pick)) return 'unsupported'
      if (!await commit(key, songs, id)) return 'superseded'
      if (!deps.play(pick, !!options.ordered, id)) return 'failed'
      if (loadedAll) return 'started'
      try {
        const complete = await all()
        if (!isCurrent(id)) return 'superseded'
        // Never replace a working page with an empty or changed collection.
        if (complete.length && complete.some(s => sameSong(s, pick))) {
          if (!await commit(key, complete, id, () => deps.active(key))) return 'superseded'
          return 'started'
        }
        return 'partial'
      } catch {
        return isCurrent(id) ? 'partial' : 'superseded'
      }
    } catch {
      return isCurrent(id) ? 'failed' : 'superseded'
    }
  }
  return { play, cancel: () => { revision++ }, isCurrent }
}
