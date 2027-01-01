<!-- M5 · 本地音乐库。
     这一页只管「扫哪些文件夹、扫到哪一步、扫出多少」。
     歌曲本身不在这里展示 —— 它们落在固定 id 的列表里，点「打开音乐库」
     直接进入现有列表页，播放/收藏/排序/搜索/同步全部是现成能力。
     这样本地音乐不是一个孤岛功能，而是列表系统的一个数据源。 -->
<template>
  <div ref="dom_root" :class="$style.local">
    <div :class="$style.header">
      <h2 :class="$style.title">{{ $t('local_music') }}</h2>
      <div :class="$style.headerActions">
        <button
          type="button"
          :class="$style.ghostBtn"
          data-localmusic-open
          @click="handleOpenLibrary"
        >{{ $t('local_music__open_library') }}</button>
        <button
          type="button"
          :class="$style.primaryBtn"
          data-localmusic-rescan
          :disabled="state.scanning || state.folders.length === 0"
          @click="handleRescan"
        >{{ state.scanning ? $t('local_music__scanning') : $t('local_music__rescan') }}</button>
      </div>
    </div>

    <div ref="dom_scroll" :class="$style.scroll">
      <p :class="$style.intro">{{ $t('local_music__intro') }}</p>

      <section :class="$style.section" data-localmusic-folders>
        <div :class="$style.sectionHead">
          <h3 :class="$style.sectionTitle">{{ $t('local_music__folders') }}</h3>
          <button
            type="button"
            :class="$style.textBtn"
            data-localmusic-add
            @click="handleAdd"
          >+ {{ $t('local_music__add_folder') }}</button>
        </div>

        <ul v-if="state.folders.length" :class="$style.folderList">
          <li v-for="folder in state.folders" :key="folder" :class="$style.folder" :data-localmusic-folder="folder">
            <svg :class="$style.folderIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3.5 6.8A1.8 1.8 0 0 1 5.3 5h4l2 2.2h7.4a1.8 1.8 0 0 1 1.8 1.8v8.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8Z" />
            </svg>
            <span :class="$style.folderPath" :title="folder">{{ folder }}</span>
            <button
              type="button"
              :class="$style.removeBtn"
              :data-localmusic-remove="folder"
              :aria-label="$t('local_music__remove_folder')"
              @click="handleRemove(folder)"
            >×</button>
          </li>
        </ul>
        <common-empty-state
          v-else
          data-localmusic-empty
          icon="folder"
          :title="$t('local_music__empty_title')"
          :hint="$t('local_music__empty_hint')"
        />
      </section>

      <section :class="$style.section" data-localmusic-status>
        <div :class="$style.sectionHead">
          <h3 :class="$style.sectionTitle">{{ $t('local_music__status') }}</h3>
          <span v-if="state.lastScan" :class="$style.sectionHint">
            {{ $t('local_music__last_scan', { time: lastScanText }) }}
          </span>
          <span v-else :class="$style.sectionHint">{{ $t('local_music__never_scanned') }}</span>
        </div>

        <div v-if="state.scanning" :class="$style.progress" data-localmusic-progress>
          <div :class="$style.progressTrack">
            <div :class="$style.progressFill" :style="{ width: progressPercent + '%' }" />
          </div>
          <span :class="$style.progressText">
            {{ $t('local_music__progress', { phase: phaseText, done: state.progress.done, total: state.progress.total }) }}
          </span>
        </div>

        <div v-if="state.lastResult" :class="$style.stats" data-localmusic-stats>
          <div :class="$style.stat" data-localmusic-stat="total">
            <span :class="$style.statValue">{{ state.lastResult.total }}</span>
            <span :class="$style.statLabel">{{ $t('local_music__stat_total') }}</span>
          </div>
          <div :class="$style.stat" data-localmusic-stat="added">
            <span :class="$style.statValue">{{ state.lastResult.added }}</span>
            <span :class="$style.statLabel">{{ $t('local_music__stat_added') }}</span>
          </div>
          <div :class="$style.stat" data-localmusic-stat="changed">
            <span :class="$style.statValue">{{ state.lastResult.changed }}</span>
            <span :class="$style.statLabel">{{ $t('local_music__stat_changed') }}</span>
          </div>
          <div :class="$style.stat" data-localmusic-stat="unchanged">
            <span :class="$style.statValue">{{ state.lastResult.unchanged }}</span>
            <span :class="$style.statLabel">{{ $t('local_music__stat_unchanged') }}</span>
          </div>
          <div :class="$style.stat" data-localmusic-stat="removed">
            <span :class="$style.statValue">{{ state.lastResult.removed }}</span>
            <span :class="$style.statLabel">{{ $t('local_music__stat_removed') }}</span>
          </div>
          <div :class="$style.stat" data-localmusic-stat="failed">
            <span :class="[$style.statValue, { [$style.statWarn]: state.lastResult.failed > 0 }]">{{ state.lastResult.failed }}</span>
            <span :class="$style.statLabel">{{ $t('local_music__stat_failed') }}</span>
          </div>
        </div>
        <p v-else-if="!state.scanning" :class="$style.hint">{{ $t('local_music__status_hint') }}</p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { useRouter } from '@common/utils/vueRouter'
import { LOCAL_MUSIC_LIST_ID } from '@renderer/utils/localMusicLibrary'
import useScrollTitle from '@renderer/utils/useScrollTitle'
import {
  addLocalFolder,
  localMusicState as state,
  removeLocalFolder,
  rescanLocalMusic,
} from '@renderer/store/localMusic'

const t = useI18n()
const router = useRouter()
const dom_scroll = ref(null)
const dom_root = ref(null)

useScrollTitle(computed(() => t('local_music')), dom_root)

const progressPercent = computed(() => {
  const { done, total } = state.progress
  return total ? Math.min(100, Math.round(done / total * 100)) : 0
})

const phaseText = computed(() => ({
  scanning: t('local_music__phase_scanning'),
  parsing: t('local_music__phase_parsing'),
  saving: t('local_music__phase_saving'),
})[state.progress.phase] ?? '')

const lastScanText = computed(() => {
  if (!state.lastScan) return ''
  const d = new Date(state.lastScan)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
})

const handleAdd = async() => {
  await addLocalFolder()
}

const handleRemove = (folder) => {
  removeLocalFolder(folder)
}

const handleRescan = async() => {
  await rescanLocalMusic()
}

const handleOpenLibrary = () => {
  void router.push({ path: '/list', query: { id: LOCAL_MUSIC_LIST_ID } })
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.local {
  display: flex;
  flex-flow: column nowrap;
  height: 100%;
  min-width: 0;
  overflow: hidden;
}

.header {
  display: flex;
  flex: none;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: @space-4;
  padding: @space-4 @space-4;
  border-bottom: 1px solid var(--color-line);
}

.title {
  margin: 0;
  font-size: var(--den-fs-head);
  font-weight: 600;
}

.headerActions {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-2;
}

.primaryBtn,
.ghostBtn,
.textBtn {
  flex: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: var(--den-fs-body);
  line-height: 1;
  transition: background-color @duration-1 ease, border-color @duration-1 ease;
}

.primaryBtn,
.ghostBtn {
  padding: 8px 14px;
  border: 1px solid transparent;
}

.primaryBtn {
  // 用项目既有的选中态按钮变量（= 主色 alpha-600）。
  // 初版写了 --color-button-primary-* 那组名字，本项目根本没定义，
  // 结果「主按钮」渲染成白底描边，和旁边的 ghost 按钮分不出来。
  color: var(--color-button-font-selected);
  background: var(--color-button-background-selected);
  &:hover:not(:disabled) { background: var(--color-primary); }
  &:disabled { opacity: .45; cursor: not-allowed; }
}

.ghostBtn {
  color: var(--color-font);
  background: transparent;
  border-color: var(--color-line);
  &:hover { background: var(--color-hover); }
}

.textBtn {
  padding: 5px 8px;
  color: var(--color-primary);
  background: transparent;
  &:hover { background: var(--color-hover); }
}

.scroll {
  flex: 1;
  min-height: 0;
  padding: @space-4;
  overflow: auto;
}

.intro {
  margin: 0 0 @space-4;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  line-height: 1.6;
}

.section {
  margin-bottom: @space-6;
  padding: @space-4;
  border: 1px solid var(--color-line);
  border-radius: 8px;
  background: var(--color-content-background);
}

.sectionHead {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  justify-content: space-between;
  gap: @space-3;
  margin-bottom: @space-3;
}

.sectionTitle {
  margin: 0;
  font-size: var(--den-fs-body);
  font-weight: 600;
}

.sectionHint {
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
}

.folderList {
  display: flex;
  flex-flow: column nowrap;
  gap: @space-1;
  margin: 0;
  padding: 0;
  list-style: none;
}

.folder {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-25;
  padding: @space-2 @space-3;
  border-radius: 6px;
  background: var(--color-hover);
}

.folderIcon {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--color-primary);
}

.folderPath {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--color-font);
  font-size: var(--den-fs-body);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.removeBtn {
  flex: none;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 4px;
  color: var(--color-font-label);
  background: transparent;
  cursor: pointer;
  font-size: 16px; // 展示级：图标字形按钮，不参与密度
  line-height: 1;
  &:hover { color: var(--color-font); background: var(--color-selected); }
}

.hint {
  margin: 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.6;
}

.progress {
  display: flex;
  flex-flow: column nowrap;
  gap: @space-2;
  margin-bottom: @space-4;
}

.progressTrack {
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--color-hover);
}

.progressFill {
  height: 100%;
  border-radius: 2px;
  background: var(--color-primary);
  transition: width @duration-1 linear;
}

.progressText {
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  .mixin-tabular-readout();
}

.stats {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: @space-2;
}

.stat {
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  gap: @space-1;
  padding: @space-3 @space-1;
  border-radius: 6px;
  background: var(--color-hover);
}

.statValue {
  color: var(--color-font);
  font-size: 18px; // 展示级：统计大数字，不参与密度
  .mixin-tabular-readout();
  font-weight: 600;
}

.statWarn {
  color: var(--color-danger-fg, var(--color-primary));
}

.statLabel {
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  white-space: nowrap;
}
</style>
