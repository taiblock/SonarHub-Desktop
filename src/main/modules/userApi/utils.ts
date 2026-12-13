// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { userApis as defaultUserApis } from './config'
import { STORE_NAMES } from '@common/constants'
import getStore from '@main/utils/store'
import zlib from 'node:zlib'
import { randomUUID } from 'node:crypto'

let userApis: LX.UserApi.UserApiInfo[] | null
let scripts = new Map<string, string>()
let libraryVersion = 0
export const getLibraryRevision = () => libraryVersion

const saveData = (next = userApis!, nextScripts = scripts) => {
  getStore(STORE_NAMES.USER_API).set('userApis', next.map(api => {
    return {
      ...api,
      script: nextScripts.get(api.id),
    }
  }))
  // Publish metadata and bytecode as a pair, only after the atomic file replacement succeeds.
  userApis = next
  scripts = nextScripts
  libraryVersion++
}

export const getUserApis = (): LX.UserApi.UserApiInfo[] => {
  if (userApis) return userApis

  const electronStore_userApi = getStore(STORE_NAMES.USER_API)
  let infoFull = electronStore_userApi.get('userApis') as LX.UserApi.UserApiInfoFull[]
  let requiredUpdate = false
  if (infoFull) {
    for (let i = 0; i < infoFull.length; i++) {
      const api = infoFull[i]
      if (api.version != null) continue
      requiredUpdate ||= true
      try {
        infoFull.splice(i, 1, {
          ...parseScriptInfo(api.script),
          ...api,
        })
      } catch (e) {
        infoFull.splice(i, 1)
        i--
      }
    }
  } else {
    infoFull = defaultUserApis
    electronStore_userApi.set('userApis', infoFull)
  }
  userApis = infoFull.map(api => {
    if (api.allowShowUpdateAlert == null) api.allowShowUpdateAlert = false
    const { script, ...info } = api
    scripts.set(api.id, script)
    return info
  })
  if (requiredUpdate) saveData()
  return userApis
}

const INFO_NAMES = {
  name: 24,
  description: 36,
  author: 56,
  homepage: 1024,
  version: 36,
} as const
type INFO_NAMES_Type = typeof INFO_NAMES
const matchInfo = (scriptInfo: string) => {
  const infoArr = scriptInfo.split(/\r?\n/)
  const rxp = /^\s?\*\s?@(\w+)\s(.+)$/
  const infos: Partial<Record<keyof typeof INFO_NAMES, string>> = {}
  for (const info of infoArr) {
    const result = rxp.exec(info)
    if (!result) continue
    const key = result[1] as keyof typeof INFO_NAMES
    if (INFO_NAMES[key] == null) continue
    infos[key] = result[2].trim()
  }

  for (const [key, len] of Object.entries(INFO_NAMES) as Array<{ [K in keyof INFO_NAMES_Type]: [K, INFO_NAMES_Type[K]] }[keyof INFO_NAMES_Type]>) {
    infos[key] ||= ''
    if (infos[key] == null) infos[key] = ''
    else if (infos[key].length > len) infos[key] = infos[key].substring(0, len) + '...'
  }

  return infos as Record<keyof typeof INFO_NAMES, string>
}
const parseScriptInfo = (script: string) => {
  const result = /^\/\*[\S|\s]+?\*\//.exec(script)
  if (!result) throw new Error('无效的自定义源文件')

  let scriptInfo = matchInfo(result[0])

  scriptInfo.name ||= `user_api_${new Date().toLocaleString()}`
  return scriptInfo
}
const deflateScript = async(script: string) => new Promise<string>((resolve, reject) => {
  zlib.deflate(Buffer.from(script, 'utf8'), (err, buf) => {
    if (err) {
      reject(err)
      return
    }
    resolve('gz_' + buf.toString('base64'))
  })
})
const inflateScript = async(script: string) => new Promise<string>((resolve, reject) => {
  if (script.startsWith('gz_')) {
    zlib.inflate(Buffer.from(script.substring(3), 'base64'), (err, buf) => {
      if (err) {
        reject(err)
        return
      }
      resolve(buf.toString('utf8'))
    })
  } else resolve(script)
})
export const importApi = async(scriptRaw: string): Promise<LX.UserApi.UserApiInfo> => {
  let scriptInfo = parseScriptInfo(scriptRaw)
  const script = await deflateScript(scriptRaw)
  const list = getUserApis()
  if (list.length >= 20) throw Error('LIMIT')
  for (const api of list) {
    const existingScript = scripts.get(api.id)
    if (existingScript === script) {
      throw new Error(`导入失败，脚本内容与已有的源「${api.name}」相同`)
    }
  }
  const apiInfo = {
    id: `user_api_${Math.random().toString().substring(2, 5)}_${Date.now()}`,
    ...scriptInfo,
    allowShowUpdateAlert: true,
  }
  if (scripts.has(apiInfo.id)) throw new Error('ID_CONFLICT')
  saveData([...list, apiInfo], new Map(scripts).set(apiInfo.id, script))
  return apiInfo
}

/**
 * 按 id 覆盖已有源的脚本（保持 id 不变）。
 * importApi 每次都会生成新 id，一键更新若走导入会不断产生重复条目，故单独提供此通道。
 * changed 表示脚本内容是否真的变化，供上层区分「已是最新」与「已更新」。
 */
export const updateApi = async(id: string, scriptRaw: string, isActive: () => boolean = () => false, source?: LX.UserApi.UserApiInfo['personalOrigin']): Promise<{ apiInfo: LX.UserApi.UserApiInfo, changed: boolean }> => {
  const original = scripts.get(id)
  const before = userApis?.find(api => api.id === id)?.personalOrigin
  const script = await deflateScript(scriptRaw)
  const index = userApis?.findIndex(api => api.id === id) ?? -1
  if (index < 0 || !original || scripts.get(id) !== original) throw new Error('STALE')
  if (isActive()) throw new Error('ACTIVE_SOURCE')
  const bound = userApis![index].personalOrigin
  if (bound?.sha !== before?.sha || (bound && source && (source.key !== bound.key || !/^[a-f0-9]{40}$/.test(source.sha)))) throw new Error('STALE')
  for (const [otherId, otherScript] of scripts) {
    if (otherId !== id && otherScript === script) throw new Error('DUPLICATE')
  }
  const changed = scripts.get(id) !== script
  if (!changed && (!bound || !source || source.sha === bound.sha)) return { apiInfo: userApis![index], changed: false }
  const apiInfo = {
    ...userApis![index],
    ...parseScriptInfo(scriptRaw),
  }
  // A Git file can change revision without changing normalized JS (e.g. adding a BOM).
  if (bound && source) apiInfo.personalOrigin = { key: bound.key, sha: source.sha }
  else delete apiInfo.personalOrigin
  const list = [...userApis!]
  list[index] = apiInfo
  saveData(list, new Map(scripts).set(id, script))
  return { apiInfo, changed }
}

export const removeApi = (ids: string[]) => {
  if (!userApis) return
  const victims = new Set(ids)
  const nextScripts = new Map(scripts)
  for (const id of victims) nextScripts.delete(id)
  saveData(userApis.filter(api => !victims.has(api.id)), nextScripts)
}

export const setAllowShowUpdateAlert = (id: string, enable: boolean) => {
  const targetApi = userApis?.find(api => api.id == id)
  if (!targetApi) return
  saveData(userApis!.map(api => api === targetApi ? { ...api, allowShowUpdateAlert: enable } : api))
}

export const getScript = async(id: string) => {
  return inflateScript(scripts.get(id) ?? '')
}

interface BatchEntry { origin: string, revision: string, name: string, script: string, id?: string, previous?: string }
interface BatchFailure { origin: string, revision: string, code: string }
// No writes while scripts are still being compressed. Commit once, to avoid a partially persisted list on disk errors.
export const importVerifiedBatch = async(entries: BatchEntry[], assertFresh: () => void) => {
  if (entries.length > 20 || entries.some(it => !!it.id || !!it.previous)) throw new Error('LIMIT')
  return commitVerifiedCatalog(entries, assertFresh)
}

export const updateVerifiedCatalog = async(entries: BatchEntry[], assertFresh: () => void, canReplace: (id: string, origin: string, previous: string) => boolean) => commitVerifiedCatalog(entries, assertFresh, canReplace)

// File-checked imports are append-only. They cannot replace or claim to have played anything.
export const importCheckedFiles = async(entries: BatchEntry[], assertFresh: () => void) => {
  if (entries.some(entry => !!entry.id || !!entry.previous)) throw Error('SELECTION')
  return commitVerifiedCatalog(entries, assertFresh, undefined, true)
}

async function commitVerifiedCatalog(entries: BatchEntry[], assertFresh: () => void, canReplace?: (id: string, origin: string, previous: string) => boolean, fileOnly = false) {
  if (entries.length < 1 || entries.length > 512) throw new Error('LIMIT')
  const prepared = []
  const skipped: BatchFailure[] = []
  for (const { origin, revision, name, script, id, previous } of entries) {
    assertFresh()
    try {
      const info = parseScriptInfo(fileOnly ? script.trimStart() : script)
      if (info.name !== name) throw new Error('FORMAT')
      const compressed = await deflateScript(script)
      prepared.push({ origin, revision, info, compressed, id, previous })
    } catch { skipped.push({ origin, revision, code: 'FORMAT' }) }
  }
  assertFresh()
  const next = [...getUserApis()]
  const nextScripts = new Map(scripts)
  const canonical = (s: string) => s.trim().normalize('NFKC').toLowerCase()
  const added: Array<{ origin: string, revision: string, id: string }> = []
  const updated: typeof added = []
  // Existing bindings have priority, even with 20 installed. Never replace by title alone.
  prepared.sort((a, b) => Number(!!b.id) - Number(!!a.id))
  for (const { origin, revision, info, compressed, id: target, previous } of prepared) {
    const index = target ? next.findIndex(it => it.id === target) : -1
    if (target && (index < 0 || !previous || (revision === previous && !next[index].personalOrigin?.playbackPending) || !canReplace?.(target, origin, previous) ||
        updated.some(item => item.id === target))) throw Error('STALE')
    if (next.some(api => api.id !== target && (canonical(api.name) === canonical(info.name) ||
        nextScripts.get(api.id) === compressed || api.personalOrigin?.key === origin))) {
      skipped.push({ origin, revision, code: 'DUPLICATE' })
      continue
    }
    if (target) {
      const bound = next[index].personalOrigin
      if (bound && (bound.key !== origin || bound.sha !== previous)) throw Error('STALE')
      next[index] = { ...next[index], ...info, personalOrigin: { key: origin, sha: revision } }
      nextScripts.set(target, compressed)
      updated.push({ id: target, origin, revision })
      continue
    }
    if (next.length >= 20) {
      skipped.push({ origin, revision, code: 'LIMIT' })
      continue
    }
    const id = 'user_api_' + randomUUID()
    if (nextScripts.has(id)) throw new Error('STALE')
    next.push({ id, ...info, allowShowUpdateAlert: false, personalOrigin: fileOnly ? { key: origin, sha: revision, playbackPending: true } : { key: origin, sha: revision } })
    nextScripts.set(id, compressed)
    added.push({ origin, revision, id })
  }
  assertFresh()
  if (added.length || updated.length) {
    try { saveData(next, nextScripts) } catch { throw new Error('DISK') }
  }
  return { added, updated, skipped, apiList: getUserApis() }
}
