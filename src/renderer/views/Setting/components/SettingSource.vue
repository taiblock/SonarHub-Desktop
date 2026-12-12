<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div :class="$style.root">
    <dl :class="$style.hub">
      <dt id="setting_source_label">{{ t('setting_source') }}</dt>
      <dd>
        <div :class="$style.actions" role="group" aria-labelledby="setting_source_label">
          <base-btn min :disabled="locked" data-source-import-online @click="manager?.openOnlineImport()">{{ t('user_api__btn_import_online') }}</base-btn>
          <base-btn min outline :disabled="locked" data-source-import-local @click="manager?.handleImport()">{{ t('user_api__btn_import') }}</base-btn>
          <button type="button" :class="$style.manager" :disabled="locked" data-source-manage @click="showManager = true">{{ t('setting_source_manage') }}</button>
        </div>
        <p v-if="status" :class="$style.status" role="status" aria-live="polite" data-source-status>{{ status }}</p>
      </dd>
      <dd>
        <h3 id="setting_source_installed">{{ t('setting_source_group_installed', { count: installed.length }) }}</h3>
        <p v-if="!installed.length" :class="$style.empty" data-source-empty>{{ t('setting_source_empty') }}</p>
        <template v-else>
          <ul id="setting_source_installed_list" :class="$style.rows" aria-labelledby="setting_source_installed" data-source-list>
            <li v-for="api in visible" :key="api.id" :class="$style.cell">
              <button
                type="button" :class="[$style.row, { [$style.rowOn]: api.id === current }]"
                :aria-pressed="api.id === current" :title="api.name" :disabled="locked"
                :data-source-active="api.id === current ? 'true' : null" @click="toggle(api)"
              >
                <span :class="$style.dot" aria-hidden="true" />
                <span :class="$style.name">{{ api.name }}</span>
                <span :class="$style.meta">
                  <em v-if="api.version" :class="$style.version">{{ /^\d/.test(api.version) ? 'v' + api.version : api.version }}</em>
                  <span v-if="api.id === current" :class="$style.inUse">{{ t('setting_source_active') }}</span>
                </span>
              </button>
            </li>
          </ul>
          <button
            v-if="installed.length > 6" type="button" :class="$style.more" :aria-expanded="expanded"
            aria-controls="setting_source_installed_list" data-source-more @click="expanded = !expanded"
          >
            <span :class="[$style.caret, { [$style.caretOpen]: expanded }]" aria-hidden="true" />
            {{ expanded ? t('setting_source_less') : t('setting_source_more', { count: installed.length }) }}
          </button>
        </template>
      </dd>
    </dl>
    <user-api-modal ref="manager" v-model="showManager" @import-busy="locked = $event" @imported="onImported" />
  </div>
</template>

<script>
import { computed, ref, watch } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { userApi } from '@renderer/store'
import UserApiModal from './UserApiModal.vue'

export default {
  name: 'SettingSource',
  components: { UserApiModal },
  setup() {
    const t = useI18n()
    const manager = ref(null)
    const showManager = ref(false)
    const locked = ref(false)
    const expanded = ref(false)
    const status = ref('')
    const recent = ref('')
    const current = computed(() => appSetting['common.apiSource'])
    const priority = api => api.id === current.value ? 0 : api.id === recent.value ? 1 : 2
    const installed = computed(() => [...userApi.list].sort((a, b) => priority(a) - priority(b)))
    const visible = computed(() => expanded.value ? installed.value : installed.value.slice(0, 6))
    watch(() => userApi.list.length, (length, last) => {
      if (length < last) status.value = ''
    })
    function onImported(id) {
      recent.value = id
      status.value = t('user_api_import__saved_inactive')
    }
    function toggle(api) {
      if (locked.value || !userApi.list.some(item => item.id === api.id)) return
      const id = current.value === api.id ? '' : api.id
      updateSetting({ 'common.apiSource': id })
      status.value = id ? t('setting_source_msg_enabled', { name: api.name }) : ''
    }
    return { t, manager, showManager, locked, expanded, status, current, installed, visible, onImported, toggle }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.root { min-width: 0; }
.hub { margin: 0; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.manager {
  border: none;
  border-radius: @radius-control;
  min-height: 26px;
  margin-left: auto;
  padding: 0 6px;
  color: var(--color-primary-dark-200);
  background: none;
  cursor: pointer;
  font-size: var(--den-fs-label);
  &:hover { background: var(--color-hover); }
  &:focus-visible { box-shadow: var(--color-focus-ring); }
}
.status, .empty {
  font-size: var(--den-fs-label);
  color: var(--color-font-label);
  margin: 6px 0;
  line-height: 1.55;
}

.rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cell {
  min-width: 0;
}

.row {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  width: 100%;
  height: 28px;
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
  max-width: 72px;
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

.more {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 6px 0 0;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  font-weight: 500;
  letter-spacing: .02em;
  cursor: pointer;

  &:hover {
    color: var(--color-font);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--color-focus-ring);
    border-radius: @radius-control;
  }
}

.caret {
  width: 0;
  height: 0;
  border-top: 4px solid currentColor;
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
  transform: rotate(-90deg);
  transition: transform @transition-fast;
}

.caretOpen {
  transform: rotate(0deg);
}
</style>
