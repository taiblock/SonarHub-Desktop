// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
type FullList = LX.List.MyDefaultListInfoFull | LX.List.MyLoveListInfoFull | LX.List.UserListInfoFull

// Work on detached wrappers. Validate every incoming row before the caller
// commits once. Existing local names and playlist order take precedence.
export const mergePlaylistBackup = (current: FullList[], incoming: FullList[], convert: (songs: LX.Music.MusicInfo[]) => LX.Music.MusicInfo[]) => {
  if (!Array.isArray(incoming) || incoming.length === 0) throw Error('Invalid playlist backup')
  const all = current.map(item => ({ ...item }))
  const index = new Map<string, FullList>()
  const legacy = incoming.some(row => typeof row?.id !== 'string') || all.some(row => typeof row.id !== 'string')
  if (!legacy) {
    for (const row of all) {
      if (!index.has(row.id)) index.set(row.id, row)
    }
  }
  for (const row of incoming) {
    if (row == null || !Array.isArray(row.list) ||
      !((typeof row.id === 'string' && row.id.length > 0) || Number.isFinite(row.id))) {
      throw Error('Invalid playlist record')
    }
    const target = legacy ? all.find(item => item.id == row.id) : index.get(row.id)
    const songs = convert(row.list)
    if (row.list.length && !songs.length) throw Error('Playlist has no valid tracks')
    if (target) {
      target.list = songs
      continue
    }
    const input = row as LX.List.UserListInfoFull
    if (typeof input.name !== 'string') throw Error('Missing playlist name')
    const fresh: LX.List.UserListInfoFull = {
      id: input.id,
      name: input.name,
      list: songs,
      source: input.source,
      sourceListId: input.sourceListId,
      locationUpdateTime: input.locationUpdateTime ?? null,
    }
    all.push(fresh)
    if (!legacy) index.set(fresh.id, fresh)
  }
  return {
    defaultList: all[0].list,
    loveList: all[1].list,
    userList: all.slice(2) as LX.List.UserListInfoFull[],
  }
}
