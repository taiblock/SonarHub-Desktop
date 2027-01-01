// Modified by Sonar Hub contributors, 2026-12-12. Upstream attribution: NOTICE.
import { getPlatformEnv } from './platformEnv'
import { DEFAULT_APPLICATION_ICON } from './appIcon'

// AT-013：原来这里 `import path from 'node:path'` / `os from 'node:os'` 并直接读 process.platform。
// 这三个在 Android WebView 里都不存在，而默认设置是渲染层最先加载的模块 —— 拿掉这层依赖之后，
// 同一份 defaultSetting 在 Electron 与 WebView 里都能求值。桌面侧取值逐字节不变（见 a013 探针）。
const platformEnv = getPlatformEnv()

const isMac = platformEnv.platform == 'darwin'
const isWin = platformEnv.platform == 'win32'

const defaultSetting: LX.AppSetting = {
  version: '2.1.0',

  'common.windowSizeId': 3,
  'common.fontSize': 16,
  'common.density': 'standard',
  'common.startInFullscreen': false,
  'common.langId': null,
  'common.apiSource': '',
  'common.sourceNameType': 'alias',
  'common.font': '',
  'common.isShowAnimation': true,
  'common.randomAnimate': true,
  // P47：许可协议弹窗已移除，这个键在运行时不再有消费者。保留它有三个理由：
  // ① 老用户备份/云端设置里带着 isAgreePact，migrateSetting 还要把它搬进来，删键会留下孤儿字段；
  // ② 设置类型定义与备份兼容性都按「只增不删」处理，删键等于让旧备份恢复时报缺字段；
  // ③ 门禁 p5-i18n 拿它与 P5 基线做差集，删键会直接判「擅自改基线」。
  'common.isAgreePact': false,
  'common.controlBtnPosition': isMac ? 'left' : 'right',
  'common.playBarProgressStyle': 'mini',
  'common.playBarPlayBtnsPosition': 'right',
  'common.iconStyle': 'sonar',
  'common.applicationIcon': DEFAULT_APPLICATION_ICON,
  'common.sourceRepos': '',
  'common.sourceRepoAuto': false,
  'common.sourceInstallOrigins': '',
  'common.transparentWindow': !isMac,
  // R2：tryAutoUpdate（零消费）/ showChangeLog（更新日志弹窗）/ startupAutoPlay
  // （启动自动出声）三个设置已随更新子系统与静默播放一起移除。

  'player.togglePlayMethod': 'listLoop',
  // P47：默认从 128k 提到 320k。这是全软件对音质影响最大、而用户最少去改的一个值 ——
  // 上游把 128k 当默认，等于新装用户默认听的是压缩最狠的档，后面无论怎么调 EQ 都补不回来。
  // 不直接给 flac 的理由：flac 会先探一次无损地址，音源不支持时才回落到 320k/128k，
  // 首播延迟与失败率都更高；320k 在兼容性上和 128k 同级，是「稳定能听到的最好一档」。
  // getPlayQuality 自带回落：音源没有 320k 时仍然取 128k，所以这个改动不会让任何歌播不出来。
  'player.playQuality': '320k',
  'player.isShowTaskProgess': true,
  'player.isShowStatusBarLyric': false,
  'player.volume': 1,
  'player.powerSaveBlocker': true,
  'player.isMute': false,
  'player.playbackRate': 1,
  'player.preservesPitch': true,
  'player.isMaxOutputChannelCount': false,
  'player.mediaDeviceId': 'default',
  'player.isMediaDeviceRemovedStopPlay': false,
  'player.isShowLyricTranslation': false,
  'player.isShowLyricRoma': false,
  'player.isSwapLyricTranslationAndRoma': false,
  'player.isS2t': false,
  'player.isPlayLxlrc': !isMac,
  'player.isSavePlayTime': false,
  'player.audioVisualization': false,
  'player.waitPlayEndStop': true,
  'player.waitPlayEndStopTime': '',
  'player.autoSkipOnError': true,
  'player.hoverPreload': false,
  'player.isAutoCleanPlayedList': false,
  'player.soundEffect.convolution.fileName': '',
  'player.soundEffect.convolution.mainGain': 10,
  'player.soundEffect.convolution.sendGain': 0,
  // M2：均衡器总开关（对齐 Alger 的 EQ bypass）。默认开 —— 「装了不用」比
  // 「装了要先去开一下才生效」代价大。关掉时十段增益推到 0，曲线本身留在设置里。
  'player.soundEffect.biquadFilter.enable': true,
  'player.soundEffect.biquadFilter.hz31': 0,
  'player.soundEffect.biquadFilter.hz62': 0,
  'player.soundEffect.biquadFilter.hz125': 0,
  'player.soundEffect.biquadFilter.hz250': 0,
  'player.soundEffect.biquadFilter.hz500': 0,
  'player.soundEffect.biquadFilter.hz1000': 0,
  'player.soundEffect.biquadFilter.hz2000': 0,
  'player.soundEffect.biquadFilter.hz4000': 0,
  'player.soundEffect.biquadFilter.hz8000': 0,
  'player.soundEffect.biquadFilter.hz16000': 0,
  'player.soundEffect.panner.enable': false,
  'player.soundEffect.panner.soundR': 5,
  'player.soundEffect.panner.speed': 25,
  // P36：声场宽度。value 存 0–20，除 10 得到 0–2（10 = 原样，默认不开）
  'player.soundEffect.width.enable': false,
  'player.soundEffect.width.value': 10,
  // P36：黑胶。存 0–20，除 20 得到 0–1 强度（0 = 关闭）
  'player.soundEffect.vinyl.amount': 0,
  // P45：暖化 / 低频补偿 / 耳机串扰。都存 0–20，除 20 得到 0–1（0 = 整级旁路）
  'player.soundEffect.warmth.amount': 0,
  'player.soundEffect.bass.amount': 0,
  'player.soundEffect.crossfeed.amount': 0,
  // P45：机型校准档案。'off' 时整级旁路，等价于改造前的链路
  'player.soundEffect.calibration.profile': 'off',
  'player.soundEffect.pitchShifter.playbackRate': 1,

  'playDetail.isZoomActiveLrc': false,
  'playDetail.isShowLyricProgressSetting': false,
  'playDetail.style.fontSize': 140,
  'playDetail.style.align': 'center',
  'playDetail.isDelayScroll': true,
  // P26：借鉴 Folia「歌词动画样式 · 通用」的四项，默认值全部等于改造前的写死值，
  // 因此不选任何一档时观感与 P25 完全一致（基线像素零漂移）
  'playDetail.style.font': 'system',
  'playDetail.style.lineGap': 'normal',
  'playDetail.style.fade': 'normal',
  'playDetail.style.isActiveBold': true,
  // Keep classic as the default. Vinyl motion is separate from lyric effects and opt-in.
  'playDetail.layout': 'classic',
  'playDetail.vinyl.spin': false,
  // P37：歌词舞台（Folia 式逐词动画）。off = 原来的歌词列表，默认关，零回归
  'playDetail.stage.mode': 'off',
  // P38：舞台动效（漂浮几何 / 光尘 / 逐词绽放 + 推镜）。
  // 和 mode 正交：mode 决定字怎么排，fx 决定画面里还有什么在动
  'playDetail.stage.fx': 'off',

  'desktopLyric.enable': false,
  'desktopLyric.isLock': false,
  'desktopLyric.isAlwaysOnTop': false,
  'desktopLyric.isAlwaysOnTopLoop': false,
  'desktopLyric.isShowTaskbar': false,
  'desktopLyric.audioVisualization': false,
  'desktopLyric.fullscreenHide': true,
  'desktopLyric.pauseHide': true,
  'desktopLyric.width': 450,
  'desktopLyric.height': 300,
  'desktopLyric.x': null,
  'desktopLyric.y': null,
  'desktopLyric.isLockScreen': isWin,
  'desktopLyric.isDelayScroll': true,
  'desktopLyric.scrollAlign': 'center',
  'desktopLyric.isHoverHide': false,
  'desktopLyric.direction': 'horizontal',
  'desktopLyric.style.align': 'center',
  'desktopLyric.style.font': '',
  'desktopLyric.style.fontSize': 20,
  'desktopLyric.style.lineGap': 15,
  'desktopLyric.style.lyricUnplayColor': 'rgba(255, 255, 255, 1)',
  'desktopLyric.style.lyricPlayedColor': 'rgba(7, 197, 86, 1)',
  'desktopLyric.style.lyricShadowColor': 'rgba(0, 0, 0, 0.18)',
  // 'desktopLyric.style.fontWeight': false,
  'desktopLyric.style.opacity': 95,
  'desktopLyric.style.ellipsis': false,
  'desktopLyric.style.isZoomActiveLrc': false,
  'desktopLyric.style.isFontWeightFont': true,
  'desktopLyric.style.isFontWeightLine': true,
  'desktopLyric.style.isFontWeightExtended': true,

  'list.isClickPlayList': false,
  'list.isShowSource': true,
  'list.isSaveScrollLocation': true,
  'list.addMusicLocationType': 'top',
  'list.actionButtonsVisible': false,

  // M5：本地音乐库。文件夹清单存在设置里，歌曲本体走列表系统，
  // 不另起一套存储 —— 这样播放/收藏/排序/搜索全部复用既有能力。
  'localMusic.folders': [],
  'localMusic.lastScan': 0,
  'download.enable': false,
  'download.isSavePathGroupByListName': false,
  'download.savePath': platformEnv.join(platformEnv.homedir(), 'Desktop'),
  'download.fileName': '歌名 - 歌手',
  'download.maxDownloadNum': 3,
  'download.skipExistFile': true,
  'download.isDownloadLrc': false,
  'download.isDownloadLxLrc': true,
  'download.isDownloadTLrc': false,
  'download.isDownloadRLrc': false,
  'download.lrcFormat': 'utf8',
  'download.isEmbedPic': true,
  'download.isEmbedLyric': false,
  'download.isEmbedLyricLx': true,
  'download.isEmbedLyricT': false,
  'download.isEmbedLyricR': false,
  'download.isUseOtherSource': false,

  'search.isShowHotSearch': false,
  'search.isShowHistorySearch': false,
  'search.isFocusSearchBox': false,

  'network.proxy.enable': false,
  'network.proxy.host': '',
  'network.proxy.port': '',

  'tray.enable': false,
  // 'tray.isToTray': false,
  'tray.themeId': 1,

  'sync.mode': 'server',
  'sync.enable': false,
  'sync.server.port': '23332',
  'sync.server.maxSsnapshotNum': 5,
  'sync.client.host': '',

  'openAPI.enable': false,
  'openAPI.port': '23330',
  'openAPI.bindLan': false,

  // P33：底座默认是 green，那张主题已删，默认改到中性白；自动档的亮色一侧同理
  'theme.id': 'default_white',
  'theme.lightId': 'default_white',
  'theme.darkId': 'black',

  'odc.isAutoClearSearchInput': false,
  'odc.isAutoClearSearchList': false,

}


// P33：这里原来在一二月强切 happy_new_year 皮肤 —— 那张主题已删，且「换肤」是用户的选择，
// 不该由日期替用户决定，整段去掉。

export default defaultSetting

