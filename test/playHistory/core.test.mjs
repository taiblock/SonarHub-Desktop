import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  appendEntry,
  buildHeatmap,
  computeStats,
  dayKey,
  dedupeRecent,
  levelOf,
  pruneBefore,
  removeById,
  startOfDay,
  toEntry,
} from '../../src/common/playHistory/core.ts'
import { HEATMAP_WEEKS, PLAY_HISTORY_CAP } from '../../src/common/playHistory/types.ts'

/*
 * M1 播放历史与收听统计的判据。
 *
 * 这些函数看着都是「小工具」，但错法都很隐蔽：日期按 UTC 算会让东八区用户在
 * 早上 8 点前看到「今天」是昨天；连续天数口径设成「今天没听就归零」会让用户
 * 早上打开软件看到自己断了；热力图的未来格子画成空格等于谎报「这天没听」。
 * 所以每条判据都拿真实日期算，不靠编译器。
 */

// 固定在 2026-12-03 10:00（周四）。下面所有相对日期都从这里推。
const NOW = new Date(2026, 11, 3, 10, 0, 0).getTime()
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime()
const mk = (id, ts, extra = {}) => ({ id, source: 'kw', name: 'song' + id, singer: 'singer', playedAt: ts, ...extra })

describe('日期口径', () => {
  test('dayKey 用本地时区，不因 UTC 偏移把凌晨算成前一天', () => {
    // 本地 00:30 在 UTC+8 是前一天 16:30。用 toISOString 会得到前一天。
    assert.equal(dayKey(at(2026, 12, 3, 0)), '2026-12-03')
    assert.equal(dayKey(at(2026, 12, 3, 0, 30)), '2026-12-03')
    assert.equal(dayKey(at(2026, 12, 3, 23)), '2026-12-03')
  })

  test('dayKey 补零到两位', () => {
    assert.equal(dayKey(at(2026, 1, 5)), '2026-01-05')
  })

  test('startOfDay 抹掉时分秒', () => {
    const t = startOfDay(at(2026, 12, 3, 23))
    const d = new Date(t)
    assert.equal(d.getHours(), 0)
    assert.equal(d.getMinutes(), 0)
    assert.equal(dayKey(t), '2026-12-03')
  })
})

describe('事件录入', () => {
  test('toEntry 只留必要字段，空的可选字段不写进对象', () => {
    const e = toEntry({
      id: 'a1', source: 'kw', name: '晴天', singer: '周杰伦',
      meta: { songId: 's1', albumName: '叶惠美', picUrl: '' },
    }, NOW)
    assert.deepEqual(Object.keys(e).sort(), ['albumName', 'id', 'name', 'playedAt', 'singer', 'source', 'track'])
    assert.equal(e.pic, undefined, '空封面不应写进历史')
  })

  test('track 保留播放所需字段，但不带 toggleMusicInfo', () => {
    // toggleMusicInfo 是「同一首在别的音源上」，它自己还带 meta 且往往再来一层，
    // 存进历史等于给每条记录挂一棵树，1000 条能撑到几十兆
    const e = toEntry({
      id: 'a1', source: 'kw', name: '晴天', singer: '周杰伦', interval: '04:29',
      meta: {
        songId: 's1',
        albumName: '叶惠美',
        qualitys: [{ type: '128k', size: '3.5M' }],
        toggleMusicInfo: { id: 'x', meta: { toggleMusicInfo: { id: 'y' } } },
      },
    }, NOW)
    assert.equal(e.track.meta.songId, 's1')
    assert.deepEqual(e.track.meta.qualitys, [{ type: '128k', size: '3.5M' }])
    assert.equal('toggleMusicInfo' in e.track.meta, false, '互斥音源信息必须剔除')
    assert.equal(e.track.interval, '04:29')
  })

  test('没有 meta 时不产出 track（老数据或异常调用）', () => {
    const e = toEntry({ id: 'a1', source: 'kw', name: 'x', singer: 'y' }, NOW)
    assert.equal(e.track, undefined)
  })

  test('appendEntry 超出容量时丢最旧的，不是拒收新的', () => {
    let list = []
    for (let i = 0; i < 5; i++) list = appendEntry(list, mk('s' + i, NOW + i), 3)
    assert.equal(list.length, 3)
    assert.deepEqual(list.map(e => e.id), ['s2', 's3', 's4'])
  })

  test('默认容量是 1000', () => {
    assert.equal(PLAY_HISTORY_CAP, 1000)
  })

  test('pruneBefore 按时间截断', () => {
    const list = [mk('a', at(2026, 11, 1)), mk('b', at(2026, 12, 1))]
    assert.deepEqual(pruneBefore(list, at(2026, 11, 15)).map(e => e.id), ['b'])
  })

  test('removeById 删掉该曲全部记录', () => {
    const list = [mk('a', NOW), mk('b', NOW), mk('a', NOW + 1)]
    assert.deepEqual(removeById(list, 'a').map(e => e.id), ['b'])
  })
})

describe('最近播放去重', () => {
  test('同一首只留一行，次数累计，按最后播放时间倒序', () => {
    const list = [
      mk('a', at(2026, 12, 1)),
      mk('b', at(2026, 12, 2)),
      mk('a', at(2026, 12, 3)),
    ]
    const recent = dedupeRecent(list)
    assert.equal(recent.length, 2)
    assert.deepEqual(recent.map(e => [e.id, e.plays]), [['a', 2], ['b', 1]])
  })

  test('后到的记录覆盖展示字段（封面换过要跟着更新）', () => {
    const list = [
      mk('a', at(2026, 12, 1), { pic: 'old.jpg' }),
      mk('a', at(2026, 12, 3), { pic: 'new.jpg' }),
    ]
    assert.equal(dedupeRecent(list)[0].pic, 'new.jpg')
  })

  test('去重后保留最新的 track（重播用的是最新那份音源信息）', () => {
    const list = [
      mk('a', at(2026, 12, 1), { track: { id: 'a', meta: { songId: 'old' } } }),
      mk('a', at(2026, 12, 3), { track: { id: 'a', meta: { songId: 'new' } } }),
    ]
    assert.equal(dedupeRecent(list)[0].track.meta.songId, 'new')
  })

  test('后到的是空封面时不把已有封面清掉', () => {
    const list = [
      mk('a', at(2026, 12, 1), { pic: 'old.jpg' }),
      mk('a', at(2026, 12, 3), { pic: '' }),
    ]
    assert.equal(dedupeRecent(list)[0].pic, 'old.jpg')
  })
})

describe('热力图', () => {
  test('分档边界：0/1-2/3-5/6-10/11+', () => {
    assert.deepEqual([0, 1, 2, 3, 5, 6, 10, 11, 99].map(levelOf), [0, 1, 1, 2, 2, 3, 3, 4, 4])
  })

  test('53 列 × 7 行，最后一列的最后一行是本周六', () => {
    const { weeks } = buildHeatmap([], NOW)
    assert.equal(weeks.length, HEATMAP_WEEKS)
    for (const w of weeks) assert.equal(w.length, 7)
    // 2026-12-03 是周四，本周周日 11-29、周六 12-05
    assert.equal(weeks[52][0].date, '2026-11-29')
    assert.equal(weeks[52][6].date, '2026-12-05')
  })

  test('本周还没到的日子标成 future，不是 0 次', () => {
    const { weeks } = buildHeatmap([], NOW)
    const last = weeks[52]
    assert.equal(last[4].date, '2026-12-03')
    assert.equal(last[4].future, false, '今天是周四，不该算未来')
    assert.equal(last[5].future, true, '周五还没到')
    assert.equal(last[6].future, true, '周六还没到')
  })

  test('按天累计次数，同一天多首合成一格', () => {
    const list = [
      mk('a', at(2026, 12, 2, 9)),
      mk('b', at(2026, 12, 2, 15)),
      mk('c', at(2026, 12, 2, 21)),
    ]
    const { weeks, max } = buildHeatmap(list, NOW)
    const cell = weeks[52].find(c => c.date === '2026-12-02')
    assert.equal(cell.plays, 3)
    assert.equal(cell.level, levelOf(3))
    assert.equal(max, 3)
  })

  test('月份标签打在每月第一列的列首，跨年不断档', () => {
    const { weeks, months } = buildHeatmap([], NOW)
    assert.ok(months.length >= 12, '53 周应该覆盖至少 12 个月份标签')

    // 每个标签列的第一天必须真的落在它标出来的月份里，否则时间轴会整体错位
    for (const m of months) {
      assert.equal(Number(weeks[m.week][0].date.slice(5, 7)), m.month, `第 ${m.week} 列的标签与列首日期不符`)
    }

    // 列首是周日，所以末列（11-29 起）的标签是 11 月 —— 12 月要等下一列才出现，
    // 而下一列已经超出窗口。GitHub 也是这个行为，不是 bug。
    assert.equal(months[months.length - 1].month, 11)

    // 窗口跨越新年，月份序列里要同时出现 12 和 1
    const seen = new Set(months.map(m => m.month))
    assert.ok(seen.has(12) && seen.has(1), '跨年窗口应覆盖 12 月与 1 月')
  })
})

describe('统计', () => {
  test('今天听过：从今天往回数连续天数', () => {
    const list = [mk('a', at(2026, 12, 3)), mk('b', at(2026, 12, 2)), mk('c', at(2026, 12, 1))]
    assert.equal(computeStats(list, NOW).currentStreak, 3)
  })

  test('今天还没听但昨天听了：连续天数不清零', () => {
    // 早上打开软件看到「连续 0 天」是很糟糕的体验，一天还没过完不该判死刑
    const list = [mk('a', at(2026, 12, 2)), mk('b', at(2026, 12, 1))]
    assert.equal(computeStats(list, NOW).currentStreak, 2)
  })

  test('今天和昨天都没听：连续天数归零', () => {
    const list = [mk('a', at(2026, 11, 30)), mk('b', at(2026, 11, 29))]
    assert.equal(computeStats(list, NOW).currentStreak, 0)
  })

  test('中间断一天就不算连续', () => {
    const list = [
      mk('a', at(2026, 12, 3)),
      mk('b', at(2026, 12, 1)), // 12-02 缺
    ]
    assert.equal(computeStats(list, NOW).currentStreak, 1)
  })

  test('最长连续天数独立于当前连续', () => {
    const list = [
      // 11-20 起连 4 天
      mk('a', at(2026, 11, 20)), mk('a', at(2026, 11, 21)),
      mk('a', at(2026, 11, 22)), mk('a', at(2026, 11, 23)),
      // 当前只连 1 天
      mk('b', at(2026, 12, 3)),
    ]
    const s = computeStats(list, NOW)
    assert.equal(s.longestStreak, 4)
    assert.equal(s.currentStreak, 1)
  })

  test('活跃天数按天去重，不按播放次数', () => {
    const list = [mk('a', at(2026, 12, 3, 9)), mk('b', at(2026, 12, 3, 20)), mk('c', at(2026, 12, 2))]
    const s = computeStats(list, NOW)
    assert.equal(s.totalPlays, 3)
    assert.equal(s.activeDays, 2)
  })

  test('时段分布落在本地小时上', () => {
    const list = [mk('a', at(2026, 12, 3, 7)), mk('b', at(2026, 12, 3, 7)), mk('c', at(2026, 12, 3, 22))]
    const s = computeStats(list, NOW)
    assert.equal(s.byHour.length, 24)
    assert.equal(s.byHour[7], 2)
    assert.equal(s.byHour[22], 1)
    assert.equal(s.byHour.reduce((a, b) => a + b, 0), 3)
  })

  test('Top 歌手按次数排，取前 N', () => {
    const list = [
      mk('a', NOW, { singer: '周杰伦' }), mk('b', NOW, { singer: '周杰伦' }),
      mk('c', NOW, { singer: '陈奕迅' }), mk('d', NOW, { singer: '五月天' }),
    ]
    const s = computeStats(list, NOW, 2)
    assert.deepEqual(s.topSingers, [{ name: '周杰伦', plays: 2 }, { name: '陈奕迅', plays: 1 }])
  })

  test('空数据不炸，所有计数为 0', () => {
    const s = computeStats([], NOW)
    assert.deepEqual(
      { total: s.totalPlays, days: s.activeDays, cur: s.currentStreak, longest: s.longestStreak, first: s.firstPlayedAt },
      { total: 0, days: 0, cur: 0, longest: 0, first: 0 },
    )
  })

  test('firstPlayedAt 取窗口内最早一次', () => {
    const list = [mk('a', at(2026, 12, 1)), mk('b', at(2026, 11, 15))]
    assert.equal(computeStats(list, NOW).firstPlayedAt, at(2026, 11, 15))
  })
})
