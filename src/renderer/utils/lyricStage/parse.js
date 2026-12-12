// Modified by lx-optimize on 2026-11-24
// P37 歌词舞台：把 lx 的歌词文本解析成「行 + 词」两级时间轴。
//
// lxlrc 的格式（见 utils/musicSdk/wy|tx|kg/lyric.js 的生成处）：
//   [mm:ss.xxx]<0,320>你<320,180>好<500,600>，世界
// 行首是行起始时间，尖括号里是「相对行首的毫秒偏移 + 时长」。
// 纯 lrc 没有词级时间，这里按字符数把整行时长均摊成合成词级时间轴——
// 舞台的逐字动画在只有行级歌词时也能跑，只是节奏是推算的。

const LEADING_TIME = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?]/
const WORD_MARK = /<(\d+),(\d+)>/g

const padMs = (value) => {
  if (!value) return 0
  // 两位按百分之一秒、三位按毫秒（[00:01.23] 与 [00:01.234] 两种写法都出现过）
  return value.length === 2 ? Number(value) * 10 : Number(value.padEnd(3, '0').slice(0, 3))
}

const readLeadingTime = (raw) => {
  const times = []
  let rest = raw
  let match
  while ((match = rest.match(LEADING_TIME))) {
    times.push((Number(match[1]) * 60 + Number(match[2])) * 1000 + padMs(match[3]))
    rest = rest.slice(match[0].length)
  }
  return { times, rest }
}

const splitWordUnits = (text) => {
  // 中日韩按字切，拉丁按「词」切，标点跟住前一个单位（不要出现孤立的标点块）
  const units = []
  const rxp = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]|[A-Za-z0-9'’]+|[^\s]/g
  let match
  while ((match = rxp.exec(text))) units.push(match[0])
  return units.length ? units : [text]
}

const synthesizeWords = (text, start, end) => {
  const units = splitWordUnits(text)
  const span = Math.max(end - start, Math.min(0.12 * units.length, 3))
  const total = units.reduce((sum, unit) => sum + unit.length, 0) || units.length
  let cursor = start
  return units.map((unit) => {
    const duration = span * (unit.length / total)
    const word = { text: unit, start: cursor, end: cursor + duration }
    cursor += duration
    return word
  })
}

const parseWordLine = (text, lineStartMs) => {
  WORD_MARK.lastIndex = 0
  const marks = []
  let match
  while ((match = WORD_MARK.exec(text))) {
    marks.push({
      head: match.index,
      body: WORD_MARK.lastIndex,
      start: Number(match[1]),
      duration: Number(match[2]),
    })
  }
  if (!marks.length) return null

  const words = []
  for (let index = 0; index < marks.length; index++) {
    const mark = marks[index]
    const next = marks[index + 1]
    const content = text.slice(mark.body, next ? next.head : text.length)
    if (!content) continue
    const start = (lineStartMs + mark.start) / 1000
    words.push({
      text: content,
      start,
      end: start + Math.max(mark.duration, 40) / 1000,
    })
  }
  return words.length ? words : null
}

const parseTranslation = (raw) => {
  if (!raw) return []
  const rows = []
  for (const line of raw.split(/\r?\n/)) {
    const { times, rest } = readLeadingTime(line.trim())
    const text = rest.trim()
    if (!times.length || !text) continue
    rows.push({ time: times[0], text })
  }
  return rows
}

const matchTranslation = (rows, timeMs) => {
  if (!rows.length) return ''
  let best = null
  let bestGap = Infinity
  for (const row of rows) {
    const gap = Math.abs(row.time - timeMs)
    if (gap < bestGap) {
      best = row
      bestGap = gap
    }
  }
  // 400ms 内认为是同一行；超出就宁可不显示，别把上一句的翻译贴到这一句
  return best && bestGap <= 400 ? best.text : ''
}

/**
 * @param {{ lrc?: string, lxlrc?: string, tlrc?: string, rlrc?: string, preferWord?: boolean }} source
 * @returns {{ lines: Array<{ start: number, end: number, text: string, words: Array<{ text: string, start: number, end: number }>, translation: string }>, wordLevel: boolean }}
 */
export const parseStageLines = ({ lrc, lxlrc, tlrc, rlrc, preferWord = true } = {}) => {
  const wordSource = preferWord && lxlrc ? lxlrc : ''
  const raw = wordSource || lrc || ''
  if (!raw) return { lines: [], wordLevel: false }

  const translation = parseTranslation(tlrc)
  const roman = parseTranslation(rlrc)

  const parsed = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const { times, rest } = readLeadingTime(trimmed)
    const text = rest.trim()
    if (!times.length || !text) continue
    for (const time of times) {
      parsed.push({ time, text })
    }
  }
  if (!parsed.length) return { lines: [], wordLevel: false }
  parsed.sort((a, b) => a.time - b.time)

  const wordLevel = !!wordSource
  const lines = parsed.map((row, index) => {
    const next = parsed[index + 1]
    const start = row.time / 1000
    // 末行没有下一行可参考：按 5 秒收尾，只影响最后一行的逐字推算速度
    const end = next ? next.time / 1000 : start + 5
    const words = parseWordLine(row.text, row.time) ??
      synthesizeWords(row.text.replace(WORD_MARK, ''), start, end)
    return {
      start,
      end,
      text: row.text.replace(WORD_MARK, ''),
      words,
      translation: matchTranslation(translation, row.time) || (roman.length ? matchTranslation(roman, row.time) : ''),
    }
  })

  return { lines, wordLevel }
}

export const findActiveIndex = (lines, time) => {
  if (!lines.length) return -1
  if (time < lines[0].start) return -1
  let low = 0
  let high = lines.length - 1
  let hit = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (lines[mid].start <= time) {
      hit = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return hit
}
