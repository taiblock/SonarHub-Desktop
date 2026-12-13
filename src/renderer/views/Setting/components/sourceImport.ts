// Modified by Sonar Hub contributors, 2026-12-12. Upstream attribution: NOTICE.
import { get } from 'node:https'
import { sourceImportOptions, validateURL } from '../../../../main/modules/userApi/audition/network'

export const MAX_IMPORT_BYTES = 9_000_000

export const parseSourceImportUrl = (value: string) => {
  const url: URL = validateURL(value.trim())
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error('HTTPS_URL')
  return url
}

export const getSourceScriptText = (bytes: Buffer) => {
  if (bytes.length > MAX_IMPORT_BYTES) throw new Error('SOURCE_SIZE')
  const script = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trimStart()
  if (!/^\/\*[\s\S]+?\*\//.test(script) || script.includes('\0')) throw new Error('SOURCE_FILE')
  return script
}

export const downloadSourceScript = async(url: URL, signal: AbortSignal, transport = get): Promise<string> => {
  return new Promise((resolve, reject) => {
    const req = transport(url, { ...sourceImportOptions(url.href, signal), headers: { Accept: '*/*' } }, response => {
      if (response.statusCode !== 200) {
        response.destroy()
        reject(Error('HTTP ' + (response.statusCode ?? '?')))
        return
      }
      if (Number(response.headers['content-length']) > MAX_IMPORT_BYTES) {
        response.destroy()
        reject(Error('SOURCE_SIZE'))
        return
      }
      const chunks: Buffer[] = []
      let size = 0
      response.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > MAX_IMPORT_BYTES) {
          reject(Error('SOURCE_SIZE'))
          response.destroy()
          return
        }
        chunks.push(chunk)
      })
      response.once('error', reject)
      response.once('aborted', () => { reject(Error('INCOMPLETE')) })
      response.once('end', () => {
        try { resolve(getSourceScriptText(Buffer.concat(chunks, size))) } catch (err) { reject(err) }
      })
    })
    const timeout = setTimeout(() => { req.destroy(Error('TIMEOUT')) }, 15000)
    req.once('close', () => { clearTimeout(timeout) })
    req.once('error', reject)
  })
}
