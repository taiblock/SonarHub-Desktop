const { randomBytes } = require('node:crypto')
const { setTimeout: wait } = require('node:timers/promises')
const { compatibilityWorker, launchInPage, decodeInCleanPage } = require('./worker')
const { pinnedRequest } = require('./network')
const { positive } = require('./guard')

// No app preload, IPC, node integration, cookies, popups or network access in either page.
// Only source-worker messages validated in this module may request a bounded, anonymous GET.
async function isolatedPage(electron, signal, operation) {
  if (signal.aborted) throw Error('CANCELLED')
  const { BrowserWindow, session } = electron
  const partition = 'sonar-audition-' + randomBytes(20).toString('hex')
  const isolated = session.fromPartition(partition, { cache: false })
  const html = '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; connect-src &apos;none&apos;; script-src &apos;none&apos;; worker-src blob:; media-src blob:; object-src &apos;none&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;">'
  const page = 'data:text/html;charset=utf-8,' + encodeURIComponent(html)
  isolated.setPermissionCheckHandler(() => false)
  isolated.setPermissionRequestHandler((wc, permission, answer) => answer(false))
  isolated.webRequest.onBeforeRequest((details, done) => done({ cancel: details.url !== page && !details.url.startsWith('blob:null/') }))
  const win = new BrowserWindow({
    show: false,
    focusable: false,
    skipTaskbar: true,
    width: 180,
    height: 120,
    webPreferences: {
      session: isolated,
      sandbox: true,
      contextIsolation: true,
      webSecurity: true,
      webviewTag: false,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      devTools: false,
      backgroundThrottling: false,
      disableDialogs: true,
      spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required',
      images: false,
      webgl: false,
    },
  })
  const close = () => { if (!win.isDestroyed()) win.destroy() }
  signal.addEventListener('abort', close, { once: true })
  try {
    const contents = win.webContents
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    for (const event of ['will-navigate', 'will-redirect', 'will-attach-webview', 'will-frame-navigate']) {
      contents.on(event, e => e.preventDefault())
    }
    await win.loadURL(page)
    if (signal.aborted) throw Error('CANCELLED')
    // Only host functions from our own bundle are evaluated. Arguments are JSON data, not code.
    const run = async(fn, ...params) => contents.executeJavaScript('(' + fn.toString() + ')(...' + JSON.stringify(params) + ')')
    return await operation(run)
  } finally {
    signal.removeEventListener('abort', close)
    close()
    isolated.webRequest.onBeforeRequest(null)
  }
}
function describe(script) {
  const info = {}
  for (const line of script.slice(0, script.indexOf('*/')).split(/\r?\n/)) {
    const m = /^\s?\*\s?@(name|version|author|description)\s+(.+)$/.exec(line)
    if (m) info[m[1]] = m[2].trim().slice(0, 160)
  }
  return info
}
async function resolveCandidate(run, { script, request, choices }, signal, read) {
  // The author-supplied worker gets exactly one request with the selected provider and quality.
  await run(launchInPage, compatibilityWorker.toString(), script, request, describe(script), choices)
  let ready
  let budget = 6
  const processed = new Set()
  for (;;) {
    if (signal.aborted) throw Error('CANCELLED')
    const msg = await run(() => globalThis.takeEvent())
    if (!msg) { await wait(35, null, { signal }); continue }
    if (msg.type === 'failed') throw Error(msg.code)
    if (msg.type === 'ready') {
      if (ready || !(choices || [request]).some(item => item.source === msg.source && item.info.type === msg.quality)) throw Error('QUALITY')
      ready = msg.source
      continue
    }
    if (msg.type === 'request') {
      if (--budget < 0 || processed.has(msg.id) || msg.id < 1 || msg.id > 6) throw Error('LIMIT')
      processed.add(msg.id)
      const bytes = await read(msg.url, 'metadata', signal)
      if (signal.aborted) throw Error('CANCELLED')
      await run((id, body) => globalThis.deliver(id, body), msg.id, bytes.toString('utf8'))
      continue
    }
    if (msg.type === 'audio' && ready) return choices ? { url: msg.url, provider: ready } : msg.url
    throw Error('UNSUPPORTED')
  }
}
async function verifyAudio(electron, input, signal, read = pinnedRequest) {
  const resolved = await isolatedPage(electron, signal, run => resolveCandidate(run, input, signal, read))
  const url = typeof resolved === 'string' ? resolved : resolved.url
  if (signal.aborted) throw Error('CANCELLED')
  const audio = await read(url, 'audio', signal)
  // The source worker has been destroyed. Decoder state is never reachable from its page.
  if (signal.aborted) throw Error('CANCELLED')
  const result = await isolatedPage(electron, signal, run => run(decodeInCleanPage, audio.toString('base64')))
  if (!positive(result)) throw Error('DECODE')
  return typeof resolved === 'string' ? result : { ...result, provider: resolved.provider }
}
module.exports = { verifyAudio, isolatedPage, resolveCandidate }
