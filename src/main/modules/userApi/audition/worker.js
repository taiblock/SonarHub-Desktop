// These functions are serialized as trusted bootstrap code into a disposable, sandboxed renderer.
// A candidate is appended only as the text of a dedicated worker Blob, never as host JS.
function compatibilityWorker({ request: initial, meta, choices }) {
  const scope = globalThis
  const names = Object.freeze({ request: 'request', inited: 'inited', updateAlert: 'updateAlert' })
  const post = scope.postMessage.bind(scope)
  const callbacks = new Map()
  let serial = 0
  let initialized = false
  let handler
  const fail = code => post({ type: 'failed', code })
  scope.addEventListener('error', e => { e.preventDefault(); fail('UNSUPPORTED') })
  scope.addEventListener('unhandledrejection', e => { e.preventDefault(); fail('UNSUPPORTED') })
  scope.addEventListener('message', ({ data }) => {
    if (data?.type !== 'response') return
    const cb = callbacks.get(data.id)
    if (!cb) return
    callbacks.delete(data.id)
    let body
    try { body = JSON.parse(data.text) } catch { body = data.text }
    cb(null, { statusCode: 200, statusMessage: 'OK', headers: {}, body }, body)
  })
  const lx = {
    env: 'desktop',
    version: '2.0.0',
    EVENT_NAMES: names,
    currentScriptInfo: meta,
    on(event, fn) {
      if (event !== names.request || typeof fn !== 'function') throw Error('Unsupported event')
      handler = fn
      return Promise.resolve()
    },
    send(event, info) {
      if (event === names.updateAlert) return Promise.resolve()
      if (event !== names.inited || initialized) throw Error('Unsupported event')
      initialized = true
      // Choose exactly one compatible approved request. Never retry another route after a denial.
      const request = (choices || [initial]).find(candidate => {
        const item = info?.sources?.[candidate.source]
        return item?.type === 'music' && Array.isArray(item.actions) && item.actions.includes('musicUrl') &&
          Array.isArray(item.qualitys) && item.qualitys.includes(candidate.info.type)
      })
      if (!request) {
        fail('QUALITY')
        return Promise.resolve()
      }
      post({ type: 'ready', source: request.source, quality: request.info.type })
      setTimeout(async() => {
        try {
          if (!handler) return fail('UNSUPPORTED')
          const url = await handler.call(lx, request)
          if (typeof url !== 'string' || url.length > 2048 || !url) return fail('NO_SOURCE')
          post({ type: 'audio', url })
        } catch { fail('NO_SOURCE') }
      }, 0)
      return Promise.resolve()
    },
    request(url, opts, callback) {
      if (typeof opts === 'function') { callback = opts; opts = {} }
      const method = String(opts?.method ?? 'GET').toUpperCase()
      // No authentication, arbitrary headers, forms, proxy clients or write operations.
      if (method !== 'GET' || opts?.body || opts?.form || opts?.formData || typeof callback !== 'function' ||
        typeof url !== 'string' || url.length > 2048 || serial >= 6) {
        fail('POLICY')
        return () => {}
      }
      const id = ++serial
      callbacks.set(id, callback)
      post({ type: 'request', id, url })
      return () => callbacks.delete(id)
    },
    utils: {
      buffer: {
        from(value, format) {
          if (format === 'base64') return Uint8Array.from(scope.atob(value), char => char.charCodeAt(0))
          if (typeof value === 'string') return new TextEncoder().encode(value)
          return new Uint8Array(value)
        },
        bufToString(value, format) {
          if (format === 'base64') return scope.btoa(Array.from(value, n => String.fromCharCode(n)).join(''))
          return new TextDecoder().decode(value)
        },
      },
      crypto: { randomBytes: n => scope.crypto.getRandomValues(new Uint8Array(n)) },
    },
  }
  Object.defineProperty(scope, 'lx', { value: Object.freeze(lx) })
  Object.defineProperty(scope, 'window', { value: scope })
}

function launchInPage(bootstrap, script, request, meta, choices) {
  const queue = []
  const setup = '(' + bootstrap + ')(' + JSON.stringify({ request, meta, choices }) + ');\n'
  const blob = new Blob([setup, script], { type: 'text/javascript' })
  const url = URL.createObjectURL(blob)
  const worker = new globalThis.Worker(url)
  URL.revokeObjectURL(url)
  const failed = () => {
    worker.terminate()
    queue.length = 0
    queue.push({ type: 'failed', code: 'UNSUPPORTED' })
  }
  worker.onerror = e => { e.preventDefault(); failed() }
  worker.onmessageerror = failed
  worker.onmessage = ({ data }) => {
    if (queue.length >= 10 || !data || typeof data !== 'object') return failed()
    const { type, url, id, code, source, quality } = data
    if (type === 'failed') queue.push({ type, code: ['QUALITY', 'POLICY', 'NO_SOURCE'].includes(code) ? code : 'UNSUPPORTED' })
    else if (type === 'ready' && typeof source === 'string' && typeof quality === 'string' && source.length <= 4 && quality.length <= 10) queue.push({ type, source, quality })
    else if ((type === 'request' || type === 'audio') && typeof url === 'string' && url.length <= 2048) queue.push({ type, id: Number.isInteger(id) ? id : 0, url })
    else failed()
  }
  globalThis.takeEvent = () => queue.shift() ?? null
  globalThis.deliver = (id, text) => { worker.postMessage({ type: 'response', id, text }) }
  return true
}

async function decodeInCleanPage(base64) {
  const bytes = Uint8Array.from(globalThis.atob(base64), ch => ch.charCodeAt(0))
  const blobURL = URL.createObjectURL(new Blob([bytes]))
  const el = new globalThis.Audio()
  const ctx = new globalThis.AudioContext()
  try {
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    const sink = ctx.createGain()
    sink.gain.value = 0
    ctx.createMediaElementSource(el).connect(analyser).connect(sink).connect(ctx.destination)
    const samples = new Float32Array(analyser.fftSize)
    el.preload = 'auto'
    el.src = blobURL
    const began = performance.now()
    let frames = 0
    let windows = 0
    let previous = 0
    let firstSignal = -1
    let lastSignal = -1
    await ctx.resume()
    await el.play()
    while (performance.now() - began < 4200) {
      await new Promise(resolve => setTimeout(resolve, 45))
      if (el.error) throw Error('DECODE')
      if (el.currentTime - previous > samples.length / ctx.sampleRate) {
        previous = el.currentTime
        analyser.getFloatTimeDomainData(samples)
        let energy = 0
        let sum = 0
        for (const sample of samples) { sum += sample; energy += sample * sample }
        const acPower = energy / samples.length - (sum / samples.length) ** 2
        if (Number.isFinite(acPower) && acPower > 0.00003 ** 2) {
          if (firstSignal === -1) firstSignal = el.currentTime
          lastSignal = el.currentTime
          frames += samples.length
          windows++
        }
      }
      if (ctx.state === 'running' && el.currentTime >= 0.50 && frames >= 2048 && windows >= 4 && lastSignal - firstSignal >= 0.24) {
        return { duration: el.currentTime, windows, frames, bytes: bytes.length }
      }
      if (el.ended || el.paused) break
    }
    return null
  } catch { return null } finally {
    el.pause()
    el.removeAttribute('src')
    el.load()
    URL.revokeObjectURL(blobURL)
    await ctx.close().catch(() => {})
  }
}
module.exports = { compatibilityWorker, launchInPage, decodeInCleanPage }
