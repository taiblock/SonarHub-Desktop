'use strict'
// Run only with Electron, in the disposable test profile specified via argv. Synthetic HTTPS fixtures, no remote server.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const electron = require('electron')
const app = electron.app
const out = path.resolve(__dirname, '../../build/audition-smoke')
fs.mkdirSync(out, { recursive: true })
app.setPath('userData', out)
app.commandLine.appendSwitch('mute-audio')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND')
const fixture = require('./audition-fixture.cjs')
const { createGate } = require('../../src/main/modules/userApi/audition/guard')
const { verifyAudio } = require('../../src/main/modules/userApi/audition/sandbox')
const { pinnedRequest } = require('../../src/main/modules/userApi/audition/network')
app.on('window-all-closed', () => {})
const results = []
const file = path.join(out, 'result.json')
const report = r => { results.push(r); fs.writeFileSync(file, JSON.stringify(results, null, 2)) }
const read = (url, mode, signal) => pinnedRequest(url, mode, signal, fixture)
app.whenReady().then(async() => {
  for (const [name, expected] of [
    ['valid', 'OK'], ['metadata', 'OK'], ['521', 'HTTP_521'], ['html', 'NOT_AUDIO'], ['bad', 'DECODE'],
    ['short', 'DECODE'], ['silent', 'DECODE'], ['redirect', 'POLICY'], ['timeout', 'TIMEOUT'], ['unsupported', 'QUALITY'],
  ]) {
    const gate = createGate((param, signal) => verifyAudio(electron, param, signal, read), { deadline: name === 'timeout' ? 1100 : 7500 })
    const params = fixture.sample(name)
    if (name === 'unsupported') params.quality = 'flac'
    let actual
    let ms = 0
    try {
      const outcome = await gate.start(1, params)
      ms = outcome.ms
      const result = gate.consume(1, { ...params, proof: outcome.proof }, false)
      assert.equal(result.script, params.script)
      actual = 'OK'
    } catch (e) { actual = e.message }
    report({ name, expected, actual, ms, remainingWindows: electron.BrowserWindow.getAllWindows().length })
    assert.equal(actual, expected)
    assert.equal(electron.BrowserWindow.getAllWindows().length, 0)
  }
  report({ success: true })
  app.exit(0)
}).catch(e => { report({ success: false, message: e.message.slice(0, 150) }); app.exit(1) })
