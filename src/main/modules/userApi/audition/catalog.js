// Public recording only. No embedded audio, provider credentials, account state or listening history.
// Kevin MacLeod — Monkeys Spinning Monkeys, ISRC USUAN1400011 (125 s), CC BY 4.0.
// https://incompetech.com/music/royalty-free/?isrc=USUAN1400011
// https://creativecommons.org/licenses/by/4.0/
const { pinnedRequest } = require('./network')
const title = 'Monkeys Spinning Monkeys'
const singer = 'Kevin MacLeod'
const query = encodeURIComponent(title + ' ' + singer)
const urls = Object.freeze({
  wy: 'https://music.163.com/api/v3/song/detail?c=%5B%7B%22id%22%3A403711640%7D%5D',
  kg: 'https://songsearch.kugou.com/song_search_v2?keyword=' + query + '&pagesize=5&page=1',
  tx: 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp?w=' + query + '&p=1&n=5&format=json',
})
function single(rows, matches) {
  if (!Array.isArray(rows)) return null
  const found = rows.filter(row => row && matches(row))
  return found.length === 1 ? found[0] : null
}
const restricted = (item) => !item || ['isrc', 'ISRC'].some(key => item[key] != null && (typeof item[key] !== 'string' || item[key].replaceAll('-', '').toUpperCase() !== 'USUAN1400011')) ||
  ['expired', 'rightsExpired', 'blocked', 'restricted', 'regionBlocked', 'regionRestricted', 'vipOnly', 'requiresLogin', 'unavailable', 'removed', 'isPaid', 'isVip', 'offShelf', 'isOffline', 'copyrightRestricted'].some(k => item[k] != null && item[k] !== false && item[k] !== 0) ||
  ['available', 'playable', 'canPlay', 'hasCopyright'].some(k => item[k] != null && item[k] !== true && item[k] !== 1)
const track = (source, songmid, albumId, albumName = title, extra = {}) => ({
  provider: source,
  quality: '128k',
  track: { source, songmid, name: title, singer, albumId, albumName, interval: '02:05', types: [{ type: '128k', ...(extra.hash ? { hash: extra.hash } : {}) }], ...extra },
})
// Strictly pin independent artist, recording and album identifiers, duration, quality and public-play flags.
// The recording's license does not replace the service's access controls. Unknown or paid data is not a pass.
function sampleFor(provider, result) {
  if (restricted(result)) return null
  switch (provider) {
    case 'wy': {
      const song = single(result.songs, s => s.id === 403711640)
      const p = single(result.privileges, s => s.id === 403711640)
      const rate = single(p?.chargeInfoList, item => item.rate === 128000)
      if (result.code !== 200 || restricted(song) || restricted(p) || restricted(rate) || restricted(song.l) || restricted(song.al) || restricted(p.freeTrialPrivilege) ||
          song.name !== title || song.ar?.length !== 1 || song.ar[0]?.name !== singer || song.ar[0]?.id !== 37952 ||
          song.al?.id !== 34497174 || song.al.name !== title || song.dt !== 125074 || song.st !== 0 ||
          song.l?.br !== 128003 || song.l.size !== 2002068 || ![0, 8].includes(song.fee) || p.fee !== song.fee ||
          p.payed !== 0 || p.code !== 0 || p.st !== 0 || p.cp !== 1 || p.cs !== false || p.preSell !== false ||
          !Number.isInteger(p.pl) || p.pl < 128000 || !Number.isInteger(p.fl) || p.fl < 128000 ||
          p.freeTrialPrivilege?.cannotListenReason !== null || p.freeTrialPrivilege.listenType !== null ||
          rate.chargeType !== 0 || rate.chargeMessage !== null) return null
      return track(provider, song.id, song.al.id)
    }
    case 'kg': {
      const song = single(result?.data?.lists, s => s.Audioid === 3391043)
      if (result.status !== 1 || restricted(result.data) || restricted(song) || song.OriSongName !== title || song.Suffix !== '' ||
          song.SingerName !== singer || song.Singers?.length !== 1 || song.Singers[0]?.id !== 216056 || song.Singers[0]?.name !== singer ||
          song.SingerId?.length !== 1 || song.SingerId[0] !== 216056 || song.Duration !== 125 || song.MixSongID !== '491406846' ||
          song.AlbumID !== '69565311' || song.AlbumName !== 'Over The Moon' || song.FileHash !== '0B64E0147A53CD212BE0A387B9EAFB26' ||
          song.FileSize !== 2002300 || song.Bitrate !== 128 || song.Privilege !== 0 || song.AlbumPrivilege !== 0 ||
          song.PayType !== 0 || song.Price !== 0 || song.isPrepublish !== 0 || song.ShowingFlag !== 0) return null
      return track(provider, song.Audioid, song.AlbumID, song.AlbumName, { hash: song.FileHash, albumAudioId: song.MixSongID })
    }
    case 'tx': {
      const song = single(result?.data?.song?.list, s => s.songmid === '000l6b9v0OZO45')
      if (result.code !== 0 || restricted(result.data) || restricted(result.data.song) || restricted(song) || restricted(song.pay) ||
          song.songname !== title || song.singer?.length !== 1 || song.singer[0]?.id !== 716416 || song.singer[0]?.name !== singer ||
          song.singer[0]?.mid !== '00022PKF3f0vwl' || song.interval !== 125 || song.size128 !== 2002740 ||
          song.strMediaMid !== '000Gbe844TurQm' || song.media_mid !== song.strMediaMid || song.songid !== 109996034 ||
          song.albummid !== '002uLUW71TFHK2' || song.albumname !== title || song.pay.payalbum !== 0 || song.pay.payplay !== 0 ||
          song.stream !== 1 || song.newStatus !== 2 || song.type !== 0) return null
      return track(provider, song.songmid, song.albummid, title, { songId: song.songid, albumMid: song.albummid, strMediaMid: song.strMediaMid })
    }
    default: return null
  }
}
async function loadSamples(signal, read = pinnedRequest) {
  if (signal.aborted) throw Error('CANCELLED')
  const matches = await Promise.all(Object.entries(urls).map(async([source, url]) => {
    try {
      const bytes = await read(url, 'metadata', signal)
      if (bytes.length > 192 * 1024) return null
      return sampleFor(source, JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    } catch { return null }
  }))
  if (signal.aborted) throw Error('CANCELLED')
  return matches.filter(Boolean)
}
module.exports = { sampleFor, loadSamples, urls }
