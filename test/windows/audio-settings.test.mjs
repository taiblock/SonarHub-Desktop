import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { latestImpulse } from '../../src/renderer/windows/settings/latestImpulse.ts'
import { EFFECT_RECIPES, EFFECT_SCENES, settingOfEffect, stateFromEffect, stateFromSetting, stateKey } from '../../src/renderer/utils/audio/effects.ts'

const stopped = null
const defer = () => {
  let resolve, reject
  const p = new Promise((r, j) => { resolve = r; reject = j })
  return { p, resolve, reject }
}
function harness() {
  const output = [], errors = [], pending = []
  let active = '', mix = [0.9, 0.5]
  const set = latestImpulse({
    load: name => {
      const d = defer()
      pending.push({ name, ...d })
      return d.p
    },
    getName: () => active,
    gains: () => mix,
    set: (...args) => output.push(args),
    failed: e => errors.push(e),
  })
  return { output, pending, errors, select: name => { active = name; return set(name) }, mix: (...args) => { mix = args } }
}

test('late Hall response cannot bring reverb back after switching to a no-reverb recipe', async () => {
  const h = harness()
  const hall = h.select('hall.wav')
  await h.select('')
  h.pending[0].resolve('HALL')
  await hall
  assert.deepEqual(h.output, [[stopped, 0, 0]])
})
test('late A after B, and late first A after second A, can neither overwrite output nor add another route', async () => {
  const h = harness()
  const a = h.select('a')
  const b = h.select('b')
  h.mix(0.8, 0.3)
  h.pending[1].resolve('B')
  await b
  const last = h.select('a')
  h.pending[0].resolve('OLD A')
  await a
  h.mix(0.7, 0.9)
  h.pending[2].resolve('A')
  await last
  assert.deepEqual(h.output, [['B', 0.8, 0.3], ['A', 0.7, 0.9]])
})
test('active failed impulse clears the old wet output, stale failure is ignored', async () => {
  const h = harness()
  const a = h.select('old')
  const b = h.select('new')
  h.pending[0].reject(new Error('stale'))
  await a
  assert.equal(h.errors.length, 0)
  h.pending[1].reject(new Error('latest'))
  await b
  assert.deepEqual(h.output, [[null, 0, 0]])
  assert.equal(h.errors[0].message, 'latest')
})
test('scenes and listening presets replace previous DSP parameters and restore same state after readback', () => {
  const variants = [...EFFECT_SCENES, ...EFFECT_RECIPES]
  const mutable = new Map()
  // Test consecutive switches across every category, including every saved parameter snapshot.
  for (const previous of variants) for (const next of variants) {
    mutable.clear()
    for (const [key, val] of Object.entries(settingOfEffect(previous))) mutable.set(key, val)
    for (const [key, val] of Object.entries(settingOfEffect(next))) mutable.set(key, val)
    assert.equal(stateKey(stateFromSetting(key => mutable.get(key))), stateKey(stateFromEffect(next)))
  }
})
test('Windows plugin alone owns the impulse adapter; both Android and original shareable DSP hooks stay untouched', () => {
  const require = createRequire(import.meta.url)
  const adapter = require('../../build-config/renderer/windows-impulse-loader.cjs')
  const sharedSource = readFileSync(new URL('../../src/renderer/core/useApp/usePlayer/useSoundEffect.ts', import.meta.url), 'utf8')
  assert.equal(sharedSource.includes('latestImpulse'), false)
  assert.equal(adapter(sharedSource).includes('watch(impulseName, switchImpulse)'), true)
  assert.throws(() => adapter('not a valid hook'))
  const base = readFileSync(new URL('../../build-config/renderer/webpack.config.base.js', import.meta.url), 'utf8')
  assert.equal(base.includes('windows-settings'), false)
  assert.equal(base.includes('windows-impulse-loader'), false)
})
