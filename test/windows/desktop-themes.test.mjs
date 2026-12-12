import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import '../audio/_resolve-ts.mjs'

const { default: migrateSetting, migrateThemeSelection } = await import('../../src/common/utils/migrateSetting.ts')
const json = file => JSON.parse(readFileSync(new URL('../../src/' + file, import.meta.url), 'utf8'))
const themes = json('common/theme/index.json')

test('the five desktop palettes retain stable IDs and have localized names with no wallpaper', () => {
  const ids = ['default_white', 'default_black', 'azure', 'grey', 'black']
  assert.deepEqual(themes.map(t => t.id), ids)
  assert.deepEqual(themes.map(t => t.name), ['默认白', '曜石黑', '雾海蓝', '岩雾灰', '深夜蓝'])
  for (const theme of themes) assert.equal(theme.config.extInfo['--background-image'], 'none')
  for (const locale of ['zh-cn', 'zh-tw', 'en-us', 'ko-kr']) {
    const lang = json('lang/' + locale + '.json')
    assert.equal(Object.hasOwn(lang, 'theme_china_ink'), false)
    const labels = ids.map(id => lang['theme_' + id])
    assert.ok(labels.every(Boolean))
    assert.equal(new Set(labels).size, ids.length)
    if (locale === 'zh-cn') assert.deepEqual(labels, themes.map(t => t.name))
  }
})

test('startup and backup import map only retired IDs and leave the input intact', () => {
  const old = Object.freeze({ version: '2.12.6', 'theme.id': 'china_ink', 'theme.lightId': 'china_ink', 'theme.darkId': 'china_ink' })
  const expected = { version: old.version, 'theme.id': 'default_white', 'theme.lightId': 'default_white', 'theme.darkId': 'black' }
  for (const migrate of [migrateSetting, migrateThemeSelection]) {
    assert.deepEqual(migrate(old), expected)
    assert.deepEqual(migrate(expected), expected)
    for (const id of [...themes.map(t => t.id), 'user_theme_123', 'user_theme_china_ink']) {
      const current = { version: old.version, 'theme.id': id, 'theme.lightId': id, 'theme.darkId': id }
      assert.deepEqual(migrate(current), current)
    }
  }
  assert.deepEqual(migrateThemeSelection({ 'theme.darkId': 'china_ink' }), { 'theme.darkId': 'black' })
  assert.deepEqual(migrateThemeSelection({ 'theme.id': 'user_theme_123', 'theme.lightId': 'china_ink' }), { 'theme.id': 'user_theme_123', 'theme.lightId': 'default_white' })
})
