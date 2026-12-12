// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { compareVer } from './index'

// P33：0/1/3/7/8/9 对应的主题（绿意盎然 / 蓝田生玉 / 橙黄橘绿 / 月里嫦娥 / 木叶之村 / 新年快乐）已删除，
// 旧存档迁移到这里时统一落到中性白 —— 留着死 id 会让 applyTheme 找不到主题。
// P49：2 / 4 / 5 / 10 也一起落到中性白 —— 它们指向的 yellow（本就不存在）与
// 热情似火 / 重斤球紫 / 粉装玉琢（本轮删除），映射到不存在的 id 等于白映射一次。
// P56：11（青出于黑）/ 12（清热板蓝）同样删除，一起落到中性白。
const oldThemeMap = {
  0: 'default_white',
  1: 'default_white',
  2: 'default_white',
  3: 'default_white',
  4: 'default_white',
  10: 'default_white',
  5: 'default_white',
  6: 'grey',
  11: 'default_white',
  12: 'default_white',
  13: 'black',
  7: 'default_white',
  8: 'default_white',
  9: 'default_white',
} as const

// 启动、旧版存档和新版备份都可能引用已下架的内置主题。只匹配固定 ID，不按显示名称过滤用户主题。
const retiredThemeIds = new Set(['ming', 'blue2', 'jade', 'steel', 'blue_plus', 'auto', 'china_ink'])
export const migrateThemeSelection = (setting: Partial<LX.AppSetting>) => {
  const next = { ...setting }
  for (const key of ['theme.id', 'theme.lightId', 'theme.darkId'] as const) {
    if (retiredThemeIds.has(next[key] ?? '')) next[key] = key === 'theme.darkId' ? 'black' : 'default_white'
  }
  return next
}

export default (setting: any): Partial<LX.AppSetting> => {
  setting = { ...setting }

  // 迁移 v2.0.0 之前的配置
  if (compareVer(setting.version, '2.0.0') < 0) {
    // 迁移列表滚动位置设置 ~0.18.3
    if (setting.list?.scroll) {
      let scroll = setting.list.scroll
      setting.list.isSaveScrollLocation &&= scroll.enable
      delete setting.list.scroll
    }

    // 修正拼写问题 v1.8.2 及以前
    if (setting.player?.isShowLyricTransition != null) {
      setting.player.isShowLyricTranslation = setting.player.isShowLyricTransition
      delete setting.player.isShowLyricTransition
    }

    // 迁移v1.19.0之前的主题设置
    if (setting.themeId != null) {
      setting.theme = {
        id: setting.themeId,
      }
      delete setting.themeId
    }

    if (setting.tray?.isShow != null) setting.tray.enable = setting.tray?.isShow

    setting['common.windowSizeId'] = setting.windowSizeId
    setting['common.startInFullscreen'] = setting.startInFullscreen
    setting['common.langId'] = setting.langId
    setting['common.apiSource'] = setting.apiSource
    setting['common.sourceNameType'] = setting.sourceNameType
    setting['common.font'] = setting.font
    setting['common.isShowAnimation'] = setting.isShowAnimation
    setting['common.randomAnimate'] = setting.randomAnimate
    setting['common.isAgreePact'] = setting.isAgreePact
    setting['common.controlBtnPosition'] = setting.controlBtnPosition

    setting['player.togglePlayMethod'] = setting.player?.togglePlayMethod
    setting['player.isShowTaskProgess'] = setting.player?.isShowTaskProgess
    setting['player.volume'] = setting.player?.volume
    setting['player.isMute'] = setting.player?.isMute
    setting['player.mediaDeviceId'] = setting.player?.mediaDeviceId
    setting['player.isMediaDeviceRemovedStopPlay'] = setting.player?.isMediaDeviceRemovedStopPlay
    setting['player.isShowLyricTranslation'] = setting.player?.isShowLyricTranslation
    setting['player.isShowLyricRoma'] = setting.player?.isShowLyricRoma
    setting['player.isS2t'] = setting.player?.isS2t
    setting['player.isPlayLxlrc'] = setting.player?.isPlayLxlrc
    setting['player.isSavePlayTime'] = setting.player?.isSavePlayTime
    setting['player.audioVisualization'] = setting.player?.audioVisualization
    setting['player.waitPlayEndStop'] = setting.player?.waitPlayEndStop
    setting['player.waitPlayEndStopTime'] = setting.player?.waitPlayEndStopTime
    setting['player.autoSkipOnError'] = setting.player?.autoSkipOnError

    setting['playDetail.isZoomActiveLrc'] = setting.playDetail?.isZoomActiveLrc
    setting['playDetail.isShowLyricProgressSetting'] = setting.playDetail?.isShowLyricProgressSetting
    setting['playDetail.style.fontSize'] = setting.playDetail?.style?.fontSize
    setting['playDetail.style.align'] = setting.playDetail?.style?.align

    setting['desktopLyric.enable'] = setting.desktopLyric?.enable
    setting['desktopLyric.isLock'] = setting.desktopLyric?.isLock
    setting['desktopLyric.isAlwaysOnTop'] = setting.desktopLyric?.isAlwaysOnTop
    setting['desktopLyric.isAlwaysOnTopLoop'] = setting.desktopLyric?.isAlwaysOnTopLoop
    setting['desktopLyric.width'] = setting.desktopLyric?.width
    setting['desktopLyric.height'] = setting.desktopLyric?.height
    setting['desktopLyric.x'] = setting.desktopLyric?.x
    setting['desktopLyric.y'] = setting.desktopLyric?.y
    setting['desktopLyric.isLockScreen'] = setting.desktopLyric?.isLockScreen
    setting['desktopLyric.isDelayScroll'] = setting.desktopLyric?.isDelayScroll
    setting['desktopLyric.isHoverHide'] = setting.desktopLyric?.isHoverHide
    setting['desktopLyric.style.font'] = setting.desktopLyric?.style?.font
    if (setting.desktopLyric?.style?.fontSize) setting['desktopLyric.style.fontSize'] = setting.desktopLyric.style.fontSize / 100 * 16
    setting['desktopLyric.style.opacity'] = setting.desktopLyric?.style?.opacity
    setting['desktopLyric.style.isZoomActiveLrc'] = setting.desktopLyric?.style?.isZoomActiveLrc

    setting['list.isClickPlayList'] = setting.list?.isClickPlayList
    setting['list.isShowAlbumName'] = setting.list?.isShowAlbumName
    setting['list.isShowSource'] = setting.list?.isShowSource
    setting['list.isSaveScrollLocation'] = setting.list?.isSaveScrollLocation
    setting['list.addMusicLocationType'] = setting.list?.addMusicLocationType

    setting['download.enable'] = setting.download?.enable
    setting['download.savePath'] = setting.download?.savePath
    setting['download.fileName'] = setting.download?.fileName
    setting['download.maxDownloadNum'] = setting.download?.maxDownloadNum
    setting['download.isDownloadLrc'] = setting.download?.isDownloadLrc
    setting['download.lrcFormat'] = setting.download?.lrcFormat
    setting['download.isEmbedPic'] = setting.download?.isEmbedPic
    setting['download.isEmbedLyric'] = setting.download?.isEmbedLyric
    setting['download.isUseOtherSource'] = setting.download?.isUseOtherSource

    setting['search.isShowHotSearch'] = setting.search?.isShowHotSearch
    setting['search.isShowHistorySearch'] = setting.search?.isShowHistorySearch
    setting['search.isFocusSearchBox'] = setting.search?.isFocusSearchBox

    setting['network.proxy.enable'] = setting.network?.proxy?.enable
    setting['network.proxy.host'] = setting.network?.proxy?.host
    setting['network.proxy.port'] = setting.network?.proxy?.port

    setting['tray.enable'] = setting.tray?.enable
    setting['tray.themeId'] = setting.tray?.themeId


    setting['sync.enable'] = setting.sync?.enable
    setting['sync.port'] = setting.sync?.port

    setting['theme.id'] = oldThemeMap[setting.theme?.id as keyof typeof oldThemeMap]
    setting['theme.lightId'] = oldThemeMap[setting.theme?.lightId as keyof typeof oldThemeMap]
    setting['theme.darkId'] = oldThemeMap[setting.theme?.darkId as keyof typeof oldThemeMap]

    setting['odc.isAutoClearSearchInput'] = setting.odc?.isAutoClearSearchInput
    setting['odc.isAutoClearSearchList'] = setting.odc?.isAutoClearSearchList

    setting.version = '2.0.0'
  }

  // 迁移 v2.2.0 之前的设置数据
  if (compareVer(setting.version, '2.1.0') < 0) {
    setting['sync.erver.port'] = setting['sync.port']
    setting.version = '2.1.0'
  }

  return migrateThemeSelection(setting)
}
