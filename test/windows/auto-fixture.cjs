'use strict'
// Offline copies of the public metadata fields; no playback URL, source code or song data.
const catalog = () => ({
  wy: {
    code: 200,
    songs: [{ id: 403711640, name: 'Monkeys Spinning Monkeys', ar: [{ id: 37952, name: 'Kevin MacLeod' }], dt: 125074, al: { id: 34497174, name: 'Monkeys Spinning Monkeys' }, st: 0, fee: 8, l: { br: 128003, size: 2002068 } }],
    privileges: [{ id: 403711640, fee: 8, payed: 0, st: 0, pl: 320000, fl: 320000, cp: 1, cs: false, preSell: false, code: 0, freeTrialPrivilege: { cannotListenReason: null, listenType: null }, chargeInfoList: [{ rate: 128000, chargeType: 0, chargeMessage: null }] }],
  },
  kg: { status: 1, data: { lists: [{
    OriSongName: 'Monkeys Spinning Monkeys', SingerName: 'Kevin MacLeod', SingerId: [216056], Singers: [{ name: 'Kevin MacLeod', id: 216056 }],
    Suffix: '', Duration: 125, Audioid: 3391043, MixSongID: '491406846', AlbumID: '69565311', AlbumName: 'Over The Moon', FileHash: '0B64E0147A53CD212BE0A387B9EAFB26',
    FileSize: 2002300, Privilege: 0, PayType: 0, Price: 0, Bitrate: 128, AlbumPrivilege: 0, ShowingFlag: 0, isPrepublish: 0,
  }] } },
  tx: { code: 0, data: { song: { list: [{
    songname: 'Monkeys Spinning Monkeys', singer: [{ id: 716416, mid: '00022PKF3f0vwl', name: 'Kevin MacLeod' }], songmid: '000l6b9v0OZO45',
    pay: { payalbum: 0, paydownload: 1, payplay: 0 }, interval: 125, size128: 2002740, strMediaMid: '000Gbe844TurQm', media_mid: '000Gbe844TurQm',
    albummid: '002uLUW71TFHK2', albumname: 'Monkeys Spinning Monkeys', songid: 109996034, stream: 1, newStatus: 2, type: 0,
  }] } } },
})
module.exports = { catalog }
