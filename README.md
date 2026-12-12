<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<p align="center"><img src="resources/icons/128x128.png" alt="音枢声波图标" width="86" height="86"></p>

# 音枢 · Sonar Hub for Windows

听本地音乐，整理歌单，在封面、歌词和评论之间切换。需要专注时可以把歌词留在桌面，把播放器收回托盘。

**Windows x64 · 免安装版 · 免费，无广告合作，不收费，不收打赏或捐赠。** 本项目不附音乐、账号、自定义播放脚本或音源仓库。第一次打开没有预设音源；能看到搜索结果不代表能够在线播放。

## 开始使用

1. 在[本项目的发布页](https://github.com/taiblock/SonarHub-Desktop/releases)选择标有 `win-x64` 和 `portable` 的发行附件。GitHub 自动生成的 Source code 是源码，不是程序。
2. 核对公告中的 SHA-256，**完整解压**到自己有写入权限的目录。不要在压缩包内直接运行，也不要只取出 EXE。
3. 保留 `portable` 文件夹，双击 `sonar-hub.exe`。打开左侧“本地音乐”，先用自己有权使用的文件试听。
4. 更新前请退出播放器并备份。可移植目录会保存本人的设置、播放记录及手动导入的内容。请勿转发使用过的目录，分享时使用未经打开的原始发行附件。

**检查更新：** 打开“设置 → 系统 → 其他”，点击“查看更新”，仅会在浏览器中打开[本项目的 Releases](https://github.com/taiblock/SonarHub-Desktop/releases)。不会自动下载或安装，也不把第三方脚本提供的地址作为程序更新入口。

若某次发布没有发行附件，请按[源码构建说明](docs/BUILD.md)操作。本项目不提供付费安装或远程激活。发行附件未使用商业代码签名证书，校验哈希只能验证文件是否一致，不是安全担保。

## 你可以做什么

| 场景 | 操作 |
| --- | --- |
| 连续听歌 | 整理收藏与播放列表，查看历史；本地文件可配合同名歌词。 |
| 查看播放详情 | 在经典、沉浸与唱片视图间切换；调整字号、歌词对齐、动效和桌面歌词。无评论时保留清晰的空状态。 |
| 调音 | 从音效入口选择均衡器、音质配方或场景。公开版的空间响应由算法合成，不附真实场地录音。 |
| 调整界面 | 设置浅色、深色与密度。搜索、歌单和音源按钮对齐，常用设置集中在一处。 |
| 自选来源 | 设置 → 音源，仅保留网络导入和本地导入。选取脚本不等于启用；通过网络导入先检查再确认。移除当前源不会自动改用别的脚本。 |

网络导入只接收用户主动输入的 HTTPS 直链，拒绝重定向、过大响应和无效文本。脚本是可执行代码，HTTPS 不能保证脚本安全。请只导入可信且有权使用的文件，不要把账号、Cookie 或令牌放进地址。音枢不提供脚本下载站、地址列表或会员服务。

## 来源和分发边界

这是基于 [lyswhut/lx-music-desktop 2.12.6](https://github.com/lyswhut/lx-music-desktop/tree/323e4bac505da428adae8db6b58039fb2b36b86d) 的独立 Windows 修改版，原作者为 lyswhut 和上游贡献者。本项目不是上游官方版本，也不代表任何音乐平台。请向[本项目](https://github.com/taiblock/SonarHub-Desktop/issues)反馈本版本的问题，隐藏本机路径、账号、音源地址和私人听歌记录。

- [改动及兼容性](docs/CHANGES.md) · [本地构建与验收](docs/BUILD.md) · [第三方组件与许可](docs/COMPONENTS.md)
- [LICENSE](LICENSE) · [NOTICE](NOTICE) · [上游项目协议](https://github.com/lyswhut/lx-music-desktop/blob/323e4bac505da428adae8db6b58039fb2b36b86d/README.md#项目协议) · [原中文条款](licenses/license_zh.txt) · [English](licenses/license_en.txt)

维护者采取非商业运营方针，不因这项声明给 Apache-2.0 代码另加用途限制。请同时阅读上游补充协议和各组件的许可。应用不出售或授予音乐、封面、歌词、评论、平台接口或商标的权利。请遵守适用法律、服务条款与权利人授权，不得以免费、开源、自用或限时删除代替许可。联网功能可能向相关平台发送查询词及请求信息，第三方服务可随时变化。发现权利问题请通过本项目反馈并指明对应文件或版本，勿公开个人数据。
