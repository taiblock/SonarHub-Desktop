// Sonar Hub contributors, 2026-12-12. See NOTICE.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { playerLayoutOptions, resolvePlayerLayout } from '../../src/renderer/utils/playerLayout.ts'

test('layout: preserve legacy choices and use classic for missing or malformed data', () => {
  for (const value of ['classic', 'immersive', 'vinyl']) assert.equal(resolvePlayerLayout(value), value)
  for (const value of ['', null, undefined, [], false, 1, 'Compact', 'constructor', '__proto__']) {
    assert.equal(resolvePlayerLayout(value), 'classic')
  }
})

test('layout: all supported languages have unique names for three choices and clear motion settings', () => {
  for (const locale of ['zh-cn', 'zh-tw', 'ko-kr', 'en-us']) {
    const lang = JSON.parse(readFileSync(new URL('../../src/lang/' + locale + '.json', import.meta.url)))
    const options = playerLayoutOptions(key => lang[key])
    assert.deepEqual(options.map(o => o.value), ['classic', 'vinyl', 'immersive'])
    assert.equal(new Set(options.map(o => o.label)).size, 3)
    for (const option of options) assert.ok(option.label?.trim().length > 1)
    for (const field of ['spin', 'spin_tip']) assert.ok(lang['setting__play_detail_vinyl_' + field]?.length > 4)
  }
})

test('layout: toolbar and settings receive independent selections and translated captions', () => {
  const pick = lang => playerLayoutOptions(key => lang + '/' + key)
  const first = pick('A')
  first[0].value = 'broken'
  first.pop()
  const second = pick('B')
  assert.deepEqual(second.map(o => o.value), ['classic', 'vinyl', 'immersive'])
  assert.equal(second[1].label, 'B/setting__play_detail_layout_vinyl')
})

test('layout: a new profile starts in classic without disc or stage animation', () => {
  const defaults = readFileSync(new URL('../../src/common/defaultSetting.ts', import.meta.url), 'utf8')
  assert.match(defaults, /'playDetail\.layout': 'classic'/)
  assert.match(defaults, /'playDetail\.vinyl\.spin': false/)
  assert.match(defaults, /'playDetail\.stage\.mode': 'off'/)
  assert.match(defaults, /'playDetail\.stage\.fx': 'off'/)
})
