<!-- Modified by Sonar Hub contributors, 2026-12-16. See NOTICE. -->
<template lang="pug">
dt#backup {{ $t('setting__backup') }}
dd
  h3#backup_part {{ $t('setting__backup_part') }}
  div(:class="$style.controls")
    base-btn.btn(min :disabled="backupBusy" @click="handleImportPlayList") {{ $t('setting__backup_part_import_list') }}
    base-btn.btn(min :disabled="backupBusy" @click="handleExportPlayList") {{ $t('setting__backup_part_export_list') }}
    base-btn.btn(min :disabled="backupBusy" @click="handleImportSetting") {{ $t('setting__backup_part_import_setting') }}
    base-btn.btn(min :disabled="backupBusy" @click="handleExportSetting") {{ $t('setting__backup_part_export_setting') }}
  span(:class="$style.status" role="status" aria-live="polite") {{ backupSection === 'part' ? backupStatus : '' }}
dd
  h3#backup_all {{ $t('setting__backup_all') }}
  div(:class="$style.controls")
    base-btn.btn(min :disabled="backupBusy" @click="handleImportAllData") {{ $t('setting__backup_all_import') }}
    base-btn.btn(min :disabled="backupBusy" @click="handleExportAllData") {{ $t('setting__backup_all_export') }}
  span(:class="$style.status" role="status" aria-live="polite") {{ backupSection === 'all' ? backupStatus : '' }}
dd
  h3#backup_other {{ $t('setting__backup_other') }}
  div(:class="$style.controls")
    base-btn.btn(min :disabled="backupBusy" @click="handleExportPlayListToText") {{ $t('setting__backup_other_export_list_text') }}
    base-btn.btn(min :disabled="backupBusy" @click="handleExportPlayListToCsv") {{ $t('setting__backup_other_export_list_csv') }}
  span(:class="$style.status" role="status" aria-live="polite") {{ backupSection === 'other' ? backupStatus : '' }}
</template>

<script>
import { ref, toRaw } from '@common/utils/vueTools'
import { toNewMusicInfo, filterMusicList, fixNewMusicInfoQuality } from '@renderer/utils'
import { showSelectDialog, openSaveDir, updateSetting } from '@renderer/utils/ipc'
import { dialog } from '@renderer/plugins/Dialog'
import useImportTip from '@renderer/utils/compositions/useImportTip'
import { useI18n } from '@renderer/plugins/i18n'
import { getListMusics, overwriteListFull, overwriteListMusics } from '@renderer/store/list/action'
import { LIST_IDS } from '@common/constants'
import { defaultList, loveList, userLists } from '@renderer/store/list/state'
import { withoutSourceSettings } from './sourceBackup'
import { mergePlaylistBackup } from './playlistBackup'
import { appSetting } from '@renderer/store/setting'
import migrateSetting, { migrateThemeSelection } from '@common/utils/migrateSetting'

export default {
  name: 'SettingBackup',
  setup() {
    const t = useI18n()
    const showImportTip = useImportTip()
    const backupBusy = ref(false)
    const backupStatus = ref('')
    const backupSection = ref('part')
    const run = async(kind, action, section = 'part') => {
      if (backupBusy.value) return
      backupBusy.value = true
      backupSection.value = section
      backupStatus.value = t('setting__backup_busy')
      try {
        const completed = await action()
        backupStatus.value = completed ? t(kind === 'import' ? 'setting__backup_import_done' : 'setting__backup_export_done') : ''
      } catch {
        backupStatus.value = t(kind === 'import' ? 'setting__backup_import_failed' : 'setting__backup_export_failed')
      } finally {
        backupBusy.value = false
      }
    }

    const getAllLists = async() => {
      const headers = [defaultList, loveList, ...userLists].map(info => ({ ...toRaw(info) }))
      const lists = []
      // Bounded IPC instead of one serial round trip per playlist or an
      // unbounded burst; preserve backup order even on out-of-order reads.
      for (let i = 0; i < headers.length; i += 4) {
        const batch = await Promise.all(headers.slice(i, i + 4).map(async info => ({
          ...info, list: toRaw(await getListMusics(info.id)),
        })))
        lists.push(...batch)
      }
      return lists
    }

    const loadLists = async(doc, legacy, full) => {
      const convert = legacy
        ? rows => filterMusicList(rows.map(m => toNewMusicInfo(m)))
        : rows => filterMusicList(rows).map(m => fixNewMusicInfoQuality(m))
      if (doc.type === 'defautlList' || (legacy && full && doc.defaultList)) {
        const old = full ? doc.defaultList : doc.data
        const musicInfos = convert(old.list)
        if (old.list.length && !musicInfos.length) throw Error('Invalid playlist')
        await overwriteListMusics({ listId: LIST_IDS.DEFAULT, musicInfos })
        return
      }
      const data = mergePlaylistBackup(await getAllLists(), full ? doc.playList : doc.data, convert)
      await overwriteListFull(data)
    }
    const restore = async(kind, title, filterName) => run('import', async() => {
      const result = await showSelectDialog({
        title: t(title),
        properties: ['openFile'],
        filters: [{ name: filterName, extensions: ['json', 'lxmc'] }, { name: 'All Files', extensions: ['*'] }],
      })
      if (result.canceled || !result.filePaths[0]) return false
      const doc = await window.lx.worker.main.readLxConfigFile(result.filePaths[0])
      const supported = {
        playlist: ['defautlList', 'playList', 'playList_v2'],
        all: ['allData', 'allData_v2'],
        settings: ['setting', 'setting_v2'],
      }
      if (!supported[kind].includes(doc?.type)) {
        showImportTip(doc?.type)
        return false
      }
      const legacy = !doc.type.endsWith('_v2')
      const settings = kind === 'all' ? doc.setting : doc.data
      if (kind !== 'playlist' && (!settings || typeof settings !== 'object' || Array.isArray(settings))) throw Error('Invalid settings')
      const migrated = kind === 'playlist' ? null : (legacy ? migrateSetting(settings) : migrateThemeSelection(settings))
      if (kind !== 'settings') {
        const confirm = await dialog.confirm({
          message: t('setting__backup_part_import_list_confirm'),
          cancelButtonText: t('cancel_button_text'),
          confirmButtonText: t('confirm_button_text'),
        })
        if (!confirm) return false
        await loadLists(doc, legacy, kind === 'all')
      }
      if (kind !== 'playlist') {
        await updateSetting(withoutSourceSettings(migrated))
      }
      return true
    }, kind === 'all' ? 'all' : 'part')
    const archive = async(title, defaultPath, getData, section = 'part') => run('export', async() => {
      const result = await openSaveDir({ title: t(title), defaultPath })
      if (result.canceled || !result.filePath) return false
      await window.lx.worker.main.saveLxConfigFile(result.filePath, await getData())
      return true
    }, section)
    const exportText = async extension => run('export', async() => {
      const merge = await dialog.confirm({
        message: t('setting__backup_other_export_list_text_confirm'),
        cancelButtonText: t('cancel_button_text'),
        confirmButtonText: t('confirm_button_text'),
      })
      const title = t('setting__backup_other_export_dir')
      let path
      if (merge) {
        const result = await openSaveDir({ title, defaultPath: 'lx_list_all.' + extension })
        if (result.canceled || !result.filePath) return false
        path = result.filePath
        if (!path.toLowerCase().endsWith('.' + extension)) path += '.' + extension
      } else {
        const result = await showSelectDialog({ title, properties: ['openDirectory'] })
        if (result.canceled || !result.filePaths[0]) return false
        path = result.filePaths[0]
      }
      const lists = await getAllLists()
      if (extension === 'txt') await window.lx.worker.main.exportPlayListToText(path, lists, merge)
      else await window.lx.worker.main.exportPlayListToCSV(path, lists, merge, [t('music_name'), t('music_singer'), t('music_album')].join(',') + '\n')
      return true
    }, 'other')

    return {
      backupSection,
      backupBusy,
      backupStatus,
      handleImportAllData: async() => restore('all', 'setting__backup_all_import_desc', 'Setting'),
      handleImportPlayList: async() => restore('playlist', 'setting__backup_part_import_list_desc', 'Play List'),
      handleImportSetting: async() => restore('settings', 'setting__backup_part_import_setting_desc', 'Setting'),
      handleExportPlayList: async() => archive('setting__backup_part_export_list_desc', 'lx_list.lxmc', async() => ({
        type: 'playList_v2', data: await getAllLists(),
      })),
      handleExportSetting: async() => archive('setting__backup_part_export_setting_desc', 'lx_setting_v2.lxmc', () => ({
        type: 'setting_v2', data: withoutSourceSettings(appSetting),
      })),
      handleExportAllData: async() => archive('setting__backup_all_export_desc', 'lx_datas_v2.lxmc', async() => ({
        type: 'allData_v2', setting: withoutSourceSettings(appSetting), playList: await getAllLists(),
      }), 'all'),
      handleExportPlayListToText: async() => exportText('txt'),
      handleExportPlayListToCsv: async() => exportText('csv'),
    }
  },
}
</script>

<style lang="less" module>
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}
.status {
  display: block;
  color: var(--color-font);
  font-size: var(--den-fs-body, 13px);
  line-height: 1.45;
  &:not(:empty) { margin-top: 6px; }
  font-weight: 400;
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
