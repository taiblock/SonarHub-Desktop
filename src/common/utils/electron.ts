// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { shell } from 'electron'


/**
 * 在资源管理器中打开目录
 * @param {string} dir
 */
export const openDirInExplorer = (dir: string) => {
  shell.showItemInFolder(dir)
}


/**
 * 在浏览器打开URL
 * @param {*} url
 */
export const openUrl = async(url: string) => {
  if (!/^https?:\/\//.test(url)) return
  await shell.openExternal(url)
}


// 剪贴板读写已迁移到 @renderer/utils/ipc 的 readClipboardText / writeClipboardText。
// 原因：Electron 44 起渲染进程的 electron 模块不再导出 clipboard（实测导出的只有
// nativeImage / shell / contextBridge / crashReporter / ipcRenderer / sharedTexture /
// webFrame / webUtils 这 8 个），在这里调用会直接抛 TypeError。
// 本文件仍保留在 common 层供主进程侧复用，所以不在此处反向依赖 renderer。


export const encodePath = (path: string) => {
  // https://github.com/lyswhut/lx-music-desktop/issues/963
  // https://github.com/lyswhut/lx-music-desktop/issues/1461
  return path.replaceAll('%', '%25').replaceAll('#', '%23')
}
