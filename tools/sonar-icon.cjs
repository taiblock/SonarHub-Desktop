// Sonar Hub Windows, 2026-12-13. Generated from the Sonar Hub Android launcher; run node tools/sonar-icon.cjs.
// Material Design Icons "waveform", Pictogrammers and contributors (NOTICE).
// Exact 512-unit outline of U+F147D from the shipped MaterialCommunityIcons.ttf,
// translated to the optical center. Settings uses 21dp on a 34dp, r=10 tile.
const { crc32, deflateSync } = require('node:zlib')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const waveform = [
  [469, -192], [427, -171], [405, -149], [384, -171], [363, -107], [341, -171],
  [320, 0], [299, -171], [277, -128], [256, -171], [235, -85], [213, -171],
  [192, 21], [171, -171], [149, -43], [128, -171], [107, -149], [85, -171],
  [43, -192], [85, -213], [107, -235], [128, -213], [149, -341], [171, -213],
  [192, -405], [213, -213], [235, -299], [256, -213], [277, -256], [299, -213],
  [320, -384], [341, -213], [363, -277], [384, -213], [405, -235], [427, -213],
].map(([x, y]) => [x - 256, y + 192])
const light = ['#364BB5', '#EDF0FF']
const ratio = 21 / 34
function chunk (name, body) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length)
  head.write(name, 4)
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(body, crc32(head.subarray(4))))
  return Buffer.concat([head, body, tail])
}

function render (size, round = false, palette = light, status = false) {
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size)
  head.writeUInt32BE(size, 4)
  head[8] = 8
  head[9] = 6
  const [ink, base] = palette.map(hex => Buffer.from(hex.slice(1), 'hex'))
  const samples = 8
  const stride = 4 * size + 1
  const pixels = Buffer.alloc(size * stride)
  const scale = size * samples * (status ? 1 : ratio) / 512
  const center = size * samples / 2
  const corners = center * (round ? 1 : 20 / 34)
  const flat = center - corners
  const points = waveform.map(([x, y]) => [center + x * scale, center + y * scale])
  for (let row = 0; row < size; row++) {
    const inkCount = new Uint8Array(size)
    const tileCount = new Uint8Array(size)
    for (let sy = 0; sy < samples; sy++) {
      const y = row * samples + sy + 0.5
      const hits = []
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i]
        const [bx, by] = points[(i + 1) % points.length]
        if ((ay > y) !== (by > y)) hits.push(ax + (bx - ax) * (y - ay) / (by - ay))
      }
      hits.sort((a, b) => a - b)
      for (let h = 0; h < hits.length; h += 2) {
        for (let x = Math.ceil(hits[h] - 0.5); x < hits[h + 1] - 0.5; x++) inkCount[Math.floor(x / samples)]++
      }
      if (!status) {
        const dy = Math.max(0, Math.abs(y - center) - flat)
        const inset = Math.round(corners - Math.sqrt(corners * corners - dy * dy))
        for (let x = inset; x < 2 * center - inset; x++) tileCount[Math.floor(x / samples)]++
      }
    }
    for (let col = 0; col < size; col++) {
      const n = inkCount[col]
      const a = status ? n : tileCount[col]
      if (!a) continue
      const offset = row * stride + 1 + col * 4
      for (let c = 0; c < 3; c++) pixels[offset + c] = status ? ink[c] : Math.round((ink[c] * n + base[c] * (a - n)) / a)
      pixels[offset + 3] = Math.round(255 * a / (samples * samples))
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))])
}


function ico (layers) {
  const header = Buffer.alloc(6 + layers.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(layers.length, 4)
  let offset = header.length
  const payload = layers.map(([size, data], i) => {
    assert(size >= 16 && size <= 256 && data.readUInt32BE(16) === size)
    const pos = 6 + i * 16
    header[pos] = header[pos + 1] = size % 256
    header.writeUInt16LE(1, pos + 4)
    header.writeUInt16LE(32, pos + 6)
    header.writeUInt32LE(data.length, pos + 8)
    header.writeUInt32LE(offset, pos + 12)
    offset += data.length
    return data
  })
  return Buffer.concat([header, ...payload])
}
const iconSizes = [16, 20, 24, 28, 32, 36, 40, 48, 56, 60, 64, 72, 80, 96, 120, 128, 144, 160, 192, 256]
const root = path.resolve(__dirname, '..')
function windows (write) {
  const frames = new Map([...iconSizes, 384, 512, 1024].map(s => [s, render(s)]))
  const icons = 'resources/icons/'
  const staticDir = 'src/static/images/'
  for (const n of [16, 32, 48, 64, 128, 256, 512, 1024]) write(icons + n + 'x' + n + '.png', frames.get(n))
  write(icons + 'icon.png', frames.get(1024))
  const exeIcon = ico(iconSizes.map(n => [n, frames.get(n)]))
  write(icons + 'icon.ico', exeIcon)
  write(staticDir + 'sonar-app.png', frames.get(256))
  for (const [stem, color] of [['tray_origin_sonar', null], ['trayTemplate_sonar', '#FFFFFF'], ['tray_black_sonar', '#000000']]) {
    const file = staticDir + 'tray/' + stem
    const tray = n => color ? render(n, false, [color, color], true) : frames.get(n)
    write(file + '.ico', color ? ico(iconSizes.map(n => [n, tray(n)])) : exeIcon)
    for (const [n, suffix] of [[16, ''], [20, '@1.25x'], [24, '@1.5x'], [32, '@2x'], [48, '@3x'], [64, '@4x']]) {
      write(file + suffix + '.png', tray(n))
    }
  }
  write('src/renderer/components/layout/Toolbar/sonarBrand.ts',
    '// Generated from the Android launcher geometry; see NOTICE and tools/sonar-icon.cjs.\n' +
    'export const sonarBrand = {\n' +
    '  tile: ' + "'" + light[1] + "'" + ',\n' +
    '  ink: ' + "'" + light[0] + "'" + ',\n' +
    '  radius: ' + 24 * 10 / 34 + ',\n' +
    '  matrix: ' + "'translate(12 12) scale(" + 24 * ratio / 512 + ")'" + ',\n' +
    '  path: ' + "'M" + waveform.join(' L') + " Z'" + ',\n' +
    '} as const\n')
}
if (require.main === module) {
  assert.equal(require('../package.json').name, 'sonar-hub')
  windows((filename, data) => fs.writeFileSync(path.join(root, filename), data))
}
module.exports = { render, ico, windows, iconSizes }
