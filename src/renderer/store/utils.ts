// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// import { getListFromState } from './list'
// import { downloadList } from './download'


// export const getList = (listId: string | null): LX.Download.ListItem[] | LX.Music.MusicInfo[] => {
//   return listId == 'download' ? downloadList : getListFromState(listId)
// }
import { encodePath, isUrl } from '@common/utils/common'
import { joinPath } from '@common/utils/nodejs'
import { markRaw, shallowReactive } from '@common/utils/vueTools'
import { getThemes as getTheme } from '@renderer/utils/ipc'
import { createStateColors, createButtonDisabledColors } from '@common/theme/utils'
import { qualityList, themeInfo, themeShouldUseDarkColors } from './index'
import { appSetting } from './setting'

export const assertApiSupport = (source: LX.Source): boolean => {
  return source == 'local' || qualityList.value[source] != null
}

export const buildBgUrl = (originUrl: string, dataPath: string): string => {
  return isUrl(originUrl)
    ? `url(${originUrl})`
    : `url(${encodePath(joinPath(dataPath, originUrl).replaceAll('\\', '/'))})`
}

export const getThemes = (callback: (themeInfo: LX.ThemeInfo) => void) => {
  if (themeInfo.themes.length) {
    callback(themeInfo)
    return
  }
  void getTheme().then(info => {
    themeInfo.themes = markRaw(info.themes)
    themeInfo.userThemes = shallowReactive(info.userThemes)
    themeInfo.dataPath = info.dataPath
    callback(themeInfo)
  })
}
export const buildThemeColors = (theme: LX.Theme, dataPath: string) => {
  if (theme.isCustom && theme.config.extInfo['--background-image'] != 'none') {
    theme = copyTheme(theme)
    theme.config.extInfo['--background-image'] = buildBgUrl(theme.config.extInfo['--background-image'], dataPath)
  }
  const colors: Record<string, string> = {
    ...theme.config.themeColors,
    ...theme.config.extInfo,
    // L2：与主进程 getTheme 同一套推导，明暗各一套，保证两个窗口状态色一致
    ...createStateColors(theme.isDark),
    ...createButtonDisabledColors(theme.isDark),
  }

  return colors
}

export const copyTheme = (theme: LX.Theme): LX.Theme => {
  return {
    ...theme,
    config: {
      ...theme.config,
      extInfo: { ...theme.config.extInfo },
      themeColors: { ...theme.config.themeColors },
    },
  }
}

/**
 * 把「设置里保存的主题」重新铺到当前窗口。
 *
 * 为什么需要它：首屏那套颜色来自 index.html —— 它在窗口创建时把 URL 里的 theme 参数
 * 直接写进 :root。而 URL 是**创建时的快照**，渲染层 reload 之后不会更新，
 * 于是画面停在旧主题上、appSetting['theme.id'] 却已经指向新主题，两边不一致。
 * （开发期按 F5、HMR 整页重载都会撞上；线上换主题后若触发重载同样会撞上。）
 *
 * 放在初始化里跑一次，代价是一帧，换来的是「设置里是什么，看到的就该是什么」。
 */
export const reapplySavedTheme = () => {
  applyTheme(appSetting['theme.id'], appSetting['theme.lightId'], appSetting['theme.darkId'], '')
}

export const findTheme = (themeInfo: LX.ThemeInfo, id: string): LX.Theme | undefined => {
  let theme = themeInfo.themes.find(theme => theme.id == id)
  if (theme) return theme
  theme = themeInfo.userThemes.find(theme => theme.id == id)
  return theme
}

export const applyTheme = (id: string, lightId: string, darkId: string, dataPath: string) => {
  getThemes((themeInfo) => {
    // dataPath 允许留空：主题列表拉回来时 themeInfo 里已经带了正确值。
    // 调用方（尤其是初始化时）往往还不知道数据目录，逼它传等于逼它抄一遍 getThemes。
    dataPath = dataPath || themeInfo.dataPath
    let themeId = id == 'auto'
      ? themeShouldUseDarkColors.value
        ? darkId
        : lightId
      : id

    let theme = findTheme(themeInfo, themeId)
    if (!theme) {
      // 旧存档里可能存着已删除的主题 id（P33 删了 6 张）——兜底到中性白 / 黑灯瞎火，
      // 少这一层的话 applyTheme 会拿到 undefined 直接崩在 buildThemeColors 里
      themeId = id == 'auto' && themeShouldUseDarkColors.value ? 'black' : 'default_white'
      theme = findTheme(themeInfo, themeId)!
    }
    window.setTheme(buildThemeColors(theme, dataPath))
  })
}
