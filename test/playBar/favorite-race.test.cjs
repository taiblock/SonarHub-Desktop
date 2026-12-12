/** Mount the production PlayBar SFC with Vue. Only host IPC / music store are replaced.
 * Reads the real collect button and its ARIA state; never touches the user's playlists. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { parse } = require('@vue/compiler-sfc')
const Vue = require('vue/dist/vue.cjs.js')
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { resolve, promise } }
const tick = () => new Promise(resolve => setImmediate(resolve))
function harness() {
  const descriptor = parse(readFileSync(resolve(__dirname, '../../src/renderer/components/layout/PlayBar/ControlBtns.vue'), 'utf8')).descriptor
  const listeners = new Map(), reads = [], writes = []
  const musicInfo = Vue.reactive({ id: '' }), playMusicInfo = Vue.reactive({ musicInfo: null })
  const hosts = {
    ...Vue, throttle: f => f, musicInfo, playMusicInfo, loveList: { id: 'love' },
    addListMusics: async (_, songs) => { writes.push(['add', songs[0].id]) },
    removeListMusics: async ({ ids }) => { writes.push(['remove', ids[0]]) },
    checkListExistMusic: (_, id) => { const d = deferred(); reads.push({ id, ...d }); return d.promise },
    appSetting: {}, setShowPlayerDetail() {}, updateSetting() {},
    useI18n: () => s => s, useToggleDesktopLyric: () => ({ toggleDesktopLyric(){}, toggleLockDesktopLyric(){}, toggleLockDesktopLyricHint: "" }), LyricPanel: { render: () => null },
    window: { app_event: { on: (k,f) => listeners.set(k,f), off: k => listeners.delete(k) } },
  }
  const source = descriptor.script.content.replace(/^import .*?$/gm, '').replace('export default', 'return')
  const mod = new Function(...Object.keys(hosts), source)(...Object.values(hosts))
  mod.render = Vue.compile(descriptor.template.content)
  const node = (type, text = '') => ({ type, text, props: {}, style: {}, children: [], parent: null })
  const detach = n => { if (n.parent) { const list = n.parent.children; list.splice(list.indexOf(n),1); n.parent = null } }
  const renderer = Vue.createRenderer({
    createElement: node, createText: s => node('#text', s), createComment: s => node('#comment', s),
    setText: (n,s) => { n.text = s }, setElementText: (n,s) => { n.text = s; n.children = [] },
    parentNode: n => n.parent, nextSibling: n => n.parent?.children[n.parent.children.indexOf(n)+1] || null,
    patchProp: (n,k,prev,v) => { n.props[k] = v }, remove: detach,
    insert: (n,p,anchor) => { detach(n); const i = p.children.indexOf(anchor); if (i < 0) p.children.push(n); else p.children.splice(i,0,n); n.parent = p },
    insertStaticContent: (html,parent,anchor) => { const n=node('#static',html); n.parent=parent;parent.children.push(n);return [n,n] },
  })
  const app = renderer.createApp(mod)
  app.config.globalProperties.$style = new Proxy({}, { get: (_, k) => String(k) })
  app.config.globalProperties.$t = s => s
  app.config.warnHandler = () => {}
  for (const name of ['common-player-queue','common-list-add-modal','common-volume-bar']) app.component(name,{render:()=>null})
  const container=node('root');app.mount(container)
  const find = n => n.props['data-p19'] === 'tool-collect' ? n : n.children.map(find).find(Boolean)
  const btn=find(container);assert.ok(btn,'real collect button is mounted')
  return { app, reads, writes, btn, set: id => { musicInfo.id=id;playMusicInfo.musicInfo=id?{id}:null }, listeners }
}
test('late previous song must not toggle new heart', async () => {
  const h=harness();try {
    h.set('A');h.set('B');await tick()
    h.reads[1].resolve(false); await tick();h.reads[0].resolve(true); await tick()
    assert.equal(h.btn.props['aria-pressed'],'false')
    h.listeners.get('myListUpdate')();h.listeners.get('myListUpdate')()
    h.reads[3].resolve(true);await tick();h.reads[2].resolve(false);await tick()
    assert.equal(h.btn.props['aria-pressed'],'true')
  } finally { h.app.unmount() }
})
test('click checks fresh membership and double-click mutates once', async () => {
  const h=harness();try {
    h.set('A');h.reads[0].resolve(false);await tick()
    const p=h.btn.props.onClick();h.btn.props.onClick()
    assert.equal(h.reads.length,2);h.reads[1].resolve(true);await tick()
    assert.deepEqual(h.writes,[['remove','A']]);h.reads[2].resolve(false);await p
    assert.equal(h.btn.props['aria-pressed'],'false')
  } finally { h.app.unmount() }
})
test('changing A to B to A cancels the undelivered click; unmount prevents late writes', async () => {
  const h=harness();h.set('A');h.reads[0].resolve(false);await tick()
  const p=h.btn.props.onClick();h.set('B');h.set('A');h.reads[1].resolve(false);await p
  assert.deepEqual(h.writes,[])
  const late=h.btn.props.onClick();h.app.unmount()
  for(const r of h.reads) r.resolve(false)
  await late;assert.deepEqual(h.writes,[])
})
