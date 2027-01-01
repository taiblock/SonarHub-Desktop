// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import { toRaw } from '@common/utils/vueTools'
import { openSaveDir, showSelectDialog } from '@renderer/utils/ipc'
import { useI18n } from '@renderer/plugins/i18n'
import { filterFileName, toNewMusicInfo, fixNewMusicInfoQuality, filterMusicList } from '@renderer/utils'
import { getListMusics, updateUserList, overwriteListMusics, createUserList } from '@renderer/store/list/action'
import { defaultList, loveList, userLists } from '@renderer/store/list/state'
import useImportTip from '@renderer/utils/compositions/useImportTip'
import { dialog } from '@renderer/plugins/Dialog'


export default () => {
  const t = useI18n()
  const showImportTip = useImportTip()

  const activeJobs = new Set<string>()
  const run = async(action: () => Promise<void>, errorText: string) => {
    if (activeJobs.size) return
    activeJobs.add(errorText)
    try {
      await action()
    } catch {
      void dialog({ message: errorText })
    } finally {
      activeJobs.delete(errorText)
    }
  }

  const handleExportList = async(listInfo: LX.List.MyListInfo) => {
    if (!listInfo) return
    return run(async() => {
      const result = await openSaveDir({
        title: t('lists__export_part_desc'),
        defaultPath: `lx_list_part_${filterFileName(listInfo.name)}.lxmc`,
      })
      if (result.canceled || !result.filePath) return
      await window.lx.worker.main.saveLxConfigFile(result.filePath, {
        type: 'playListPart_v2',
        data: { ...toRaw(listInfo), list: toRaw(await getListMusics(listInfo.id)) },
      })
    }, t('setting__backup_export_failed'))
  }
  const handleImportList = async(listInfo: LX.List.MyListInfo, index: number) => {
    return run(async() => {
      const result = await showSelectDialog({
        title: t('lists__import_part_desc'),
        properties: ['openFile'],
        filters: [
          { name: 'Play List Part', extensions: ['json', 'lxmc'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      })
      if (result.canceled) return
      const filePath = result.filePaths[0]
      if (!filePath) return
      const configData = await window.lx.worker.main.readLxConfigFile(filePath)
      const rawCount = configData?.data?.list?.length
      let listData: LX.ConfigFile.MyListInfoPart['data']
      switch (configData.type) {
        case 'playListPart':
          listData = configData.data
          listData.list = filterMusicList(listData.list.map(m => toNewMusicInfo(m)))
          break
        case 'playListPart_v2':
          listData = configData.data
          listData.list = filterMusicList(listData.list).map(m => fixNewMusicInfoQuality(m))
          break
        default:
          showImportTip(configData.type)
          return
      }

      if (!Array.isArray(listData.list) || !listData.id || typeof listData.name !== 'string' || (rawCount && !listData.list.length)) throw Error('Invalid playlist')
      const targetList = [defaultList, loveList, ...userLists].find(l => l.id == listData.id)
      if (targetList) {
        const confirm = await dialog.confirm({
          message: t('lists__import_part_confirm', { importName: listData.name, localName: targetList.name }),
          cancelButtonText: t('lists__import_part_button_cancel'),
          confirmButtonText: t('lists__import_part_button_confirm'),
        })
        if (confirm) {
          listData.name = targetList.name
          switch (listData.id) {
            case defaultList.id:
            case loveList.id:
              break
            default:
              await updateUserList([
                {
                  name: listData.name,
                  id: listData.id,
                  source: (listData as LX.List.UserListInfo).source,
                  sourceListId: (listData as LX.List.UserListInfo).sourceListId,
                  locationUpdateTime: (targetList as LX.List.UserListInfo).locationUpdateTime,
                },
              ])
              break
          }
          await overwriteListMusics({
            listId: listData.id,
            musicInfos: listData.list,
          })
          return
        }
        listData.id += `__${Date.now()}`
      }
      await createUserList({
        list: listData.list,
        position: index,
        name: listData.name,
        id: listData.id,
        source: (listData as LX.List.UserListInfo).source,
        sourceListId: (listData as LX.List.UserListInfo).sourceListId,
      })
    }, t('setting__backup_import_failed'))
  }

  return {
    handleExportList,
    handleImportList,
  }
}
