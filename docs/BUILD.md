# Windows x64 本地构建

源码目录与运行过的免安装目录应分开管理。不要从已有软件目录、用户备份或开发机的依赖目录直接生成发布仓库。

## 依赖准备

经验证的开发基线为 Windows x64、Node 24.19.0，Electron 版本以 `package-lock.json` 为准。仓库不带 node_modules、证书、既有原生二进制、提交历史、自动发布工作流或音源清单。

1. 审核包清单和锁文件，确认可以访问依赖来源。建议在独立工作目录先运行 `npm ci --ignore-scripts`。根项目不注册安装钩子；某些依赖的首次准备需要另行审查，不要对未审查的依赖自动放开安装脚本。
2. 为 Windows x64 提供与当前 Electron ABI 兼容的原生依赖。特别是 `node_modules/better-sqlite3/build/Release/better_sqlite3.node`，不能假定用系统 Node 编译的文件可直接在 Electron 运行。请参考 [Electron 原生模块说明](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules)，必要时使用对应版本的 Node 头文件、Python、MSVC 和已审核的本机重建工具。核对 bufferutil、utf-8-validate 的 x64 预编译文件。
3. 从官方分发渠道备妥与锁文件精确版本一致的 Electron Windows x64 ZIP；打包工具会核对文件名和 SHA-256。若构建工具尚未缓存所需的官方资源，请先在可信环境按对应工具文档准备。发行脚本不包含凭证，不会向 GitHub 推送或自动签名。

## 验证与生成

在源码根目录的 PowerShell 运行：

```powershell
npm run test:unit
npm run build
npm run portable:win -- "X:\Downloads\electron-v44.11.6-win32-x64.zip"
```

请将示例路径换成实际 ZIP 位置。工具会依次构建主进程、主窗口、桌面歌词、脚本隔离预加载器。它拒绝覆盖已有的 `dist` 和 `release`，请先将旧输出另存。输出 `release/target/win-unpacked` 为完整目录；压缩这个目录里的全部文件而非只有 EXE。启动测试应先复制一份，切勿把启动后产生的个人数据打入发布件。

SQLite 额外回归需使用目标 Electron 自身运行。可在完成构建后执行：

```powershell
$env:ELECTRON_RUN_AS_NODE = "1"
try { & ".\release\target\win-unpacked\sonar-hub.exe" --test "test/playList/sqlite-prepend.test.cjs" }
finally { Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue }
```

## 验收范围

- 本次构建使用已经准备好的本地依赖，包含代码检查和离线测试，并非在空白电脑从网络重装的证明。
- 发布前核对包内 ASAR 的内容、可替换模块、所有依赖许可、压缩包散列和新配置首启。使用测试夹具验证播放器、导入对话框和空状态，不要导入不受信任的脚本。
- 真实平台可用性、具体音质、第三方脚本以及每一台声卡的实际听感不由离线回归保证。
