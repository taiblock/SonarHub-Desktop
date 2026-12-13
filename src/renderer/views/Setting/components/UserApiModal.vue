<!-- Modified by Sonar Hub contributors, 2026-12-13. See NOTICE. -->
<template>
  <teleport to="#root">
    <dialog
      id="source_manager" ref="panel" :class="$style.manager" aria-labelledby="source_manager_title"
      data-source-manager @cancel.prevent="handleClose" @click.self="handleClose" @keydown.esc.stop
    >
      <header :class="$style.header">
        <h2 id="source_manager_title">{{ $t('user_api__title') }}</h2>
        <button
          type="button" data-manager-close :class="$style.closeBtn" :aria-label="$t('btn_close')" @click="handleClose"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </button>
      </header>
      <div :class="$style.bar" role="group" :aria-label="$t('user_api__title')">
        <button
          type="button" data-manager-installed :aria-pressed="!candidates" @click="selectTab(false)"
        >{{ $t('setting_source_group_installed', { count: apiList.length }) }}</button>
        <button
          type="button" data-manager-candidates :aria-pressed="candidates" @click="selectTab(true)"
        >{{ $t('setting_source_group_available', { count: catalog?.rows.length || 0 }) }}</button>
        <span v-if="readOnly" role="status" :class="$style.status">{{ catalog?.note || $t('setting_source_paths_loading') }}</span>
      </div>
      <section :class="$style.content">
        <template v-if="candidates">
          <ul v-if="catalog?.rows.length" :class="$style.list" class="scroll" data-manager-pending>
            <li v-for="row in catalog.rows" :key="row.key" :class="$style.listItem">
              <div :class="$style.listLeft">
                <h3 :title="row.title">{{ row.title }} <span v-if="row.version">{{ row.version }}</span></h3>
                <p :title="row.key">{{ row.key }}</p>
              </div>
              <span v-if="row.state" :class="$style.badge">{{ row.state }}</span>
              <button
                type="button" :class="$style.action" :disabled="readOnly || catalog.editing" data-manager-trial
                @click="act('trial', row)"
              >{{ $t('audition_action') }}</button>
            </li>
          </ul>
          <div v-else :class="$style.empty" data-manager-empty>
            <strong>{{ $t(catalog?.hasPath ? 'manager_no_pending' : 'manager_no_path') }}</strong>
            <button
              type="button" :class="$style.action" :disabled="readOnly" data-manager-setup
              @click="act(catalog?.hasPath && !catalog.editing ? 'fetch' : 'path')"
            >{{ $t(catalog?.hasPath && !catalog.editing ? 'setting_source_fetch' : 'setting_source_path_add') }}</button>
          </div>
        </template>
        <template v-else>
          <ul v-if="apiList.length" :class="$style.list" class="scroll" data-manager-list>
            <li v-for="api in apiList" :key="api.id" :class="[$style.listItem, { [$style.active]: current === api.id }]">
              <div :class="$style.listLeft">
                <h3>
                  {{ api.name }}
                  <span v-if="api.version">{{ /^\d/.test(api.version) ? 'v' + api.version : api.version }}</span>
                  <span v-if="api.author">{{ api.author }}</span>
                  <span v-if="api.personalOrigin?.playbackPending" data-file-unverified>{{ $t('manager_unverified') }}</span>
                </h3>
                <p v-if="api.description" :title="api.description">{{ api.description }}</p>
                <base-checkbox
                  :id="'user_api_' + api.id" v-model="api.allowShowUpdateAlert" :class="$style.checkbox"
                  :disabled="readOnly || removing" :label="$t('user_api__allow_show_update_alert')"
                  @change="handleChangeAllowUpdateAlert(api, $event)"
                />
              </div>
              <template v-if="removeTarget === api">
                <span :class="$style.badge">{{ $t('manager_remove') }}</span>
                <button
                  type="button" data-manager-remove-cancel :class="$style.action" :disabled="removing"
                  @click="removeTarget = null"
                >{{ $t('btn_cancel') }}</button>
                <button
                  type="button" data-manager-remove-confirm :class="[$style.action, $style.danger]"
                  :disabled="readOnly || removing" @click="handleRemove(api)"
                >{{ $t('btn_confirm') }}</button>
              </template>
              <template v-else>
                <span v-if="current === api.id" :class="$style.badge">{{ $t(userApi.status ? 'setting_source_active' : userApi.message === 'initing' ? 'audition_loading' : 'audition_failed') }}</span>
                <button
                  type="button" :class="$style.action" data-manager-toggle :disabled="readOnly || removing"
                  @click="act('toggle', api)"
                >{{ $t(current === api.id ? 'setting_source_disable' : 'audition_switch') }}</button>
                <button
                  type="button" :class="[$style.action, $style.muted]" :disabled="readOnly || removing" data-manager-remove
                  :aria-label="$t('user_api__btn_remove') + ' · ' + api.name" @click="removeTarget = api"
                >{{ $t('user_api__btn_remove') }}</button>
              </template>
            </li>
          </ul>
          <div v-else :class="$style.empty" data-manager-empty>
            <strong>{{ $t('manager_no_installed') }}</strong>
            <button
              v-if="catalog?.rows.length" type="button" data-manager-go-candidates :class="$style.action" @click="selectTab(true)"
            >{{ $t('setting_source_group_available', { count: catalog.rows.length }) }}</button>
            <button
              v-else type="button" :class="$style.action" :disabled="readOnly" data-manager-setup
              @click="act(catalog?.hasPath && !catalog.editing ? 'fetch' : 'path')"
            >{{ $t(catalog?.hasPath && !catalog.editing ? 'setting_source_fetch' : 'setting_source_path_add') }}</button>
          </div>
        </template>
      </section>
      <footer :class="$style.footer">
        <p v-if="problem" role="alert" :class="$style.danger">{{ problem }}</p>
        <p v-else>{{ $t('manager_notice') }}</p>
        <div :class="$style.actions">
          <base-btn min outline :disabled="readOnly || removing" data-manager-online @click="act('online')">{{ $t('user_api__btn_import_online') }}</base-btn>
          <base-btn min outline :disabled="readOnly || removing" data-manager-local @click="act('local')">{{ $t('user_api__btn_import') }}</base-btn>
          <base-btn
            v-if="catalog?.newCount && !catalog.editing" min :disabled="readOnly || removing"
            data-manager-import :title="$t('manager_import_hint')" @click="act('import')"
          >{{ $t('batch_import') }} · {{ catalog.newCount }}</base-btn>
          <base-btn
            v-else-if="catalog?.hasPath && !catalog.editing" min :disabled="readOnly || removing"
            data-manager-update @click="act('update')"
          >{{ $t('auto_action') }}</base-btn>
        </div>
      </footer>
    </dialog>
  </teleport>
  <user-api-online-import-modal :show="isShowOnlineImportModal" :import-source="stageCandidate" @update:show="setOnlineImport" />
</template>

<script>
import { removeUserApi, showSelectDialog, setAllowShowUserApiUpdateAlert } from '@renderer/utils/ipc'
import { open } from 'node:fs/promises'
import { getSourceScriptText, MAX_IMPORT_BYTES } from './sourceImport'
import { userApi } from '@renderer/store'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { computed, ref } from '@common/utils/vueTools'
import { dialog } from '@renderer/plugins/Dialog'

import UserApiOnlineImportModal from './UserApiOnlineImportModal.vue'

export default {
  components: {
    UserApiOnlineImportModal,
  },
  props: {
    catalog: { type: Object, default: null },
    readOnly: Boolean,
    stageSource: { type: Function, required: true },
    modelValue: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue', 'import-busy', 'catalog-action'],
  expose: ['handleImport', 'openOnlineImport'],
  setup() {
    const isShowOnlineImportModal = ref(false)
    const apiList = computed(() => userApi.list)

    return {
      userApi,
      apiList,
      appSetting,
      isShowOnlineImportModal,
    }
  },
  data: () => ({ importBusy: false, candidates: false, removing: false, problem: '', removeTarget: null }),
  computed: {
    current() { return this.appSetting['common.apiSource'] },
  },
  watch: {
    modelValue(open) {
      this.problem = ''
      this.removeTarget = null
      if (open) this.candidates = !this.apiList.length && !!this.catalog?.rows.length
      void this.$nextTick(() => {
        const panel = this.$refs.panel
        if (!panel?.isConnected || open !== this.modelValue) return
        if (!open) { if (panel.open) panel.close(); return }
        if (!panel.open) panel.showModal()
        panel.querySelector('button[aria-pressed="true"]')?.focus({ preventScroll: true })
      })
    },
  },
  methods: {
    selectTab(pending) {
      if (this.removing) return
      this.candidates = pending
      this.removeTarget = null
      this.problem = ''
    },
    act(kind, row) {
      if (!this.modelValue || this.importBusy || this.removing || this.readOnly) return
      this.$emit('catalog-action', kind, row)
    },
    setOnlineImport(show) {
      this.isShowOnlineImportModal = show
      this.$emit('import-busy', show || this.importBusy)
    },
    openOnlineImport() {
      if (!this.importBusy) this.setOnlineImport(true)
    },
    stageCandidate(script, kind = 'online') {
      if (this.userApi.list.length >= 20) throw Error(this.$t('user_api__max_tip'))
      this.stageSource(script, kind)
      this.handleClose()
    },
    async handleLocalFile(filePath) {
      if (!/\.js$/i.test(filePath)) throw new Error(this.$t('user_api_import__invalid_file'))
      const file = await open(filePath, 'r')
      try {
        const info = await file.stat()
        if (!info.isFile() || info.size > MAX_IMPORT_BYTES) throw new Error(this.$t('user_api_import__invalid_file'))
        const bytes = Buffer.alloc(info.size + 1)
        let length = 0
        while (length < bytes.length) {
          const { bytesRead } = await file.read(bytes, length, bytes.length - length, length)
          if (!bytesRead) break
          length += bytesRead
        }
        if (length !== info.size) throw new Error(this.$t('user_api_import__invalid_file'))
        this.stageCandidate(getSourceScriptText(bytes.subarray(0, length)), 'local')
      } finally {
        await file.close()
      }
    },
    async handleImport() {
      if (this.importBusy || this.isShowOnlineImportModal) return
      if (this.userApi.list.length >= 20) {
        this.$dialog({
          message: this.$t('user_api__max_tip'),
          confirmButtonText: this.$t('ok'),
        })
        return
      }
      this.importBusy = true
      this.$emit('import-busy', true)
      try {
        const result = await showSelectDialog({
          title: this.$t('user_api__import_file'),
          properties: ['openFile'],
          filters: [{ name: 'Sonar Hub 音源脚本 / JavaScript', extensions: ['js'] }],
        })
        if (result.canceled || !result.filePaths[0]) return
        await this.handleLocalFile(result.filePaths[0])
      } catch (err) {
        void dialog(this.$t('user_api_import__failed', { message: err.message }))
      } finally {
        this.importBusy = false
        this.$emit('import-busy', false)
      }
    },
    async handleRemove(api) {
      if (!api || this.readOnly || this.removing || this.removeTarget !== api || !this.apiList.includes(api)) return
      this.removing = true
      this.problem = ''
      try {
        const remaining = await removeUserApi([api.id])
        userApi.list = remaining
        if (appSetting['common.apiSource'] === api.id) updateSetting({ 'common.apiSource': '' })
        this.removeTarget = null
      } catch {
        this.problem = this.$t('private_repo_savefailed')
      } finally { this.removing = false }
    },
    handleClose() {
      if (this.removing) return
      this.$emit('update:modelValue', false)
    },
    handleChangeAllowUpdateAlert(api, enable) {
      void setAllowShowUserApiUpdateAlert(api.id, enable)
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.manager {
  position: fixed; inset: 0; padding: 0; margin: auto; min-width: 0;
  width: min(620px, 94vw); max-width: 94vw; max-height: min(86vh, 660px);
  box-sizing: border-box; background: var(--color-canvas); color: var(--color-font);
  border: 1px solid var(--color-line-strong); border-radius: @radius-dialog;
  box-shadow: @elevation-3; overflow: hidden; font-size: var(--den-fs-body);
  &[open] { display: flex; flex-direction: column; }
  &::backdrop { background: rgba(10, 15, 25, .27); }
  button:focus-visible { box-shadow: var(--color-focus-ring); outline: 1px solid var(--color-primary); outline-offset: -2px; }
}
.header, .bar, .listItem, .actions {
  display: flex; align-items: center; gap: 8px; flex: none; min-width: 0;
}
.header {
  padding: 5px 8px 5px 15px; background: var(--color-panel); border-bottom: 1px solid var(--color-line);
  h2 { flex: 1; margin: 0; font-weight: 600; line-height: 1.4; font-size: var(--den-fs-title); }
}
.closeBtn, .action, .bar button {
  min-height: 28px; padding: 2px 9px; background: transparent; color: var(--color-font);
  font-size: var(--den-fs-label); border: 1px solid transparent;
  border-radius: @radius-control; cursor: pointer; white-space: nowrap;
  &:disabled { opacity: .55; cursor: default; }
  &:hover:not(:disabled) { background: var(--color-hover); }
}
.closeBtn { display: grid; place-items: center; padding: 0; width: 28px; }
.bar {
  flex-wrap: wrap; padding: 10px 14px; gap: 4px;
  button[aria-pressed='true'] { color: var(--color-primary-dark-200); background: var(--color-selected); border-color: var(--color-line); font-weight: 600; }
}
.status { flex: 1; margin-left: auto; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.content { min-height: 0; margin: 0 14px; display: flex; flex: 1 1 auto; overflow: hidden; border: 1px solid var(--color-line); border-radius: @radius-control; }
.list {
  flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; max-height: min(44vh, 402px);
  min-width: 0; min-height: 0; padding: 0; margin: 0; list-style: none; scrollbar-width: thin;
}
.listItem {
  flex-wrap: wrap; gap: 5px 7px; padding: 8px 10px 8px 12px; border-bottom: 1px solid var(--color-line);
  &:last-child { border-bottom: none; }
  &:hover { background: var(--color-hover); }
  &.active { background: var(--color-selected); box-shadow: inset 2px 0 0 var(--color-primary); }
}
.listLeft {
  min-width: 0; flex: 1 1 150px;
  h3 { font-weight: 500; line-height: 1.5; margin: 0; color: var(--color-font); }
  p, h3 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  p { margin: 1px 0 0; }
  h3 span { margin-left: 6px; font-weight: 400; }
}
.listLeft p, .status, .muted, .footer p, .listLeft span, .checkbox { color: var(--color-font-label); font-size: var(--den-fs-label); line-height: 1.5; }
.checkbox { margin-top: 4px; }
.action { border-color: var(--color-line-strong); color: var(--color-primary-dark-200); }
.muted { border-color: transparent; color: var(--color-font-label); }
.badge { max-width: 40%; overflow-wrap: anywhere; font-size: var(--den-fs-label); color: var(--color-primary-dark-200); }
.empty {
  flex: 1; min-width: 0; min-height: 95px; padding: 14px; display: flex; align-items: center;
  flex-direction: column; justify-content: center; gap: 11px; text-align: center; line-height: 1.5;
  strong { font-weight: 500; }
}
.footer {
  padding: 9px 14px 13px; flex: none;
  p { margin: 0 0 9px; }
}
.actions { gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.danger, .footer .danger { color: var(--color-danger-fg); }
@media (max-height: 430px) {
  .manager { max-height: 96vh; overflow-y: auto; }
  .bar, .footer { padding: 5px 10px; }
  .content { min-height: 86px; }
}
</style>
