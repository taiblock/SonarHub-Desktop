import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { win32 as path } from 'node:path'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const read = name => readFileSync(new URL('../../src/main/' + name + '.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(read('app'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText

function startup({ platform = 'win32', marker = false, dev = false } = {}) {
  const paths = { exe: 'E:\\音枢\\sonar-hub.exe', appData: 'C:\\Base', userData: 'C:\\Base\\sonar-hub' }
  const registered = [], events = [], made = [], state = {}, app = {
    getPath(name) { return paths[name] },
    setPath(name, value) { paths[name] = value },
    setAsDefaultProtocolClient(...args) { registered.push(args) },
    on(event) { events.push(event) },
  }
  const fakeFs = {
    existsSync: name => marker && name === 'E:\\音枢\\portable',
    mkdirSync: name => { made.push(name) },
  }
  const imports = { electron: { app }, fs: fakeFs, 'node:path': path }
  const api = {}
  runInNewContext(compiled, { exports: api, require: id => imports[id] ?? {}, global: state,
    process: { platform, env: { NODE_ENV: dev ? 'development' : 'production' }, execPath: paths.exe, argv: [paths.exe, 'main.js'] } })
  const portable = api.setUserDataPath()
  api.registerDeeplink(() => {}, portable)
  assert.deepEqual(events, ['open-url'])
  return { portable, paths, registered, made, state }
}

test('portable mode uses its own data, keeps URL handling, and never takes over the registered handler', () => {
  const { portable, paths, registered, made, state } = startup({ marker: true })
  assert.equal(portable, true)
  assert.deepEqual(registered, [])
  assert.equal(paths.appData, 'E:\\音枢\\portable')
  assert.equal(paths.userData, 'E:\\音枢\\portable\\userData')
  assert.equal(state.lxDataPath, path.join(paths.userData, 'LxDatas'))
  assert.deepEqual(made, [paths.userData, state.lxDataPath])
  const entry = read('index')
  assert.match(entry, /const portable = setUserDataPath\(\)\s+initSingleInstanceHandle\(\)/)
  assert.match(entry, /registerDeeplink\(init, portable\)/)
})

test('installed Windows and other platforms retain original paths and protocol behavior', () => {
  for (const options of [{}, { platform: 'linux', marker: true }, { platform: 'darwin', marker: true }]) {
    const { portable, paths, registered } = startup(options)
    assert.equal(portable, false)
    assert.equal(paths.userData, 'C:\\Base\\sonar-hub')
    assert.deepEqual(registered, [['lxmusic']])
  }
  const { registered, paths } = startup({ dev: true })
  assert.deepEqual(registered, [['lxmusic', paths.exe, ['main.js']]])
})


test('clean first launch can hide to tray; normal starts keep their tray preference', async() => {
  const code = ts.transpileModule(read('utils/index'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText
  for (const [hidden, saved, expected] of [[true, undefined, true], [false, undefined, false], [false, true, true], [true, false, true]]) {
    const initial = saved == null ? undefined : Object.freeze({ 'tray.enable': saved })
    const defaults = Object.freeze({ version: '2.12.6', 'tray.enable': false })
    const values = []
    const api = {}
    const imports = {
      '@common/utils': { throttle: callback => callback },
      '@common/constants': { STORE_NAMES: { APP_SETTINGS: 'settings' } },
      '@common/utils/migrateSetting': value => ({ ...value }),
      '@common/defaultSetting': defaults,
      '@main/utils/store': () => ({ get: () => initial, override: payload => values.push(payload.setting) }),
      './migrate': { parseDataFile: async() => null, migrateUserApi: async() => {}, migrateDataJson: async() => {} },
    }
    runInNewContext(code, { exports: api, require: id => imports[id] ?? {}, global: { envParams: { cmdParams: { hidden } } } })
    const result = await api.initSetting()
    assert.equal(result.setting['tray.enable'], expected)
    assert.equal(values.length, 1)
    assert.equal(values[0]['tray.enable'], expected)
    assert.equal(defaults['tray.enable'], false)
  }
})

