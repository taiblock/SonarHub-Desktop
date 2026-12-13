<!-- Modified by Sonar Hub contributors, 2026-12-13. See NOTICE. -->
<template>
  <div :class="$style.root">
    <private-catalog
      ref="catalog" :locked="modalLocked || showManager || confirming" @busy="catalogBusy = $event"
      @imported="onImported" @switch="selectInstalled"
    >
      <template #manager>
        <button type="button" :class="$style.manager" :disabled="modalLocked || confirming" aria-haspopup="dialog" aria-controls="source_manager" :aria-expanded="showManager" data-source-manage @click="showManager = true">{{ t('setting_source_manage') }}</button>
      </template>
      <template #imports>
        <div :class="$style.imports">
          <button type="button" :class="$style.manager" :disabled="locked" data-source-import-online @click="manager?.openOnlineImport()">{{ t('user_api__btn_import_online') }}</button>
          <button type="button" :class="$style.manager" :disabled="locked" data-source-import-local @click="manager?.handleImport()">{{ t('user_api__btn_import') }}</button>
        </div>
      </template>
      <template #installed="{ statuses }">
        <dd>
          <h3 id="setting_source_installed">{{ t('setting_source_group_installed', { count: installed.length }) }}</h3>
          <p v-if="!installed.length" :class="$style.empty" data-source-empty>{{ t('setting_source_empty') }}</p>
          <template v-else>
            <ul
              id="setting_source_installed_list" :class="$style.rows" role="radiogroup"
              aria-labelledby="setting_source_installed" data-source-list @keydown="moveFocus"
            >
              <li v-for="api in visible" :key="api.id" :class="$style.cell">
                <button
                  type="button" role="radio" :class="[$style.row, { [$style.rowOn]: api.id === current }]"
                  :aria-checked="api.id === current" :title="rowTitle(api, statuses[api.id])" :disabled="locked"
                  :aria-label="rowTitle(api, statuses[api.id])" :tabindex="api.id === tabStop ? 0 : -1"
                  :data-source-state="api.id === current ? activeState : api.personalOrigin?.playbackPending ? 'file-only' : statuses[api.id]?.code || 'none'"
                  :data-source-active="api.id === current ? 'true' : null" @click="toggle(api)" @focus="focused = api.id"
                >
                  <span :class="$style.dot" aria-hidden="true" />
                  <span :class="$style.name">{{ api.name }}</span>
                  <span :class="$style.meta">
                    <em v-if="api.version" :class="$style.version">{{ formatVersion(api.version) }}</em>
                    <span v-if="api.id === current" :class="$style.inUse">{{ activeLabel }}</span>
                    <span v-if="api.personalOrigin?.playbackPending" :class="$style.badge" data-file-unverified>{{ t('manager_unverified') }}</span>
                    <span v-else-if="api.id !== current && statuses[api.id]" :class="$style.badge">{{ statuses[api.id].label }}</span>
                  </span>
                </button>
              </li>
            </ul>
            <button
              v-if="installed.length > previewLimit" type="button" :class="$style.more"
              :aria-expanded="expanded" aria-controls="setting_source_installed_list" data-source-more @click="expanded = !expanded"
            >
              <span :class="$style.caret" aria-hidden="true" />
              {{ expanded ? t('setting_source_less') : t('setting_source_more', { count: installed.length }) }}
            </button>
          </template>
        </dd>
      </template>
    </private-catalog>
    <user-api-modal
      ref="manager" v-model="showManager" :catalog="catalog?.managerView" :stage-source="stageSource"
      :read-only="catalogBusy || confirming" @catalog-action="handleCatalogAction" @import-busy="modalLocked = $event"
    />
  </div>
</template>

<script>
import { computed, ref, watch, nextTick } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { userApi } from '@renderer/store'
import UserApiModal from './UserApiModal.vue'
import PrivateCatalog from './PrivateCatalog.vue'
import { dialog } from '@renderer/plugins/Dialog'

export default {
  name: 'SettingSource',
  components: { UserApiModal, PrivateCatalog },
  setup() {
    const t = useI18n()
    const manager = ref(null)
    const showManager = ref(false)
    const modalLocked = ref(false)
    const catalogBusy = ref(false)
    const confirming = ref(false)
    const locked = computed(() => modalLocked.value || showManager.value || catalogBusy.value || confirming.value)
    const catalog = ref(null)
    const activeState = computed(() => userApi.status ? 'active' : userApi.message === 'initing' ? 'loading' : 'failed')
    const activeLabel = computed(() => t(userApi.status ? 'setting_source_active' : userApi.message === 'initing' ? 'audition_loading' : 'audition_failed'))
    const recent = ref('')
    const current = computed(() => appSetting['common.apiSource'])
    const priority = api => api.id === current.value ? 0 : api.id === recent.value ? 1 : 2
    const installed = computed(() => [...userApi.list].sort((a, b) => priority(a) - priority(b)))
    const previewLimit = 6
    const expanded = ref(false)
    const focused = ref('')
    const visible = computed(() => expanded.value ? installed.value : installed.value.slice(0, previewLimit))
    const tabStop = computed(() => visible.value.some(api => api.id === focused.value) ? focused.value : visible.value[0]?.id)
    watch(current, id => { focused.value = id })
    watch(() => installed.value.length, n => { if (n <= previewLimit) expanded.value = false })
    const formatVersion = version => /^\d/.test(version) ? 'v' + version : version
    const rowTitle = (api, status) => [
      api.name, formatVersion(api.version), api.personalOrigin?.playbackPending ? t('manager_unverified') : status?.label,
      api.id === current.value ? activeLabel.value + ' · ' + t('setting_source_disable') : t('audition_switch'),
    ].filter(Boolean).join(' · ')
    function moveFocus(event) {
      if (locked.value || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const buttons = [...event.currentTarget.querySelectorAll('button[role="radio"]')]
      const i = buttons.indexOf(event.target)
      if (i < 0) return
      const columns = getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').length
      const next = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - columns, ArrowDown: i + columns, Home: 0, End: buttons.length - 1 }[event.key]
      if (!Number.isInteger(next)) return
      // Moving focus never runs a script. Only Space/Enter (native button click) can request activation.
      event.preventDefault()
      event.stopPropagation()
      buttons[((next % buttons.length) + buttons.length) % buttons.length].focus()
    }
    async function handleCatalogAction(kind, row) {
      if (!showManager.value || catalogBusy.value || confirming.value || modalLocked.value) return
      showManager.value = false
      await nextTick()
      if (locked.value) return
      if (kind === 'online') { manager.value?.openOnlineImport(); return }
      if (kind === 'local') { await manager.value?.handleImport(); return }
      if (kind === 'toggle') { await toggle(row); return }
      await catalog.value?.requestManagerAction(kind, row)
    }
    function selectInstalled(id) {
      const item = userApi.list.find(x => x.id === id)
      if (item && id !== current.value) void toggle(item)
    }
    function stageSource(script, kind) {
      if (!catalog.value) throw Error('Not ready')
      catalog.value.stageExternal(script, kind)
    }
    function onImported(id) { recent.value = id }
    async function toggle(api) {
      if (locked.value || !userApi.list.some(item => item === api)) return
      const before = current.value
      const id = before === api.id ? '' : api.id
      if (id) {
        confirming.value = true
        try {
          if (!await dialog.confirm({ message: (api.personalOrigin?.playbackPending ? t('manager_unverified') + '。' : '') + t('private_repo_activate') })) return
        } finally { confirming.value = false }
      }
      if (locked.value || current.value !== before || !userApi.list.some(item => item === api)) return
      updateSetting({ 'common.apiSource': id })
    }
    return {
      t,
      manager,
      showManager,
      modalLocked,
      catalogBusy,
      confirming,
      catalog,
      locked,
      current,
      installed,
      visible,
      onImported,
      toggle,
      selectInstalled,
      handleCatalogAction,
      stageSource,
      activeLabel,
      activeState,
      previewLimit,
      expanded,
      focused,
      moveFocus,
      tabStop,
      formatVersion,
      rowTitle,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.root { min-width: 0; }
.imports { display: inline-flex; flex-wrap: wrap; gap: 8px; margin-left: auto; min-width: 0; }
.manager {
  border: none;
  border-radius: @radius-control;
  height: var(--set-control-h, var(--den-bar-ctrl-h, 30px));
  padding: 0 2px;
  white-space: nowrap;
  color: var(--color-primary-dark-200);
  background: none;
  cursor: pointer;
  font-size: var(--den-fs-label);
  &:hover { background: var(--color-hover); }
  &:focus-visible { box-shadow: var(--color-focus-ring); }
}
.empty {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
  margin: 0; padding-block: 4px;
  line-height: 1.55;
}

.rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(14rem, calc((100% - 1.5rem) / 3))), 1fr));
  gap: 0 .75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cell {
  min-width: 0;
  container-type: inline-size;
}

.row {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  width: 100%;
  min-height: max(28px, var(--set-control-h, var(--den-bar-ctrl-h, 30px)));
  box-sizing: border-box;
  padding: 0 6px 0 5px;
  margin: 0 0 1px;
  border: 1px solid transparent;
  border-radius: @radius-control;
  background: none;
  color: var(--color-font);
  font-size: var(--den-fs-label);
  text-align: left;
  cursor: pointer;
  transition: background-color @transition-fast, border-color @transition-fast;

  &:hover {
    background-color: var(--color-hover);
  }
  &:focus-visible {
    outline: none;
    border-color: var(--color-primary);
    box-shadow: var(--color-focus-ring);
  }
}

/* 当前使用的源：主色描边 + 名词加粗。不用底色块 ——
   底色块会和「选中的分段控件」撞语义，让人以为整块是控件而非数据行。 */
.rowOn {
  border-color: var(--color-primary);

  .name {
    font-weight: 600;
  }
}

.dot {
  position: relative;
  width: 12px;
  height: 12px;
  border: 1.5px solid var(--color-line-strong);
  border-radius: 50%;
  box-sizing: border-box;
  transition: border-color @transition-fast;

  .rowOn & {
    border-color: var(--color-primary);

    &::after {
      content: '';
      position: absolute;
      inset: 1.5px;
      border-radius: 50%;
      background-color: var(--color-primary);
    }
  }
}

.name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 版本 + 状态 + 「使用中」挤在同一列：名字永远优先拿到宽度 */
.meta {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.version {
  flex: none;
  max-width: min(72px, 28cqi);
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  font-style: normal;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.inUse {
  flex: none;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-label);
  font-weight: 500;
  white-space: nowrap;
}

.row[data-source-state='failed'] .inUse { color: var(--color-danger-fg); }
.badge {
  max-width: 8em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
}
.row[data-source-state='played'] .badge { color: var(--color-primary-dark-200); }
@container (max-width: 15rem) {
  .row:has(.badge, .inUse) .version { display: none; }
  .badge { max-width: 6em; }
}
.more {
  display: inline-flex; align-items: center; gap: 7px; padding: 0; margin: 4px 0 0;
  background: none; border: 0; border-radius: @radius-control; color: var(--color-font-label);
  font-size: var(--den-fs-label); min-height: 22px; cursor: pointer;
  &:hover { color: var(--color-font); }
  &:focus-visible { box-shadow: var(--color-focus-ring); }
}
.caret {
  display: inline-block; flex: none; width: 5px; height: 9px;
  background-color: var(--color-font-label); clip-path: polygon(0 0, 100% 50%, 0 100%);
  .more[aria-expanded='true'] & { transform: rotate(90deg); }
}
</style>
