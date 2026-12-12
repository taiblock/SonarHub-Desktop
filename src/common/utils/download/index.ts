// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import Downloader, { type Options as DownloaderOptions } from './Downloader'
import { getRequestAgent } from './util'
import { sizeFormate } from '@common/utils'
import type http from 'http'
// }

export interface Options {
  url: string
  path: string
  fileName: string
  method?: DownloaderOptions['requestOptions']['method']
  headers?: DownloaderOptions['requestOptions']['headers']
  forceResume?: boolean
  proxy?: { host: string, port: number }
  onCompleted?: () => void
  onError?: (error: Error) => void
  onFail?: (response: http.IncomingMessage) => void
  onStart?: () => void
  onStop?: () => void
  onProgress?: (progress: LX.Download.ProgressInfo) => void
}
const noop = () => {}
export const createDownload = ({
  url,
  path,
  fileName,
  method = 'get',
  forceResume,
  proxy,
  onCompleted = noop,
  onError = noop,
  onFail = noop,
  onStart = noop,
  onStop = noop,
  onProgress = noop,
}: Options) => {
  const dl = new Downloader(url, path, fileName, {
    requestOptions: {
      method,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Safari/537.36',
      },
      agent: getRequestAgent(url, proxy),
      timeout: 60 * 1000,
    },

    forceResume,
  })

  dl.on('completed', () => {
    onCompleted()
  }).on('error', (err: any) => {
    if (err.message === 'socket hang up') return
    onError(err)
  }).on('start', () => {
    onStart()
  }).on('progress', (stats) => {
    const speed = sizeFormate(stats.speed)
    onProgress({
      progress: parseInt(stats.progress.toFixed(2)),
      speed,
      downloaded: stats.downloaded,
      total: stats.total,
      writeQueue: stats.writeQueue,
    })
  }).on('stop', () => {
    onStop()
  }).on('fail', resp => {
    onFail(resp)
  })

  dl.start().catch(err => {
    onError(err)
  })

  return dl
}

export type DownloaderType = Downloader
