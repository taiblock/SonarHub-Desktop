# 第三方组件与许可

原始桌面工程：[LX Music Desktop](https://github.com/lyswhut/lx-music-desktop/tree/323e4bac505da428adae8db6b58039fb2b36b86d)，lyswhut 及其贡献者。保留 [Apache License 2.0](../LICENSE)、[NOTICE](../NOTICE) 和[原项目补充协议](../licenses/license_zh.txt)。这些说明不是对任何音乐平台或第三方内容的授权。

## 发行附件的核对方法

- Electron 的 `LICENSE.electron.txt` 与 `LICENSES.chromium.html` 随运行时保留，覆盖 Chromium 及其所列的多媒体和其他组件。不是把运行时整体重新标为 Apache。Electron 版本、下载文件校验值由锁文件对应的本地 Electron 包与其校验表提供。参考 [Electron 源码及版本](https://github.com/electron/electron/tree/v44.11.6)。
- `resources/licenses/PACKAGES.tsv` 按实际构建依赖列明包名、版本、声明许可和对应目录。含打包进入 JavaScript 的运行时代码、程序需单独加载的模块以及 SVG 运行时的内嵌依赖。开发工具不等于随程序分发。依赖著作权属于各自权利人。
- Windows 原生模块为 better-sqlite3、bufferutil 与 utf-8-validate。保留各自 MIT 许可，SQLite 核心的[公共领域说明](https://www.sqlite.org/copyright.html)不替代封装层许可。安装包不包含旧预编译库目录或第三方播放脚本。
- **jschardet 3.1.4（LGPL-2.1-or-later）**用于识别本机歌词编码。它作为独立模块加载，不压入主应用 JavaScript。发行目录的 `resources/app.asar.unpacked/node_modules/jschardet/` 保留可读的 `index.js`、完整 `src/`、`CONTRIBUTORS` 和 `LICENSE`。本次未改变该库的运行代码。可在备份后以接口兼容版本替换相应文件；也可在源码中替换依赖、重新打包和调试模块。库许可所保障的自行修改及为调试这些修改而逆向工程的权利不受本项目声明限制。
- API、播放器与数据格式保留部分历史内部名称，不代表使用对应品牌发布。平台信息接口含原工程的公开协议常量，不是登录令牌或在线播放脚本。外部站点可用性、接口许可和内容权利请据实际使用单独确认。

## 直接保留或改写的代码

| 位置 | 归属 |
| --- | --- |
| `src/renderer/plugins/player/pitch-shifter/` | [phaze](https://github.com/olvb/phaze/blob/master/LICENSE)（Unlicense）及 [fft.js](https://github.com/indutny/fft.js#license)（MIT） |
| `src/common/utils/musicMeta/flac-metadata/` | [flac-metadata](https://github.com/claus/flac-metadata)，Claus Wahlers，MIT |
| `src/renderer/utils/simplify-chinese-main/` | Shigma，MIT，许可原件保留于对应目录 |
| 两个渲染窗口的 reset / animate 样式 | [VS Code](https://github.com/microsoft/vscode/blob/2dd0bca3954d4c03c427d6b447205b68817bd000/LICENSE.txt) 与 [Animate.css 3](https://github.com/daneden/animate.css/blob/3.7.2/LICENSE) 的 MIT 署名；保留原有注释与作者出处 |
| 构建包缺少独立许可文本的两个 MIT 模块 | [Devtools API 6.6.4](https://github.com/vuejs/vue-devtools/blob/v6.6.4/LICENSE) 与 [svg-baker-runtime](https://github.com/JetBrains/svg-mixer/blob/master/LICENSE)，另附对应许可 |

相应许可与署名见 [MIT 代码](third-party/embedded-mit.txt)、[Vue Devtools](third-party/vue-devtools-api.txt)、[SVG 运行时](third-party/svg-baker-runtime.txt)。上游演示录音、壁纸、未核验的预置第三方脚本、旧的图形文件未作为本次公开版的媒体资源分发。按键图形与备用声学效果是为本版独立绘制或合成的，不宣称与旧版本声学结果一致。

## Windows 图标更新

音枢移动版的波形标志来自 Pictogrammers 及贡献者的 Material Design Icons waveform（U+F147D），沿用移动版的轮廓、配色与圆角，并提供黑白托盘变体。[许可和来源](third-party/pictogrammers.txt)。此处不分发原字体文件。
