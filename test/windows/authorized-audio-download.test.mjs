import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import test from 'node:test'
import Downloader from '../../src/common/utils/download/Downloader.ts'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const root = process.env.SONAR_DOWNLOAD_FIXTURE_DIR
const enabled = !!root
const makeWave = () => {
  const length = 1600
  const b = Buffer.alloc(44 + length * 2)
  b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40)
  for (let i = 0; i < length; i++) b.writeInt16LE(Math.round(1000 * Math.sin(i * Math.PI * 2 * 440 / 8000)), 44 + i * 2)
  return b
}

test('desktop download saves generated audio unchanged and rejects an unavailable track', { skip: !enabled, timeout: 8000 }, async () => {
  const folder = await mkdtemp(join(root, 'download-'))
  const wave = makeWave()
  const service = createServer((req, res) => {
    if (req.url !== '/tone.wav') {
      res.writeHead(404); res.end(); return
    }
    res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': wave.length })
    res.end(wave)
  }).listen(0, '127.0.0.1')
  await once(service, 'listening')
  try {
    const url = 'http://127.0.0.1:' + service.address().port
    const ok = new Downloader(url + '/tone.wav', folder, 'fixture.wav')
    const ended = once(ok, 'completed')
    await ok.start()
    await ended
    assert.equal(sha(await readFile(join(folder, 'fixture.wav'))), sha(wave))
    const missing = new Downloader(url + '/missing.wav', folder, 'missing.wav')
    const rejected = once(missing, 'fail')
    await missing.start()
    assert.equal((await rejected)[0].statusCode, 404)
    await assert.rejects(stat(join(folder, 'missing.wav')), {code:'ENOENT'})
  } finally {
    service.closeAllConnections()
    await new Promise(resolve => service.close(resolve))
  }
})
