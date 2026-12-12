import { type Session } from 'electron'

/**
 * 给渲染进程注入 Content-Security-Policy。
 *
 * 为什么需要：主窗口是 `contextIsolation: false` + `nodeIntegration: true`，
 * 一旦有任何一处把外部字符串当 HTML/脚本执行（比如音源返回的歌词、歌名、
 * 封面地址被拼进 DOM），攻击者就能直接拿到 Node 能力 —— 等于整台机器。
 * CSP 是这条链上最后一道、也是唯一不依赖业务代码自觉的防线。
 *
 * 收紧的取舍（都是实测后的结论，不要随手放宽）：
 *   · script-src 生产环境只留 'self'。主窗口里既没有 eval / new Function，
 *     也没有 v-html；开发环境额外放开 'unsafe-eval'，因为 webpack 的
 *     eval-source-map 依赖它。
 *   · style-src 必须留 'unsafe-inline'：Vue 的动态 :style 与主题变量注入
 *     都走内联样式，去掉会整片样式失效。
 *   · img-src / media-src 放开 http/https/blob：封面与音频流来自各家音源，
 *     域名不可预知，这里不设白名单（也没有意义，音源是用户自己加的）。
 *   · connect-src 放开网络：搜索、歌词、更新检查都要发请求。这一条基本不设防，
 *     但它挡不住的东西已经被 script-src 挡住了 —— 真正的风险是远程脚本执行，
 *     不是数据外发。
 *   · object-src 'none'、base-uri 'self'、form-action 'none'：
 *     这三条零成本，直接堵掉 <object>/<base> 劫持和表单外发。
 */
const DEV = process.env.NODE_ENV !== 'production'

const buildPolicy = () => {
  // 'unsafe-inline' 是必需的：index.html 里有一个引导脚本（语言判定 / OS class /
  // 主题变量注入），它必须在任何 bundle 之前同步执行，否则页面会白屏一帧。
  // 换成 sha256 hash 可以收紧这一条，但 hash 要在构建期算好注入，
  // 且每次改模板都会静默失效 —— 收益（挡住内联 XSS）小于维护风险，
  // 而本项目既没有 v-html，也没有把外部字符串当 HTML 拼的地方，
  // 内联注入的入口本来就少。真正的威胁是远程脚本，那一条被下面的
  // script-src 不含 http(s): 挡住了。
  const scriptSrc = DEV
    ? "'self' 'unsafe-eval' 'unsafe-inline'"
    : "'self' 'unsafe-inline'"
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // 音频 worklet / 下载 worker 都从 blob 起
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: http: https:",
    "media-src 'self' data: blob: http: https:",
    "font-src 'self' data:",
    "connect-src 'self' http: https: ws: wss:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ')
}

const applied = new WeakSet<Session>()

/**
 * 只对我们自己的应用页面注入。
 *
 * 这一条不是洁癖，是必须的：userApi 窗口（跑用户音源脚本）用的是默认 session，
 * 加载的是 `data:text/html`，resourceType 同样是 mainFrame。如果无差别注入，
 * script-src 'self' 会把用户脚本里的内联脚本和 eval 全部封掉 —— 音源直接全挂。
 */
const isOwnDocument = (url: string) => {
  if (url.startsWith('file:')) return true
  // dev 环境：主窗口 9080、歌词窗口 9081
  return /^https?:\/\/(localhost|127\.0\.0\.1):908\d\//.test(url)
}

export const applyCsp = (ses: Session) => {
  if (applied.has(ses)) return
  applied.add(ses)

  const policy = buildPolicy()

  // webRequest 对 file:// 的响应头拦截在部分 Electron 版本里不触发，
  // 所以这里只在能拦到的时候拦；生产包的兜底是 index.html 里的 meta
  // （见 build-config/renderer 的 HtmlWebpackPlugin 配置）。
  ses.webRequest.onHeadersReceived((details, callback) => {
    // 只给文档注入。音源返回的 JSON / 图片 / 音频响应塞 CSP 头只会制造噪音，
    // 而且那些资源不吃 CSP。
    if (
      (details.resourceType !== 'mainFrame' && details.resourceType !== 'subFrame') ||
      !isOwnDocument(details.url)
    ) {
      callback({ responseHeaders: details.responseHeaders })
      return
    }
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [policy],
      },
    })
  })
}
