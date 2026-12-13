// Modified by Sonar Hub contributors for the Windows edition, 2026-12-12.
// This module never imports, enables or evaluates script code. It sends no account headers.
import { get } from 'node:https'
import { createHash } from 'node:crypto'

export const MAX_SOURCE_REPOS = 8
export const MAX_ROWS = 64
export const TEST_PAGE = 12
export const FILE_LIMIT = 9_000_000
const TREE_LIMIT = 2_000_000
const CACHE_AGE = 5 * 60_000
const CACHE_EXPIRY = 30 * 60_000
const RETRY_WAIT = 30_000
const HASH = /^[0-9a-f]{40}$/
const API = 'https://api.github.com'
const cache = new Map()
const code = message => new Error(message)
const abort = signal => { if (signal?.aborted) throw code('CANCELLED') }

export const normalizeRepoPath = value => {
  if (typeof value !== 'string') return ''
  const input = value.trim()
  if (!input || input.length > 512 || /[\s?#\\%]/.test(input)) return ''
  const match = /^(?:(?:https:\/\/(?:www\.)?|)github\.com\/|git@github\.com:)?([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\/([\w.-]{1,104})\/?$/i.exec(input)
  if (!match) return ''
  const repo = match[2].replace(/\.git$/i, '')
  if (!repo || repo.length > 100 || /^\.{1,2}$/.test(repo) || match[1].includes('--')) return ''
  return match[1] + '/' + repo
}
export const repoWebUrl = repo => {
  const safe = normalizeRepoPath(repo)
  if (!safe || safe !== repo) throw code('REPO')
  return 'https://github.com/' + safe
}

export const parseRepoList = raw => {
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\r?\n/) : []
  const unique = new Map()
  for (const value of items) {
    const repo = normalizeRepoPath(value)
    if (repo && !unique.has(repo.toLowerCase())) unique.set(repo.toLowerCase(), repo)
    if (unique.size === MAX_SOURCE_REPOS) break
  }
  return [...unique.values()]
}
export const joinRepoList = items => parseRepoList(items).join('\n')
export const clearSourceCache = repo => cache.delete(repo.toLowerCase())

const validPath = file => {
  if (typeof file !== 'string' || file.length > 320 || !/\.js$/i.test(file)) return false
  if (/[\\\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(file)) return false
  const parts = file.split('/')
  return parts.length <= 12 && parts.every(part => part.trim().length && !part.startsWith('.') &&
    !/^(node_modules|vendors?|tests?|fixtures?|examples?|coverage|scripts?|docs?)$/i.test(part)) &&
    !/^(?:webpack|rollup|vite|babel|postcss|jest|eslint)\.config\.js$/i.test(parts.at(-1))
}
export function parseTree(repo, body) {
  repoWebUrl(repo)
  if (!Array.isArray(body?.tree) || body.truncated || body.tree.length > 20_000) throw code(body?.truncated ? 'TRUNCATED' : 'TREE')
  const entries = new Map()
  for (const node of body.tree) {
    if (node?.type !== 'blob' || !['100644', '100755'].includes(node.mode) || !validPath(node.path) ||
      !HASH.test(node.sha) || !Number.isSafeInteger(node.size) || node.size <= 0 || node.size > FILE_LIMIT) continue
    if (entries.has(node.path)) continue
    const fields = node.path.split('/')
    const isLatest = fields.at(-1).toLowerCase() === 'latest.js'
    const title = (isLatest ? fields.at(-2) || repo.split('/')[1] : fields.at(-1).replace(/\.js$/i, ''))
    entries.set(node.path, {
      repo,
      title,
      path: node.path,
      sha: node.sha,
      size: node.size,
      key: repo.toLowerCase() + '/' + node.path,
      isLatest,
    })
  }
  const sorted = [...entries.values()].sort((a, b) => Number(b.isLatest) - Number(a.isLatest))
  // Prefer one current script per source directory. Keep independently named scripts elsewhere.
  const current = new Set(sorted.filter(x => x.isLatest).map(x => x.path.split('/').slice(0, -1).join('/')).filter(Boolean))
  const files = sorted.filter(x => x.isLatest || !current.has(x.path.split('/').slice(0, -1).join('/')))
  return { files: files.slice(0, MAX_ROWS), clipped: Math.max(0, files.length - MAX_ROWS) }
}

function request(repo, sha, signal, transport = get) {
  repoWebUrl(repo)
  if (sha && !HASH.test(sha)) throw code('HASH')
  abort(signal)
  const url = new URL(API + '/repos/' + repo + (sha ? '/git/blobs/' + sha : '/git/trees/HEAD?recursive=1'))
  const limit = sha ? FILE_LIMIT : TREE_LIMIT
  const headers = {
    Accept: sha ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    'User-Agent': 'SonarHub-Personal/2.12.6',
    'Accept-Encoding': 'identity',
  }
  return new Promise((resolve, reject) => {
    let done = false
    let timer
    const finish = (error, bytes) => {
      if (done) return
      done = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      if (error) reject(error)
      else resolve(bytes)
    }
    const stop = () => { finish(code('CANCELLED')); req.destroy() }
    const req = transport(url, { headers, signal, agent: false }, response => {
      const fail = reason => { finish(code(reason)); response.destroy() }
      if (response.statusCode !== 200) {
        const status = response.statusCode
        return fail(status === 403 || status === 429 ? 'RATE' : status === 404 ? 'NOT_FOUND' : 'HTTP')
      }
      const length = response.headers['content-length']
      if (length != null && (!/^\d+$/.test(String(length)) || Number(length) > limit)) return fail('TOO_BIG')
      const chunks = []
      let size = 0
      response.on('data', chunk => {
        if (done) return
        size += chunk.length
        if (size > limit) return fail('TOO_BIG')
        chunks.push(chunk)
      })
      response.once('error', () => finish(code('NETWORK')))
      response.once('aborted', () => finish(code('INCOMPLETE')))
      response.once('end', () => {
        if (length != null && size !== Number(length)) return finish(code('INCOMPLETE'))
        finish(null, Buffer.concat(chunks, size))
      })
    })
    req.once('error', () => finish(code(signal?.aborted ? 'CANCELLED' : 'NETWORK')))
    timer = setTimeout(() => { finish(code('TIMEOUT')); req.destroy() }, sha ? 12_000 : 8_000)
    signal?.addEventListener('abort', stop, { once: true })
    if (signal?.aborted) stop()
  })
}

export async function discoverFiles(repo, { signal, force = false, transport, now = Date.now } = {}) {
  repoWebUrl(repo)
  abort(signal)
  const key = repo.toLowerCase()
  const old = cache.get(key)
  const time = now()
  const recent = old?.value && time >= old.stored && time - old.stored < CACHE_EXPIRY
  if (old?.error && time < old.retry && (!force || old.error === 'RATE')) {
    if (recent) return { ...old.value, cached: true, error: old.error }
    throw code(old.error)
  }
  if (!force && recent && !old.error && time - old.stored < CACHE_AGE) return { ...old.value, cached: true }
  const remember = data => {
    cache.delete(key)
    if (cache.size >= MAX_SOURCE_REPOS) cache.delete(cache.keys().next().value)
    cache.set(key, data)
  }
  try {
    const bytes = await request(repo, '', signal, transport)
    abort(signal)
    let body
    try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { throw code('TREE') }
    const value = parseTree(repo, body)
    remember({ value, stored: now() })
    return { ...value, cached: false }
  } catch (err) {
    abort(signal)
    const error = err.message || 'NETWORK'
    remember({ ...(recent ? old : {}), error, retry: now() + RETRY_WAIT })
    if (recent) return { ...old.value, cached: true, error }
    throw err
  }
}

export async function inspectSource(file, { signal, transport, exact = false } = {}) {
  if (!file || !validPath(file.path) || !HASH.test(file.sha) ||
      !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > FILE_LIMIT) throw code('FILE')
  const bytes = await request(file.repo, file.sha, signal, transport)
  abort(signal)
  if (bytes.length !== file.size) throw code('INCOMPLETE')
  const hash = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
  if (hash !== file.sha) throw code('HASH')
  let raw
  try { raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) } catch { throw code('FORMAT') }
  const script = raw.trimStart()
  const end = script.indexOf('*/')
  if (!script.startsWith('/*') || end < 2 || end > 16384 || script.includes('\0')) throw code('FORMAT')
  const info = {}
  for (const line of script.slice(0, end).split(/\r?\n/)) {
    const m = /^\s?\*\s?@(name|version|author)\s(.+)$/.exec(line)
    if (m) info[m[1]] = m[2].trim().replace(/[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu, '').slice(0, 96)
  }
  if (!info.name || !script.slice(end + 2).trim()) throw code('FORMAT')
  return { info, script: exact ? raw : script }
}

// Limit traffic and total input across multiple repositories, even if a tree lists huge files.
export async function mapLimited(items, concurrency, signal, handler) {
  let index = 0
  const results = Array(items.length)
  const worker = async() => {
    while (index < items.length && !signal?.aborted) {
      const i = index++
      try { results[i] = { value: await handler(items[i], i) } } catch (err) { results[i] = { error: err.message || 'NETWORK' } }
    }
  }
  await Promise.all(Array.from({ length: Math.min(items.length, Math.max(1, Math.min(2, concurrency))) }, worker))
  abort(signal)
  return results
}

export function bindingsFor(raw, installed, repos) {
  let legacy = []
  if (typeof raw === 'string' && raw.length <= 42000) {
    try { legacy = JSON.parse(raw) } catch {}
  }
  const linked = []
  const active = new Set(installed.map(item => item.id))
  const add = item => {
    if (!item || !active.has(item.id) || typeof item.key !== 'string' || !HASH.test(item.sha) ||
        linked.some(x => x.id === item.id || x.key === item.key)) return
    const repo = repos.find(repo => item.key.startsWith(repo.toLowerCase() + '/'))
    if (!repo || !validPath(item.key.slice(repo.length + 1))) return
    linked.push({ id: item.id, key: item.key, sha: item.sha })
  }
  // New associations share the atomic script write. Never let an old settings backup override them.
  for (const item of installed) if (item.personalOrigin) add({ ...item.personalOrigin, id: item.id })
  if (Array.isArray(legacy)) for (const entry of legacy.slice(0, 20)) add(entry)
  return linked
}
