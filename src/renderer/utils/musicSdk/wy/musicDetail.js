import { httpFetch } from '../../request'
import { weapi } from './utils/crypto'
import { chartError, responseBody, validId } from './chartResponse'
import { formatPlayTime, sizeFormate } from '../../index'
// Upstream platform adapter; see NOTICE for attribution.

export default {
  getSinger(singers) {
    if (!Array.isArray(singers)) return ''
    return singers.map(singer => singer?.name).filter(name => typeof name === 'string').join('、')
  },
  filterList({ songs, privileges }, ids) {
    if (!Array.isArray(songs) || !Array.isArray(privileges)) return []
    const byId = new Map()
    const permissions = new Map()
    for (const song of songs) {
      if (!validId(song?.id) || typeof (song.pc?.sn ?? song.name) !== 'string') continue
      if (song.pc && [song.pc.sn, song.pc.ar, song.pc.alb].some(value => value != null && typeof value !== 'string')) continue
      if (song.al?.name != null && typeof song.al.name !== 'string') continue
      if (song.al?.picUrl != null && typeof song.al.picUrl !== 'string') continue
      if (song.dt != null && !Number.isFinite(song.dt)) continue
      byId.set(Number(song.id), song)
    }
    for (const row of privileges) {
      if (validId(row?.id)) permissions.set(Number(row.id), row)
    }
    const list = []
    for (const id of ids ?? byId.keys()) {
      const item = byId.get(Number(id))
      const privilege = permissions.get(Number(id))
      if (!item || !privilege || (Number.isFinite(privilege.st) && privilege.st < 0) || privilege.pl === 0) continue
      const types = []
      const _types = {}
      let size

      if (privilege.maxBrLevel == 'hires') {
        size = item.hr ? sizeFormate(item.hr.size) : null
        types.push({ type: 'flac24bit', size })
        _types.flac24bit = {
          size,
        }
      }
      switch (privilege.maxbr) {
        case 999000:
          size = item.sq ? sizeFormate(item.sq.size) : null
          types.push({ type: 'flac', size })
          _types.flac = {
            size,
          }
        case 320000:
          size = item.h ? sizeFormate(item.h.size) : null
          types.push({ type: '320k', size })
          _types['320k'] = {
            size,
          }
        case 192000:
        case 128000:
          size = item.l ? sizeFormate(item.l.size) : null
          types.push({ type: '128k', size })
          _types['128k'] = {
            size,
          }
      }

      types.reverse()

      if (item.pc) {
        list.push({
          singer: item.pc.ar ?? '',
          name: item.pc.sn ?? '',
          albumName: item.pc.alb ?? '',
          albumId: item.al?.id,
          source: 'wy',
          interval: formatPlayTime(item.dt / 1000),
          songmid: item.id,
          img: item.al?.picUrl ?? '',
          lrc: null,
          otherSource: null,
          types,
          _types,
          typeUrl: {},
        })
      } else {
        list.push({
          singer: this.getSinger(item.ar),
          name: item.name ?? '',
          albumName: item.al?.name,
          albumId: item.al?.id,
          source: 'wy',
          interval: formatPlayTime(item.dt / 1000),
          songmid: item.id,
          img: item.al?.picUrl,
          lrc: null,
          otherSource: null,
          types,
          _types,
          typeUrl: {},
        })
      }
    }
    return list
  },
  async getList(ids = [], retryNum = 0) {
    if (retryNum > 2) return Promise.reject(new Error('try max num'))

    const requestObj = httpFetch('https://music.163.com/weapi/v3/song/detail', {
      method: 'post',
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36',
        origin: 'https://music.163.com',
      },
      form: weapi({
        c: '[' + ids.map(id => ('{"id":' + id + '}')).join(',') + ']',
        ids: '[' + ids.join(',') + ']',
      }),
    })
    const body = await responseBody(requestObj.promise)
    if (!Array.isArray(body.songs) || !Array.isArray(body.privileges)) throw chartError()
    return { source: 'wy', list: this.filterList(body, ids) }
  },
}
