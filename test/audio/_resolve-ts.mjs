/**
 * 测试侧模块解析钩子（不影响产品构建）。
 *
 * 产品源码按 webpack/ts-loader 的约定写 `import { x } from './core'`（不带扩展名），
 * 而 Node 的 ESM 解析要求写全 `./core.ts`。改源码去迁就测试是本末倒置：
 * 那些 import 会被 webpack 正常解析，加扩展名反而要开 allowImportingTsExtensions。
 *
 * 所以在这里补一层解析：只对「相对路径 + 无扩展名」的说明符追加 .ts 或 .tsx，
 * 其余（node: 内置、npm 包、已带扩展名的）原样交给下一个解析器。
 *
 * 用法见 package.json 的 test 脚本：node --import ./test/audio/_resolve-ts.mjs --test ...
 */
import { registerHooks } from 'node:module'

const HAS_EXT = /\.[cm]?[jt]sx?$/

registerHooks({
  resolve(specifier, context, nextResolve) {
    const isRelative = specifier.startsWith('./') || specifier.startsWith('../')
    if (isRelative && !HAS_EXT.test(specifier)) {
      for (const ext of ['.ts', '.tsx']) {
        try {
          return nextResolve(specifier + ext, context)
        } catch { /* 换下一个后缀 */ }
      }
    }
    return nextResolve(specifier, context)
  },
})
