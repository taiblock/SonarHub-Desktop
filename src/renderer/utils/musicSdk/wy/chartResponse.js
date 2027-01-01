// Modified by Sonar Hub for Windows, 2026-12-18. Upstream attribution: NOTICE.
import { requestMsg } from '../../message'

// Keep platform status and transport failures distinct. Never render the server's raw body.
export const chartError = (code = 'chart_format') => Object.assign(new Error('获取歌曲详情失败'), { code })

export const statusError = status => {
  const code = Number(status)
  if ([301, 401, 403, 451].includes(code)) return chartError('chart_access')
  if ([404, 410].includes(code)) return chartError('chart_missing')
  if ([408, 504].includes(code)) return chartError('chart_timeout')
  if (code === 429 || (code >= 500 && code <= 599)) return chartError('chart_busy')
  if (!Number.isFinite(code) || code === 0) return chartError()
  return chartError('chart_rejected')
}
export const transportError = error => {
  if (error?.name === 'AbortError' || [requestMsg.timeout, 'Aborted', 'ETIMEDOUT'].includes(error?.message)) return chartError('chart_timeout')
  if ([requestMsg.notConnectNetwork, requestMsg.unachievable, 'Network request failed'].includes(error?.message)) return chartError('chart_network')
  return error
}
export const responseBody = async request => {
  let response
  try {
    response = await request
  } catch (error) {
    throw transportError(error)
  }
  const { statusCode, body } = response ?? {}
  const code = Number(statusCode) === 200 ? Number(body?.code) : Number(statusCode)
  if (code === 200 && body && typeof body === 'object') return body
  throw statusError(code)
}

export const validId = id => (typeof id === 'number' || typeof id === 'string') && /^[1-9]\d*$/.test(String(id)) && Number.isSafeInteger(Number(id))
