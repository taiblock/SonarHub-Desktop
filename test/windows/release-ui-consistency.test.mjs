import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = p => readFileSync(new URL('../../src/renderer/' + p, import.meta.url), 'utf8')
test('main rail uses real navigation links with a single page-state source', () => {
  const s = read('components/layout/Aside/NavBar.vue')
  assert.match(s, /<nav\b/)
  assert.match(s, /<a\b[^>]*:aria-current="\$route.meta.name == item.name \? 'page' : undefined"/s)
  assert.doesNotMatch(s, /role="(?:toolbar|tab)"/)
})
test('built-in and custom lists share native selection buttons; current custom id is not the default id', () => {
  const s = read('views/List/MyList/index.vue')
  for (const id of ['defaultList', 'loveList', 'item']) {
    const tag = s.match(new RegExp('<button[^>]+@click="handleListToggle\\(' + id + '\\.id[^"]*\\)"[^>]*>', 's'))?.[0]
    assert.ok(tag, id)
    assert.ok(tag.includes(':aria-current="' + id + ".id == listId ? 'true' : undefined" + '"'), id)
  }
})
test('leaderboard keeps one activation method and scrolls the actual current button', () => {
  const s = read('views/Leaderboard/BoardList/index.vue')
  assert.match(s, /<button[^>]+:aria-current="item.id == boardId \? 'true' : undefined"[^>]+@click="handleToggleList\(item.id\)"/s)
  assert.match(s, /querySelector\('\[aria-current="true"\]'\)/)
  assert.doesNotMatch(s, /role="tab(?:list)?"/)
})
test('count and duration metrics share fixed-width digits without altering the text font', () => {
  assert.match(read('assets/styles/layout.less'), /\.mixin-tabular-readout\(\)\s*\{\s*font-variant-numeric: tabular-nums;/)
  for (const p of ['views/List/MyList/index.vue','views/Leaderboard/BoardList/index.vue','views/songList/List/components/SongList.vue','components/layout/PlayBar/index.vue','views/History/index.vue','views/LocalMusic/index.vue']) assert.match(read(p), /\.mixin-tabular-readout\(\);/, p)
})
