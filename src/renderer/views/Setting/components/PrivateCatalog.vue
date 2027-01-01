<!-- Modified by Sonar Hub contributors, 2026-12-13. Private profile only; see NOTICE. -->
<template>
  <section :class="$style.root" aria-labelledby="setting_source_label">
    <dl :class="$style.hub">
      <dt id="setting_source_label">{{ t('setting_source') }}</dt>
      <dd>
        <div :class="[$style.bar, $style.actions]" role="group" aria-labelledby="setting_source_label">
          <base-btn min :class="$style.primaryFetch" :disabled="!canRead" :title="t('setting_source_fetch_hint')" data-source-action="fetch" @click="refresh(true)">{{ t('setting_source_fetch') }}</base-btn>
          <base-btn min :disabled="!canRead" :title="t('setting_source_test_hint')" data-source-action="test" @click="testPage">{{ t('setting_source_test') }}</base-btn>
          <base-btn min :disabled="!canRead" :title="t('setting_source_update_hint')" data-source-action="update" @click="refresh(true, true)">{{ t('setting_source_update') }}</base-btn>
          <slot name="manager" />
          <base-btn
            min :class="$style.oneClick" :disabled="!canRead || !!autoPlan" data-source-action="auto"
            :title="t('auto_hint')" :aria-expanded="!!autoPlan" @click="refresh(true, false, true)"
          >{{ t('auto_action') }}</base-btn>
          <button v-if="busy && !saving" type="button" :class="$style.link" data-source-stop @click="stop">{{ t('btn_cancel') }}</button>
        </div>
        <p v-if="note" ref="feedbackRef" :class="$style.status" data-source-status data-source-feedback aria-live="polite" role="status">{{ note }}</p>
        <p v-for="msg in reports" :key="msg" :class="$style.warning" role="alert">{{ msg }}</p>
      </dd>
      <dd :class="$style.directory">
        <h3 id="personal-source-title" :title="t('private_repo_title')">{{ t('setting_source_paths') }}</h3>
        <div :class="$style.paths" data-source-paths>
          <div v-for="repo in repos" :key="repo" :class="$style.path">
            <button
              type="button" :class="$style.pathName" :title="repoWebUrl(repo)" :aria-label="repoWebUrl(repo)"
              :aria-expanded="showUrl === repo" data-source-path-name @click="showUrl = showUrl === repo ? '' : repo"
            >{{ repo }}</button>
            <button
              type="button" :class="$style.remove" :disabled="locked || saving || testing || !!busy || editing" :data-source-path-remove="repo"
              :title="t('setting_source_path_remove')" :aria-label="t('setting_source_path_remove') + ': ' + repo" @click="remove(repo)"
            >×</button>
          </div>
          <button
            v-if="!editing && repos.length < MAX_SOURCE_REPOS" ref="addRef" type="button" :class="$style.pathAdd"
            :disabled="locked || testing || saving || !!busy" data-source-path-add @click="edit"
          >{{ t('setting_source_path_add') }}</button>
          <slot name="imports" />
        </div>
        <a v-if="showUrl && repos.includes(showUrl)" :class="$style.address" :href="repoWebUrl(showUrl)" rel="noopener noreferrer" data-source-address>{{ repoWebUrl(showUrl) }}</a>
        <div v-if="editing" :class="[$style.bar, $style.editor]" @keydown.esc.stop="cancelEdit">
          <base-input
            ref="inputRef" :class="$style.input" :placeholder="t('setting_source_path_placeholder')" :aria-label="t('setting_source_path_placeholder')"
            :model-value="draft" :disabled="locked" :maxlength="512" data-source-path-input @update:model-value="draft = $event" @submit="add"
          />
          <base-btn min :disabled="locked || !draft.trim()" data-source-path-save @click="add">{{ t('btn_confirm') }}</base-btn>
          <base-btn min outline data-source-path-cancel @click="cancelEdit">{{ t('btn_cancel') }}</base-btn>
        </div>
        <div :class="$style.foot">
          <p :class="$style.tip">{{ t(repos.length ? 'setting_source_path_tip' : 'setting_source_path_first') }}</p>
          <label :class="$style.auto" :title="t('setting_source_fetch_hint')">
            <input data-source-auto type="checkbox" :checked="enabled" :disabled="locked || saving || testing || !!busy || editing" @change="setAuto($event.target.checked)">
            {{ t('private_repo_auto') }}
          </label>
        </div>
      </dd>
      <slot name="installed" :statuses="statuses" />
      <dd v-if="shownFiles.length || autoPlan || batchVisible">
        <header :class="$style.bar">
          <button
            type="button" :class="$style.toggle" data-source-available-toggle :aria-expanded="openList"
            aria-controls="setting_source_available_list" :disabled="testing || saving || !!busy || !!review" @click="openList = !openList"
          >
            <span :class="$style.caret" aria-hidden="true" />
            {{ t('setting_source_group_available', { count: shownFiles.length }) }}
          </button>
          <base-btn
            min outline :disabled="locked || testing || saving || !!busy || !batchFiles.length || editing" data-source-action="audition"
            :aria-expanded="batchVisible" :title="t('batch_hint')" @click="openBatch"
          >{{ t('batch_action') }}</base-btn>
          <base-btn
            min :disabled="locked || testing || saving || !!busy || !batchFiles.length || editing"
            data-source-action="import-batch" :title="t('manager_import_hint')" @click="importChecked"
          >{{ t('batch_import') }}</base-btn>
        </header>
        <p v-if="batchFiles.length && !autoPlan && !busy" :class="$style.hint" data-import-hint>{{ t('manager_import_hint') }}</p>
        <div v-if="autoPlan" :class="$style.approval" data-auto-scope>
          <strong>{{ t('auto_count', { add: autoPlan.add, changed: autoPlan.changed }) }}</strong>
          <p :class="$style.hint">{{ t('auto_consent') }}</p>
          <p :class="$style.credit">
            <a href="https://incompetech.com/music/royalty-free/?isrc=USUAN1400011" rel="noopener noreferrer">Monkeys Spinning Monkeys · Kevin MacLeod</a>
            <span> · </span><a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener noreferrer">CC BY 4.0</a>
            <span> · 128k · {{ t('auto_clip') }}</span>
          </p>
          <details>
            <summary>{{ t('batch_files') }}</summary>
            <ul class="scroll">
              <li v-for="item in autoPlan.candidates" :key="item.key">
                <span>{{ item.key }}</span> <code>{{ item.previous ? item.previous.slice(0, 10) + ' → ' : '' }}{{ item.sha.slice(0, 10) }}</code>
              </li>
            </ul>
          </details>
          <div ref="confirmRef" :class="$style.bar">
            <base-btn min :disabled="locked || !!busy || saving || testing" data-auto-confirm @click="confirmAutomatic">{{ t('auto_confirm') }}</base-btn>
            <base-btn min outline data-auto-cancel @click="cancelPlan">{{ t('btn_cancel') }}</base-btn>
          </div>
        </div>
        <source-audition
          v-if="batchVisible" ref="batchRef" :candidate="batchCandidate" :batch-files="batchFiles" :batch-priority="batchPriority" :disabled="locked || saving"
          @dismiss="closeReview" @working="testing = $event" @batch-ready="batchCount = $event"
          @batch-next="rememberDeferred" @batch-row="reportBatch" @batch-saving="saving = $event" @batch-saved="saveBatchResult"
        />
        <ul v-show="openList" id="setting_source_available_list" ref="listRoot" :class="$style.list" data-source-available>
          <li v-for="file in shownFiles" :key="file.key" :data-verified="canImport(file) ? 'true' : null">
            <div :class="$style.file">
              <span :class="$style.name" :title="file.info?.name || file.title">{{ file.info?.name || file.title }}</span>
              <span v-if="file.info?.version" :class="$style.meta">{{ file.info.version }}</span>
              <div :class="$style.steps">
                <button type="button" :class="$style.link" :disabled="locked || testing || saving || !!busy || editing || (file.external && !!file.installedId)" :data-source-inspect="file.path" @click="inspect(file, true)">{{ t('private_repo_inspect') }}</button>
                <button type="button" :class="$style.step" :disabled="locked || testing || saving || !!busy || editing || (file.external && !!file.installedId)" :data-source-audition="file.path" @click="inspect(file, false)">
                  {{ t('audition_action') }}
                </button>
                <button
                  v-if="!binding(file) || isNew(file)" type="button" :class="$style.step" :disabled="!canImport(file)"
                  :title="canImport(file) ? '' : t('audition_required')" data-source-save @click="saveReview"
                >{{ t(binding(file) ? 'private_repo_replace' : 'audition_import') }}</button>
                <span v-else :class="$style.tag">{{ t('setting_source_installed') }}</span>
                <button
                  v-if="binding(file)" type="button" :class="[$style.step, { [$style.active]: isActive(file) }]"
                  :disabled="isActive(file) || locked || !!busy || testing || saving" :data-source-switch="file.path" @click="switchTo(file)"
                >{{ isActive(file) ? activeLabel : t('audition_switch') }}</button>
              </div>
            </div>
            <div :class="$style.detail">
              <span :class="$style.subtitle" :title="file.external ? file.title : file.repo + '/' + file.path">{{ file.external ? file.title : file.repo + '/' + file.path }}</span>
              <span
                v-if="batchRows.has(file.key)" :data-batch-result="batchRows.get(file.key).code"
                :class="[$style.outcome, batchRows.get(file.key).code === 'PASS' ? $style.passed : $style.meta]"
              >{{ batchRows.get(file.key).text }}</span>
              <span v-else-if="unchecked(file)" :class="$style.meta" data-file-unverified>{{ t('manager_unverified') }}</span>
              <span v-else-if="file.error" :class="$style.warning">{{ reason(file.error) }}</span>
              <span v-else-if="canImport(file)" :class="$style.passed">{{ t('audition_valid') }}</span>
              <span v-else-if="isNew(file)" :class="$style.badge">{{ t('private_repo_changed') }}</span>
              <span v-else-if="file.info" :class="$style.meta">{{ t('private_repo_passed') }}</span>
            </div>
            <template v-if="review?.file.key === file.key">
              <source-audition
                :key="review.file.key + review.file.sha" :candidate="review" :disabled="saving || locked"
                :preview="preview" @dismiss="closeReview" @proof="proof = $event" @working="testing = $event"
              />
              <p v-if="blocked && !binding(file)" :class="$style.warning" role="alert">{{ blocked }}</p>
              <p v-else-if="blocked && isNew(file)" :class="$style.warning" role="alert">{{ blocked }}</p>
            </template>
          </li>
        </ul>
      </dd>
    </dl>
  </section>
</template>

<script>
import { createHash } from 'node:crypto'
import SourceAudition from './SourceAudition.vue'
import { computed, ref, watch, onBeforeUnmount, toRaw, nextTick } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { userApi } from '@renderer/store'
import { importUserApi, updateUserApi, autoPersonalAudition, cancelPersonalAudition, checkPersonalFiles, cancelPersonalFiles } from '@renderer/utils/ipc'
import { runAutoUpdate } from './autoUpdate'
import {
  MAX_SOURCE_REPOS, normalizeRepoPath, parseRepoList, joinRepoList, repoWebUrl,
  discoverFiles, inspectSource, mapLimited, clearSourceCache, bindingsFor,
} from '@renderer/utils/sourceHub'

export default {
  name: 'PrivateCatalog',
  components: { SourceAudition },
  props: { locked: Boolean },
  emits: ['busy', 'imported', 'switch'],
  expose: ['stageExternal', 'managerView', 'requestManagerAction'],
  setup(props, { emit }) {
    const t = useI18n()
    const repos = computed(() => parseRepoList(appSetting['common.sourceRepos']))
    const enabled = computed(() => appSetting['common.sourceRepoAuto'])
    const bindings = computed(() => bindingsFor(appSetting['common.sourceInstallOrigins'], userApi.list, repos.value))
    const binding = file => file.external
      ? (userApi.list.some(x => x.id === file.installedId) ? { id: file.installedId, sha: file.sha } : null)
      : bindings.value.find(x => x.key === file.key)
    const isNew = file => !!binding(file) && binding(file).sha !== file.sha
    const files = ref([])
    const listRoot = ref(null)
    const external = ref(null)
    const preview = ref(false)
    const proof = ref(null)
    const testing = ref(false)
    const shownFiles = computed(() => external.value ? [external.value, ...files.value] : files.value)
    const busy = ref('')
    const note = ref('')
    const feedbackRef = ref(null)
    const reports = ref([])
    const review = ref(null)
    const saving = ref(false)
    const editing = ref(false)
    const draft = ref('')
    const showUrl = ref('')
    const openList = ref(false)
    const addRef = ref(null)
    const inputRef = ref(null)
    const canRead = computed(() => !!repos.value.length && !props.locked && !testing.value && !saving.value && !busy.value && !editing.value)
    const reason = e => t('private_repo_' + ({
      TREE: 'invalid',
      FORMAT: 'invalid',
      FILE: 'invalid',
      TRUNCATED: 'truncated',
      TOO_BIG: 'large',
      TIMEOUT: 'timeout',
      NOT_FOUND: 'missing',
      RATE: 'rate',
      HASH: 'hash',
      INCOMPLETE: 'hash',
      BUDGET: 'budget',
      CANCELLED: 'cancel',
    }[e] || 'offline'))
    const blocked = computed(() => {
      const x = review.value
      if (!x) return ''
      const target = binding(x.file)
      if (target && target.id === appSetting['common.apiSource']) return t('private_repo_active')
      if (target && target.sha === x.file.sha) return t('private_repo_current')
      if (!target && userApi.list.length >= 20) return t('setting_source_msg_max')
      if (!target && userApi.list.some(item => item.name === x.info.name)) return t('private_repo_duplicate')
      return ''
    })


    const batchRef = ref(null)
    const batchVisible = ref(false)
    const batchCount = ref(0)
    const batchRows = ref(new Map())
    const statuses = computed(() => {
      const byId = Object.create(null)
      const filesByKey = Object.create(null)
      for (const file of files.value) filesByKey[file.key] = file
      for (const item of bindings.value) {
        const file = filesByKey[item.key]
        if (!file) continue
        // A file becoming reachable, or a different release playing, never certifies an installed script.
        if (item.sha !== file.sha) byId[item.id] = { code: 'changed', label: t('private_repo_changed') }
        else if (batchRows.value.get(file.key)?.code === 'PASS') byId[item.id] = { code: 'played', label: t('setting_source_clip_ok') }
        else if (file.error) byId[item.id] = { code: 'unknown', label: t('setting_source_check_unknown') }
        else if (file.info) byId[item.id] = { code: 'file', label: t('private_repo_passed') }
      }
      return byId
    })
    const batchCandidate = computed(() => ({ info: { name: t('batch_action') }, file: { sha: 'batch' }, target: '' }))
    const batchFiles = computed(() => files.value.filter(file => !binding(file)))
    const batchPriority = new Set()
    function rememberDeferred(keys) {
      batchPriority.clear()
      for (const key of keys) batchPriority.add(key)
    }
    const reportBatch = row => {
      if (row) batchRows.value.set(row.key, row)
      else batchRows.value.clear()
    }
    function closeBatch() {
      batchVisible.value = false
      batchCount.value = 0
      batchRows.value.clear()
    }
    function openBatch() {
      if (props.locked || testing.value || saving.value || busy.value || editing.value || !batchFiles.value.length || batchVisible.value) return
      closeReview()
      note.value = ''
      openList.value = true
      batchVisible.value = true
    }
    function saveBatchResult({ added, apiList, total, deferred }) {
      // The proof's origin and revision are part of the same durable record as the script.
      closeBatch()
      userApi.list = apiList
      if (added.length) emit('imported', added[0].id)
      note.value = t('batch_saved', { count: added.length, skipped: total - added.length })
      if (deferred) note.value += ' ' + t('batch_remaining', { count: deferred })
    }
    let current

    // The manager reads the live catalog, not EXEs/scripts or an independently cached copy.
    // Only public descriptions cross the view boundary. An imported revision stays installed,
    // and opening the manager never fetches, tests, installs or activates anything.
    const managerView = computed(() => ({
      hasPath: !!repos.value.length,
      editing: editing.value,
      note: note.value,
      ready: batchCount.value,
      newCount: batchFiles.value.length,
      rows: files.value.map(file => ({
        key: file.key,
        revision: file.sha,
        title: file.info?.name || file.title,
        version: file.info?.version || '',
        state: binding(file) ? t(isNew(file) ? 'private_repo_changed' : unchecked(file) ? 'manager_unverified' : 'setting_source_installed')
          : batchRows.value.get(file.key)?.text || (file.error ? reason(file.error) : ''),
      })),
    }))
    function showConfirmation() {
      void nextTick(() => {
        confirmRef.value?.scrollIntoView?.({ block: 'nearest' })
        confirmRef.value?.querySelector?.('[data-auto-confirm]')?.focus?.({ preventScroll: true })
      })
    }
    function cancelPlan() {
      if (!autoPlan.value || saving.value) return
      closeReview()
      note.value = t('manager_cancel')
    }
    let fileTicket = ''
    const unchecked = file => {
      const match = binding(file)
      return !!match && match.sha === file.sha && userApi.list.some(api => api.id === match.id && api.personalOrigin?.playbackPending)
    }
    // Only Git descriptors cross this IPC. Main re-reads the current tree before fetching exact blobs.
    async function importChecked() {
      if (props.locked || busy.value || saving.value || testing.value || editing.value || !batchFiles.value.length) return
      if (userApi.list.length >= 20) { note.value = t('setting_source_msg_max'); return }
      const ticket = globalThis.crypto.randomUUID()
      const targets = batchFiles.value.map(file => ({ key: file.key, sha: file.sha, size: file.size }))
      const scope = scopeNow()
      closeReview()
      fileTicket = ticket
      busy.value = 'files'
      note.value = t('manager_checking', { count: targets.length })
      openList.value = true
      void nextTick(() => feedbackRef.value?.scrollIntoView?.({ block: 'nearest' }))
      try {
        const checked = await checkPersonalFiles('inspect', { ticket, files: targets })
        if (fileTicket !== ticket) return
        if (!checked?.ok || !Array.isArray(checked.rows)) throw Error(checked?.code ?? 'NETWORK')
        if (scope !== scopeNow() || checked.rows.length !== targets.length ||
          !checked.rows.every((row, i) => row.key === targets[i].key && row.sha === targets[i].sha)) throw Error('STALE')
        saving.value = true
        const result = await checkPersonalFiles('commit', { ticket })
        if (fileTicket !== ticket) return
        if (!result?.ok || !Array.isArray(result.apiList) || !Array.isArray(result.added) || !Array.isArray(result.skipped)) throw Error(result?.code ?? 'DISK')
        const installed = new Set(result.added.map(x => x.origin))
        const skipped = new Map(result.skipped.map(x => [x.origin, x.code]))
        for (const row of checked.rows) {
          const code = installed.has(row.key) ? 'FILE_ONLY' : (skipped.get(row.key) || row.code)
          const label = { DUPLICATE: 'batch_duplicate', LIMIT: 'batch_full', FILE_ONLY: 'manager_unverified', STALE: 'manager_stale' }[code]
          reportBatch({ key: row.key, code, text: label ? t(label) : reason(code) })
        }
        userApi.list = result.apiList
        if (result.added.length) emit('imported', result.added[0].id)
        note.value = t('manager_files_saved', { count: result.added.length, skipped: targets.length - result.added.length })
        if (checked.rows.some(row => row.code === 'STALE')) note.value += ' ' + t('manager_stale')
      } catch (err) {
        if (fileTicket !== ticket) return
        void cancelPersonalFiles(ticket).catch(() => {})
        const label = { LIMIT: 'setting_source_msg_max', STALE: 'manager_stale', DISK: 'private_repo_savefailed', CANCELLED: 'manager_cancel' }[err.message]
        note.value = label ? t(label) : reason(err.message)
      } finally {
        if (fileTicket === ticket) {
          fileTicket = ''
          saving.value = false
          busy.value = ''
          void nextTick(() => feedbackRef.value?.scrollIntoView?.({ block: 'nearest' }))
        }
      }
    }
    async function requestManagerAction(kind, row) {
      if (props.locked || busy.value || saving.value || testing.value) return
      if (kind === 'path') {
        if (!editing.value) edit()
        void nextTick(() => inputRef.value?.focus?.())
        return
      }
      if (editing.value) return
      if (kind === 'import') { await importChecked(); return }
      if (kind === 'trial') {
        for (const file of files.value) {
          if (file.key !== row?.key || file.sha !== row?.revision) continue
          await inspect(file, false)
          return
        }
        note.value = t('auto_expired')
        return
      }
      if (kind === 'fetch' || kind === 'update') {
        if (canRead.value) await refresh(true, false, kind === 'update')
      }
    }
    const autoPlan = ref(null)
    const confirmRef = ref(null)
    const autoPriority = []
    let autoTicket = ''
    let planTimer
    const dismissAuto = () => {
      clearTimeout(planTimer)
      autoPlan.value = null
    }
    const scopeNow = () => JSON.stringify([
      repos.value, appSetting['common.apiSource'], appSetting['common.sourceInstallOrigins'],
      userApi.list.map(x => [x.id, x.name, x.version, x.personalOrigin]),
      files.value.map(file => [file.key, file.sha, file.size]),
    ])
    function planAutomatic(found) {
      const candidates = []
      for (const file of found) {
        const linked = binding(file)
        if (linked && (linked.id === appSetting['common.apiSource'] || (linked.sha === file.sha && !unchecked(file)))) {
          reportBatch({ key: file.key, code: 'UNCHANGED', text: t(linked.id === appSetting['common.apiSource'] ? 'auto_kept' : 'private_repo_current') })
          continue
        }
        candidates.push({ ...file, id: linked?.id || '', previous: linked?.sha || '' })
      }
      if (!candidates.length) {
        note.value = t(reports.value.length ? 'auto_unverified' : 'auto_uptodate')
        return
      }
      const changed = candidates.filter(row => row.id).length
      autoPlan.value = { candidates, changed, add: candidates.length - changed, scope: scopeNow(), expires: performance.now() + 120000 }
      note.value = ''
      clearTimeout(planTimer)
      planTimer = setTimeout(() => { dismissAuto(); note.value = t('auto_expired') }, 120000)
      showConfirmation()
    }
    const autoStatus = row => {
      const code = row.code
      const labels = {
        RUNNING: 'audition_running',
        HTTP_521: 'audition_521',
        RATE: 'private_repo_rate',
        HASH: 'private_repo_hash',
        DUPLICATE: 'batch_duplicate',
        LIMIT: 'batch_full',
        TIMEOUT: 'audition_timeout',
        DEFERRED: 'batch_later',
        BUDGET: 'private_repo_budget',
        NO_SAMPLE: 'auto_unverified',
        DISK: 'private_repo_savefailed',
        STALE: 'auto_expired',
        CANCELLED: 'private_repo_cancel',
        QUALITY: 'auto_incompatible',
        ACTIVE_SOURCE: 'auto_kept',
      }
      const text = code === 'PASS'
        ? ({ wy: t('source_wy'), kg: t('source_kg'), tx: t('source_tx') })[row.provider] + ' · ' + t('batch_played', { ms: row.ms })
        : t(labels[code] ?? 'auto_unverified')
      reportBatch({ key: row.key, code, text })
      note.value = t('batch_progress', { done: row.done, count: row.count, passed: row.positive })
    }
    async function confirmAutomatic() {
      const plan = autoPlan.value
      if (!plan || props.locked || saving.value || testing.value || busy.value || editing.value) return
      dismissAuto()
      if (performance.now() >= plan.expires || plan.scope !== scopeNow()) { note.value = t('auto_expired'); return }
      const ctl = new AbortController()
      current = ctl
      const ticket = globalThis.crypto.randomUUID()
      autoTicket = ticket
      busy.value = 'automatic'
      note.value = t('auto_matching')
      try {
        const result = await runAutoUpdate({
          ticket,
          approved: true,
          files: plan.candidates,
          priority: autoPriority,
          signal: ctl.signal,
          inspect: inspectSource,
          send: autoPersonalAudition,
          onRow: row => { if (current === ctl) autoStatus(row) },
          onCommit: () => {
            if (current !== ctl || plan.scope !== scopeNow()) throw Error('STALE')
            saving.value = true
          },
        })
        if (current !== ctl) return
        const { added, updated, apiList, pending } = result
        autoPriority.splice(0, autoPriority.length, ...pending)
        userApi.list = apiList
        const skipped = plan.candidates.length - added.length - updated.length
        note.value = t('auto_saved', { added: added.length, updated: updated.length, skipped })
        if (pending.length) note.value += ' ' + t('auto_later', { count: pending.length })
      } catch (err) {
        if (current !== ctl) return
        void cancelPersonalAudition(ticket).catch(() => {})
        batchRows.value.clear()
        const label = { STALE: 'auto_expired', TIMEOUT: 'audition_timeout', DISK: 'private_repo_savefailed', CANCELLED: 'manager_interrupted', ACTIVE_SOURCE: 'auto_expired' }[err.message]
        note.value = t(label ?? 'auto_unverified')
      } finally {
        if (current === ctl) {
          autoTicket = ''
          current = null
          saving.value = false
          busy.value = ''
          void nextTick(() => feedbackRef.value?.scrollIntoView?.({ block: 'nearest' }))
        }
      }
    }
    const cancel = () => {
      dismissAuto()
      if (fileTicket) void cancelPersonalFiles(fileTicket).catch(() => {})
      fileTicket = ''
      if (autoTicket) void cancelPersonalAudition(autoTicket).catch(() => {})
      autoTicket = ''
      saving.value = false
      closeBatch()
      current?.abort()
      current = null
      busy.value = ''
      review.value = null
      proof.value = null
      testing.value = false
    }
    const stop = () => {
      if (saving.value) return
      const retry = !!autoTicket || !!fileTicket
      cancel()
      note.value = retry ? t('manager_cancel') : reason('CANCELLED')
    }
    watch(() => !!busy.value || testing.value || saving.value, val => emit('busy', val))
    const run = async(kind, action) => {
      if (busy.value || saving.value || props.locked || testing.value) return
      closeReview()
      const ctl = new AbortController()
      current = ctl
      busy.value = kind
      note.value = t(kind === 'read' ? 'setting_source_paths_loading' : 'private_repo_testing')
      const timer = setTimeout(() => { ctl.abort() }, 45_000)
      try {
        await action(ctl.signal)
      } catch (err) {
        if (current === ctl) note.value = reason(ctl.signal.aborted ? 'TIMEOUT' : err.message)
      } finally {
        clearTimeout(timer)
        if (current === ctl) {
          current = null
          busy.value = ''
        }
      }
    }
    const setAuto = value => {
      if (!value) stop()
      updateSetting({ 'common.sourceRepoAuto': !!value })
    }
    function edit() {
      if (props.locked || testing.value || saving.value || busy.value) return
      closeReview()
      showUrl.value = ''
      draft.value = ''
      editing.value = true
      note.value = ''
      void nextTick(() => inputRef.value?.focus?.())
    }
    function cancelEdit() {
      draft.value = ''
      editing.value = false
      note.value = ''
      void nextTick(() => addRef.value?.focus?.())
    }
    function add() {
      if (!editing.value || props.locked || testing.value || saving.value || busy.value) return
      const repo = normalizeRepoPath(draft.value)
      if (!repo) { note.value = t('setting_source_path_invalid'); return }
      if (repos.value.some(x => x.toLowerCase() === repo.toLowerCase())) {
        note.value = t('setting_source_path_exist')
        return
      }
      if (repos.value.length >= MAX_SOURCE_REPOS) return
      updateSetting({ 'common.sourceRepos': joinRepoList([...repos.value, repo]) })
      cancelEdit()
    }
    function remove(repo) {
      if (saving.value || props.locked || testing.value || editing.value || busy.value || !repos.value.includes(repo)) return
      cancel()
      if (showUrl.value === repo) showUrl.value = ''
      clearSourceCache(repo)
      const keep = repos.value.filter(item => item !== repo)
      updateSetting({
        'common.sourceRepos': joinRepoList(keep),
        'common.sourceInstallOrigins': JSON.stringify(bindings.value.filter(x => !x.key.startsWith(repo.toLowerCase() + '/'))),
      })
    }
    async function readCatalog(signal, force, freshOnly) {
      const list = repos.value.slice()
      const results = await mapLimited(list, 2, signal, async repo => discoverFiles(repo, { force, signal }))
      if (signal.aborted) throw Error('CANCELLED')
      const warnings = []
      const found = []
      let cached = 0
      for (const [i, result] of results.entries()) {
        const error = result.error || result.value?.error
        if (error) warnings.push(list[i] + ' · ' + reason(error) + (result.value ? ' · ' + t('private_repo_stale') : ''))
        if (!result.value || (freshOnly && (error || result.value.cached))) continue
        if (result.value.clipped) warnings.push(list[i] + ' · ' + t('private_repo_clipped', { count: result.value.clipped }))
        if (result.value.cached) cached++
        for (const file of result.value.files) found.push({ ...file })
      }
      reports.value = warnings
      batchPriority.clear()
      files.value = found
      openList.value = force || !!external.value
      return { found, cached }
    }
    const refresh = async(force, updates = false, automatic = false) => run('read', async signal => {
      const { found, cached } = await readCatalog(signal, force, automatic)
      if (signal.aborted) return
      if (automatic) { planAutomatic(found); return }
      note.value = updates
        ? t('private_repo_updates', { count: found.filter(isNew).length, known: found.filter(binding).length })
        : t('private_repo_count', { count: found.length }) + (cached ? ' · ' + t('private_repo_cached') : '')
    })
    const testPage = async() => run('test', async signal => {
      // Test the current Git revision even when the directory was never opened. Never evaluate it here.
      const { found } = await readCatalog(signal, true, true)
      if (signal.aborted) return
      if (!found.length) { note.value = t('setting_source_no_files'); return }
      const batch = files.value.slice()
      let budget = 32_000_000
      let limited = false
      const results = await mapLimited(batch, 2, signal, async file => {
        if (limited) throw new Error('RATE')
        if (file.size > budget) throw new Error('BUDGET')
        budget -= file.size
        try { return (await inspectSource(file, { signal })).info } catch (err) {
          if (err.message === 'RATE') limited = true
          throw err
        }
      })
      if (signal.aborted) return
      results.forEach((result, index) => {
        batch[index].info = result.value
        batch[index].error = result.error
      })
      note.value = t('private_repo_results', { count: results.filter(r => r.value).length, total: batch.length })
    })
    watch(review, x => {
      if (x) void nextTick(() => listRoot.value?.querySelector('[data-audition-panel]')?.closest('li')?.scrollIntoView({ block: 'nearest' }))
    })
    const closeReview = () => {
      if (saving.value) return
      dismissAuto()
      closeBatch()
      proof.value = null
      review.value = null
      testing.value = false
    }
    const activeLabel = computed(() => t(userApi.status ? 'audition_enabled' : userApi.message === 'initing' ? 'audition_loading' : 'audition_failed'))
    const isActive = file => !!binding(file) && binding(file).id === appSetting['common.apiSource']
    function switchTo(file) {
      const item = binding(file)
      if (!item || isActive(file) || saving.value || testing.value || busy.value || props.locked) return
      closeReview()
      emit('switch', item.id)
    }
    const inspect = async(file, showScript) => {
      if (saving.value || testing.value || busy.value || props.locked) return
      if (review.value?.file.key === file.key && review.value?.file.sha === file.sha) {
        preview.value = showScript
        return
      }
      closeReview()
      await run('preview', async signal => {
        const result = file.external ? { script: file.script, info: file.info } : await inspectSource(file, { signal })
        if (signal.aborted) return
        file.info = result.info
        file.error = ''
        preview.value = showScript
        review.value = { ...result, file, target: binding(file)?.id || '' }
        note.value = ''
      })
    }
    const stageExternal = (script, kind) => {
      if (saving.value || testing.value || busy.value || typeof script !== 'string') throw Error('BUSY')
      const sha = createHash('sha256').update(script).digest('hex')
      const title = kind === 'local' ? t('user_api__btn_import') : t('user_api__btn_import_online')
      const key = kind + '/' + sha
      const name = script.slice(0, 16384).split('*/')[0].match(/@name[ \t]+([^\r\n*]+?)[ \t]*$/m)?.[1]?.trim().slice(0, 96) ?? title
      const file = { key, sha, path: key, title, external: true, script, info: { name } }
      closeReview()
      external.value = file
      openList.value = true
      preview.value = true
      review.value = { file, script, info: file.info, target: '' }
      note.value = t('audition_required')
    }
    function canImport(file) {
      const p = proof.value
      const x = review.value
      return !!p && !!x && !saving.value && !testing.value && !busy.value && !blocked.value && !props.locked &&
        performance.now() < p.deadline && p.script === x.script && p.origin === file.key && p.revision === file.sha &&
        x.file.key === file.key && x.file.sha === file.sha && p.id === (binding(file)?.id || '') && p.id === x.target &&
        shownFiles.value.some(f => f.key === file.key && f.sha === file.sha) && (file.external || repos.value.includes(file.repo))
    }
    async function saveReview() {
      const x = review.value
      if (!x || !canImport(x.file)) return
      const id = x.target
      const params = toRaw(proof.value)
      saving.value = true
      proof.value = null
      try {
        const saved = id ? await updateUserApi(params) : await importUserApi(params)
        userApi.list = saved.apiList
        if (!x.file.external && repos.value.includes(x.file.repo)) {
          const links = bindings.value.filter(item => item.key !== x.file.key && item.id !== saved.apiInfo.id)
          links.push({ id: saved.apiInfo.id, key: x.file.key, sha: x.file.sha })
          updateSetting({ 'common.sourceInstallOrigins': JSON.stringify(links) })
        } else if (x.file.external) {
          x.file.installedId = saved.apiInfo.id
          x.file.script = ''
        }
        review.value = null
        note.value = t('user_api_import__saved_inactive')
        emit('imported', saved.apiInfo.id)
      } catch {
        review.value = null
        note.value = t('private_repo_savefailed')
      } finally { saving.value = false }
    }
    // Entering the source panel and editing the user's own list are the only automatic triggers.
    watch(() => [enabled.value, repos.value.join('\n')], ([auto, value], previous) => {
      cancel()
      if (previous?.[1] !== value) {
        for (const old of parseRepoList(previous?.[1])) if (!repos.value.includes(old)) clearSourceCache(old)
        batchPriority.clear()
        autoPriority.length = 0
        files.value = []
        reports.value = []
      }
      note.value = ''
      if (auto && value) void refresh(false)
    }, { immediate: true })
    watch(() => appSetting['common.apiSource'], () => {
      if (autoTicket || fileTicket) cancel()
      closeReview()
      note.value = ''
    })
    watch(() => external.value?.installedId && !binding(external.value), removed => { if (removed) external.value = null })
    onBeforeUnmount(() => { cancel(); emit('busy', false) })
    return {
      t,
      MAX_SOURCE_REPOS,
      autoPlan,
      requestManagerAction,
      managerView,
      importChecked,
      unchecked,
      cancelPlan,
      confirmRef,
      confirmAutomatic,
      openBatch,
      saveBatchResult,
      reportBatch,
      batchVisible,
      batchFiles,
      batchPriority,
      rememberDeferred,
      batchCount,
      batchRows,
      batchRef,
      batchCandidate,
      repos,
      enabled,
      files,
      busy,
      note,
      feedbackRef,
      reports,
      shownFiles,
      listRoot,
      statuses,
      showUrl,
      openList,
      inputRef,
      addRef,
      canRead,
      activeLabel,
      isActive,
      switchTo,
      stageExternal,
      canImport,
      preview,
      proof,
      testing,
      editing,
      draft,
      refresh,
      testPage,
      inspect,
      add,
      edit,
      cancelEdit,
      remove,
      reason,
      repoWebUrl,
      setAuto,
      stop,
      binding,
      isNew,
      blocked,
      review,
      closeReview,
      saveReview,
      saving,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.root { min-width: 0; margin: 0; padding: 0; }
.approval {
  margin-top: 8px; padding: 10px; min-width: 0; border: 1px solid var(--color-line-strong);
  border-radius: @radius-control; font-size: var(--den-fs-label); line-height: 1.5; color: var(--color-font);
  strong { font-weight: 600; }
  .bar { margin-top: 7px; }
  .credit { color: var(--color-font-label); margin: 4px 0; overflow-wrap: anywhere; }
  a, summary { color: var(--color-primary-dark-200); cursor: pointer; }
  a:hover { text-decoration: underline; }
  ul { max-height: 8.5em; overflow-y: auto; padding: 0; margin: 4px 0; }
  li { display: flex; justify-content: space-between; gap: 8px; overflow-wrap: anywhere; padding: 2px 0; }
  code { flex: none; color: var(--color-font-label); font-variant-numeric: tabular-nums; }
}

.bar, .paths, .path, .foot, .auto, .file, .detail {
  display: flex; align-items: center; gap: 8px; min-width: 0;
}
.bar, .paths, .foot { flex-wrap: wrap; }
.actions > button.oneClick { margin-left: auto; }
.hub { margin: 0; }
.tip, .auto {
  margin: 0; line-height: 1.5; color: var(--color-font-label); font-size: var(--den-fs-label);
}
.auto { margin-left: auto; gap: 5px; cursor: pointer; }
.auto input { appearance: auto; accent-color: var(--color-primary); width: 14px; height: 14px; margin: 0; }
.foot { margin-top: 6px; column-gap: 12px; row-gap: 4px; }
.path, .pathAdd, .editor .input {
  border: 1px solid var(--color-line-strong);
  border-radius: @radius-control;
  height: var(--set-control-h, var(--den-bar-ctrl-h, 30px));
  box-sizing: border-box;
}
.path {
  max-width: 100%; background: var(--color-raised); padding: 0 3px 0 8px; gap: 4px;
}
.pathName, .toggle, .pathAdd, .link, .remove {
  border: 0; cursor: pointer; font-size: var(--den-fs-label); background: none;
  padding: 0; color: var(--color-font-label); border-radius: @radius-control;
  &:hover:not(:disabled) { color: var(--color-primary-dark-200); }
  &:focus-visible { box-shadow: var(--color-focus-ring); outline: none; }
  &:disabled { opacity: .62; cursor: default; }
}
.pathName {
  min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: var(--color-font);
  &:hover { text-decoration: underline; text-underline-offset: 2px; }
}
.pathAdd {
  background: none; border: 1px dashed var(--color-line-strong); padding: 0 8px;
  &:hover:not(:disabled) { border-color: var(--color-primary); }
}
.path .remove {
  flex: none; min-width: 20px; height: 20px; line-height: 1; font-size: 17px;
  &:hover:not(:disabled) { background: var(--color-danger-bg); color: var(--color-danger-fg); }
}
.directory {
  border: 1px solid var(--color-line-strong);
  border-radius: @radius-control;
  padding: 10px !important;
  display: block !important;
  background: var(--color-raised);
}
.directory h3 { margin: 0 0 6px; }
.directory .editor .input:focus-visible {
  outline: 1px solid var(--color-action-focus);
  outline-offset: -1px;
  box-shadow: none;
}
.actions > button.primaryFetch:not(:disabled) {
  border: 1px solid transparent;
  background: var(--color-action);
  color: var(--color-action-ink);
  font-weight: 600;
  &:hover { background: var(--color-action-hover); }
  &:focus-visible { outline: 2px solid var(--color-action-focus); outline-offset: 2px; }
}
.directory .editor {
  display: grid; margin-top: 7px; grid-template-columns: minmax(0, 1fr) auto auto;
}
.editor .input { width: 100%; min-width: 0; max-width: 100%; font-size: var(--den-fs-label); }
@media (max-width: 580px) {
  .directory .editor { grid-template-columns: minmax(0, 1fr) auto; }
  .editor .input { grid-column: 1 / -1; }
  .editor > button { justify-self: end; }
}
.address {
  display: block; width: fit-content; max-width: 100%; overflow-wrap: anywhere;
  padding-block: 4px; color: var(--color-primary-dark-200); user-select: text;
  font-size: var(--den-fs-label); line-height: 1.5;
}
.link { min-height: 24px; color: var(--color-primary-dark-200); &:hover { background: var(--color-hover); } }
.bar .toggle { gap: 7px; padding: 0; margin-right: 3px; font-weight: 500; }
.caret {
  display: inline-block; flex: none; width: 5px; height: 9px;
  background-color: var(--color-font-label); clip-path: polygon(0 0, 100% 50%, 0 100%);
  .toggle[aria-expanded='true'] & { transform: rotate(90deg); }
}
.hint, .status, .warning, .subtitle, .meta, .detail, .hash { color: var(--color-font-label); font-size: var(--den-fs-label); line-height: 1.55; }
.hint, .status, .warning { margin: 5px 0 0; }
.warning { color: var(--color-danger-fg); }
.status, .passed, .badge { color: var(--color-primary-dark-200); }
.list { min-width: 0; padding: 0 4px 0 0; margin: 7px 0; list-style: none; max-height: clamp(320px, 52vh, 610px); overflow-y: auto; scrollbar-width: thin; }
.list li { min-width: 0; padding: 5px 0; border-bottom: 1px solid var(--color-line); }
.list li:last-child { border-bottom: 0; }
.detail .warning { margin: 0; }
.detail .outcome { max-width: 68%; overflow-wrap: anywhere; white-space: normal; flex: 0 1 auto; text-align: right; }
.file { flex-wrap: wrap; row-gap: 3px; }
.name, .subtitle { min-width: 0; overflow: hidden; text-overflow: ellipsis; flex: auto; white-space: nowrap; }
.name { flex: 1 1 94px; font-size: var(--den-fs-body); color: var(--color-font); }
.badge, .passed, .meta { flex: 0 0 auto; font-size: var(--den-fs-label); }
.steps { display: flex; align-items: center; flex-wrap: wrap; min-width: 0; gap: 5px; margin-left: auto; }
.steps .link, .step, .tag, .bar > button {
  display: inline-flex; align-items: center; justify-content: center;
  height: var(--set-control-h, var(--den-bar-ctrl-h, 30px)); padding: 0 8px; border-radius: @radius-control;
  box-sizing: border-box; white-space: nowrap; font-size: var(--den-fs-label);
}
.step, .tag {
  border: 1px solid var(--color-line-strong); background: var(--color-content-background);
  color: var(--color-font); transition: background-color @transition-fast;
}
.step {
  cursor: pointer;
  &:hover:not(:disabled) { background-color: var(--color-hover); }
  &:focus-visible { outline: 1px solid var(--color-primary); }
  &:disabled { opacity: .56; cursor: default; }
}
.step:not(:disabled)[data-source-save], .step:not(:disabled)[data-source-switch] {
  color: var(--color-button-font-selected); background: var(--color-button-background-selected); border-color: transparent;
}
.step.active:disabled { color: var(--color-primary-dark-200); opacity: 1; border-color: var(--color-primary); }
.tag { color: var(--color-font-label); border-color: transparent; background: none; }
</style>
