<!-- Sonar Hub private edition. Explicit, in-place consent. Never changes the player or its queue. -->
<template>
  <section :class="$style.panel" data-audition-panel :aria-label="t('audition_action')">
    <div :class="$style.head">
      <strong>{{ candidate.info.name }}</strong>
      <span v-if="!batchFiles" :class="$style.hash" :title="candidate.file.sha">{{ candidate.file.sha.slice(0, 12) }}</span>
      <button type="button" :class="$style.link" data-source-dismiss :disabled="disabled" @click="$emit('dismiss')">{{ t('btn_close') }}</button>
    </div>
    <div v-if="batchFiles" :class="$style.batch">
      <strong>{{ t('batch_scope', { count: batchFiles.length }) }}</strong>
      <details>
        <summary>{{ t('batch_files') }}</summary>
        <ul class="scroll">
          <li v-for="file in batchFiles" :key="file.key">
            <span>{{ file.key }}</span><code>{{ file.sha.slice(0, 12) }}</code>
          </li>
        </ul>
      </details>
    </div>
    <details v-else :open="preview">
      <summary>{{ t('private_repo_review') }}</summary>
      <pre class="scroll select">{{ candidate.script.slice(0, 32000) }}</pre>
      <p v-if="candidate.script.length > 32000">{{ t('private_repo_excerpt') }}</p>
    </details>
    <div :class="$style.fields">
      <select v-model="mode" :aria-label="t('audition_pick')" :disabled="blocked" data-audition-mode>
        <option disabled value="">{{ t('audition_pick') }}</option>
        <option v-if="current" value="current">{{ t('audition_current') }}</option>
        <option value="love">{{ t('list__name_love') }}</option>
        <option value="default">{{ t('list__name_default') }}</option>
        <option value="manual">{{ t('audition_manual') }}</option>
      </select>
      <template v-if="mode === 'manual'">
        <select v-model="provider" :disabled="blocked" :aria-label="t('source_label')" data-audition-provider>
          <option value="" disabled>{{ t('source_label') }}</option>
          <option v-for="p in providers" :key="p" :value="p">{{ t('source_' + p) }}</option>
        </select>
        <input v-model.trim="songId" autocomplete="off" maxlength="128" :disabled="blocked" :placeholder="t('audition_id')" :aria-label="t('audition_id')" data-audition-song>
      </template>
      <template v-else-if="mode === 'love' || mode === 'default'">
        <select v-model="selectedId" :disabled="blocked || !songs.length" :aria-label="t('audition_pick')" data-audition-song>
          <option disabled value="">{{ songs.length ? t('audition_pick') : t('audition_empty') }}</option>
          <option v-for="song in songs" :key="song.id" :value="song.id">{{ t('source_' + song.source) }} · {{ song.name }} · {{ song.singer }}</option>
        </select>
      </template>
      <select v-if="mode" v-model="quality" :disabled="blocked" :aria-label="t('audition_quality')" data-audition-quality>
        <option value="" disabled>{{ t('audition_quality') }}</option>
        <option v-for="q in options" :key="q" :value="q">{{ q === 'flac24bit' ? 'FLAC 24 bit' : q }}</option>
      </select>
    </div>
    <p v-if="mode === 'current' && current">{{ t('source_' + current.source) }} · {{ current.name }} · {{ current.singer }}</p>
    <label :class="$style.consent">
      <input v-model="approved" type="checkbox" :disabled="blocked || !valid" data-audition-consent>
      <span>{{ batchFiles ? t('batch_consent', { count: batchFiles.length }) : t('audition_consent') }}</span>
    </label>
    <div ref="actionsRef" :class="$style.actions">
      <button v-if="working" type="button" :class="$style.link" data-audition-stop @click="reset">{{ t('btn_cancel') }}</button>
      <base-btn v-else-if="batchFiles && batchResult?.entries.length" min :disabled="blocked || !approved" data-batch-confirm @click="commitBatch">{{ t('manager_proved') }} · {{ batchResult.entries.length }}</base-btn>
      <base-btn v-else min :disabled="disabled || !valid || !approved" data-audition-run @click="run">{{ batchFiles ? t('batch_start') : t('audition_confirm') }}</base-btn>
      <span role="status" aria-live="polite" data-audition-status :class="[error ? $style.error : $style.status]">{{ status || t('audition_only') }}</span>
    </div>
    <div v-if="batchFiles && batchResult?.entries.length" :class="$style.batch" data-batch-ready>
      <p>{{ t('batch_review', { count: batchResult.entries.length }) }}</p>
      <ul class="scroll">
        <li v-for="item in batchResult.entries" :key="item.origin" :title="item.origin">
          <span>{{ item.name }}</span><code>{{ item.revision.slice(0, 12) }}</code>
        </li>
      </ul>
    </div>
  </section>
</template>

<script>
import { computed, ref, watch, nextTick, onBeforeUnmount } from '@common/utils/vueTools'
import { toOldMusicInfo } from '@common/utils/tools'
import { useI18n } from '@renderer/plugins/i18n'
import { playMusicInfo } from '@renderer/store/player/state'
import { getListMusics } from '@renderer/store/list/action'
import { inspectSource } from '@renderer/utils/sourceHub'
import { dialog } from '@renderer/plugins/Dialog'
import { auditionBatch } from './auditionBatch'
import { batchPersonalAudition, startPersonalAudition, cancelPersonalAudition } from '@renderer/utils/ipc'

export default {
  props: {
    candidate: { type: Object, required: true },
    disabled: Boolean,
    batchFiles: { type: Array, default: null },
    batchPriority: { type: Set, default: null },
    preview: Boolean,
  },
  emits: ['dismiss', 'proof', 'working', 'batch-next', 'batch-row', 'batch-ready', 'batch-saving', 'batch-saved'],
  expose: ['commitBatch'],
  setup(props, { emit }) {
    const t = useI18n()
    const providers = ['kw', 'kg', 'tx', 'wy', 'mg']
    const qualities = ['128k', '320k', 'flac', 'flac24bit']
    const mode = ref('')
    const provider = ref('')
    const songId = ref('')
    const quality = ref('')
    const songs = ref([])
    const selectedId = ref('')
    const approved = ref(false)
    const working = ref(false)
    const error = ref(false)
    const status = ref('')
    const committing = ref(false)
    const batchResult = ref(null)
    let activeScan
    let savedSample
    const blocked = computed(() => props.disabled || working.value || committing.value)
    const online = item => providers.includes(item?.source) && item.meta?.songId != null
    const current = computed(() => online(playMusicInfo.musicInfo) ? playMusicInfo.musicInfo : null)
    const track = computed(() => {
      if (mode.value === 'manual') {
        if (!provider.value || !/^[a-zA-Z0-9_-]{1,128}$/.test(songId.value)) return null
        const info = { source: provider.value, songmid: songId.value }
        if (provider.value === 'mg') info.copyrightId = songId.value
        if (provider.value === 'kg' && /^[a-f\d]{32}$/i.test(songId.value)) info.hash = songId.value
        return info
      }
      // The dynamically populated song array starts empty; Vue infers never[] in JavaScript SFCs.
      // eslint-disable-next-line @typescript-eslint/no-confusing-void-expression
      const item = mode.value === 'current' ? current.value : songs.value.find(item => item.id === selectedId.value)
      if (!item || !online(item)) return null
      const original = toOldMusicInfo(item)
      // Send only the specific track, not its picture, lyrics, fallback URL or list context.
      const { name, singer, source, songmid, albumName, interval, albumId, albumAudioId, songId: trackId, hash, copyrightId, albumMid, strMediaMid } = original
      const types = (original.types || []).map(({ type, size, hash }) => ({ type, size, hash }))
      return { name, singer, source, songmid, albumName, interval, albumId, albumAudioId, songId: trackId, hash, copyrightId, albumMid, strMediaMid, types }
    })
    const options = computed(() => {
      const offered = (track.value?.types || []).map(q => q.type)
      return offered.length ? qualities.filter(q => offered.includes(q)) : qualities
    })
    const valid = computed(() => !!track.value && !!quality.value && options.value.includes(quality.value))
    let epoch = 0
    let ticket = ''
    let expiry
    let formGeneration = 0
    function reset() {
      epoch++
      if (props.batchFiles) {
        activeScan?.abort()
        batchResult.value = null
        savedSample = null
        emit('batch-ready', 0)
        emit('batch-row', null)
      }
      clearTimeout(expiry)
      if (ticket) void cancelPersonalAudition(ticket).catch(() => {})
      ticket = ''
      working.value = false
      error.value = false
      approved.value = false
      status.value = ''
      emit('proof', null)
      emit('working', false)
    }
    const actionsRef = ref(null)
    watch(mode, async value => {
      if (value) void nextTick(() => actionsRef.value?.scrollIntoView({ block: 'nearest' }))
      const n = ++formGeneration
      songs.value = []
      selectedId.value = ''
      provider.value = ''
      songId.value = ''
      quality.value = ''
      if (value !== 'default' && value !== 'love') return
      try {
        const results = await getListMusics(value)
        if (formGeneration === n) songs.value = results.filter(online)
      } catch { if (formGeneration === n) status.value = t('audition_unverified') }
    })
    watch([() => JSON.stringify(track.value), mode, quality, () => props.candidate.file.sha, () => props.candidate.target], reset, { flush: 'sync' })
    watch(approved, v => { if (!v && ticket) reset() }, { flush: 'sync' })
    const message = code => {
      if (code === 'HTTP_521') return t('audition_521')
      if (/^HTTP_[45]\d\d$/.test(code)) return t('audition_http', { code: code.slice(5) })
      if (code === 'TIMEOUT') return t('audition_timeout')
      if (code === 'QUALITY') return t('audition_unsupported')
      if (code === 'POLICY' || code === 'UNSUPPORTED') return t('audition_restricted')
      if (code === 'DECODE' || code === 'TRUNCATED' || code === 'NOT_AUDIO') return t('audition_audio')
      return t('audition_unverified')
    }

    const scope = computed(() => JSON.stringify((props.batchFiles ?? []).map(f => [f.key, f.sha, f.size])))
    watch(scope, reset, { flush: 'sync' })
    const reportRow = row => {
      if (row.code === 'RUNNING') status.value = t('batch_progress', { done: row.finished, count: row.total, passed: row.positive })
      const code = row.code
      const label = {
        RUNNING: 'audition_running',
        DUPLICATE: 'batch_duplicate',
        LIMIT: 'batch_full',
        DEFERRED: 'batch_later',
        EXPIRED: 'audition_expired',
        HASH: 'private_repo_hash',
        RATE: 'private_repo_rate',
        BUDGET: 'private_repo_budget',
        FORMAT: 'private_repo_invalid',
      }[code]
      const text = code === 'PASS' ? t('batch_played', { ms: row.ms }) : label ? t(label) : message(code)
      emit('batch-row', { key: row.key, code, text })
    }
    const showDeadline = (result, seq) => {
      clearTimeout(expiry)
      const delay = result.deadline - performance.now()
      const onExpiry = () => {
        if (seq !== epoch) return
        reset()
        error.value = true
        status.value = t('audition_expired')
      }
      if (delay <= 0) { onExpiry(); return }
      batchResult.value = result
      expiry = setTimeout(onExpiry, delay)
      emit('batch-ready', result.entries.length)
    }
    async function runBatch() {
      if (blocked.value || !valid.value || !approved.value || !props.batchFiles?.length || batchResult.value?.entries.length) return
      if (ticket) void cancelPersonalAudition(ticket).catch(() => {})
      activeScan?.abort()
      clearTimeout(expiry)
      const controller = activeScan = new AbortController()
      const seq = ++epoch
      const sample = {
        ticket: globalThis.crypto.randomUUID(),
        approved: true,
        track: JSON.parse(JSON.stringify(track.value)),
        provider: track.value.source,
        quality: quality.value,
      }
      savedSample = sample
      ticket = sample.ticket
      batchResult.value = null
      emit('batch-ready', 0)
      emit('batch-row', null)
      emit('working', true)
      working.value = true
      error.value = false
      status.value = t('audition_running')
      try {
        const results = await auditionBatch({
          sample,
          files: props.batchFiles,
          priority: props.batchPriority,
          signal: controller.signal,
          inspect: inspectSource,
          send: batchPersonalAudition,
          onRow: row => { if (seq === epoch) reportRow(row) },
        })
        if (seq !== epoch) return
        emit('batch-next', results.pending)
        const counts = { count: props.batchFiles.length, passed: results.positive, ready: results.entries.length }
        status.value = t('batch_results', counts)
        if (results.deferred) status.value += ' ' + t('batch_remaining', { count: results.deferred })
        if (results.entries.length) showDeadline(results, seq)
        else {
          // No token is retained by the main process in this case. Keep the per-row reasons visible.
          // The same epoch was checked immediately after the last await.
          // eslint-disable-next-line require-atomic-updates
          ticket = ''
          approved.value = false
        }
      } catch (err) {
        if (seq !== epoch) return
        reset()
        error.value = true
        status.value = err.message === 'STALE' ? t('audition_expired') : message(err.message)
      } finally {
        if (seq === epoch) {
          working.value = false
          emit('working', false)
        }
      }
    }
    async function commitBatch() {
      const result = batchResult.value
      const sample = savedSample
      const seq = epoch
      if (!props.batchFiles || committing.value || blocked.value || !approved.value || !valid.value ||
          !result?.entries.length || !sample || sample.ticket !== ticket) return
      if (result.deadline <= performance.now()) { reset(); status.value = t('audition_expired'); return }
      const entries = JSON.parse(JSON.stringify(result.entries))
      const names = entries.map(entry => entry.name + ' · ' + entry.revision.slice(0, 8)).join('\n')
      const question = t('batch_question', { count: entries.length, quality: sample.quality })
      committing.value = true
      emit('batch-saving', true)
      try {
        const accepted = await dialog.confirm({ message: question + '\n\n' + names, confirmButtonText: t('batch_confirm_import'), cancelButtonText: t('btn_cancel') })
        if (!accepted || seq !== epoch || ticket !== sample.ticket) return
        if (!approved.value || result.deadline <= performance.now()) { reset(); status.value = t('audition_expired'); return }
        const reply = await batchPersonalAudition('import', {
          ticket,
          accepted: true,
          provider: sample.provider,
          track: sample.track,
          quality: sample.quality,
          entries,
        })
        if (seq !== epoch) return
        if (!reply?.ok || !Array.isArray(reply.added) || !Array.isArray(reply.apiList)) throw Error(reply?.code ?? 'DISK')
        reset()
        emit('batch-saved', { ...reply, total: props.batchFiles.length, deferred: result.deferred })
      } catch (err) {
        if (seq !== epoch) return
        reset()
        error.value = true
        status.value = err.message === 'STALE' ? t('audition_expired') : t('private_repo_savefailed')
      } finally {
        committing.value = false
        emit('batch-saving', false)
      }
    }
    async function run() {
      if (props.batchFiles) { await runBatch(); return }
      if (blocked.value || !valid.value || !approved.value) return
      const x = props.candidate
      if (ticket) void cancelPersonalAudition(ticket).catch(() => {})
      clearTimeout(expiry)
      const seq = ++epoch
      ticket = globalThis.crypto.randomUUID()
      const input = {
        ticket,
        approved: true,
        script: x.script,
        origin: x.file.key,
        revision: x.file.sha,
        id: x.target,
        track: JSON.parse(JSON.stringify(track.value)),
        provider: track.value.source,
        quality: quality.value,
      }
      emit('proof', null)
      working.value = true
      emit('working', true)
      error.value = false
      status.value = t('audition_running')
      try {
        const result = await startPersonalAudition(input)
        if (seq !== epoch) return
        if (!result?.ok || !result.proof) throw Error(result?.code ?? 'UNVERIFIED')
        const ttl = Math.max(0, result.expires - 1200)
        emit('proof', { ...input, proof: result.proof, deadline: performance.now() + ttl })
        status.value = t('audition_pass', { ms: result.ms, quality: input.quality })
        // Checked seq against epoch after the last await above.
        // eslint-disable-next-line require-atomic-updates
        expiry = setTimeout(() => {
          if (seq !== epoch) return
          reset()
          status.value = t('audition_expired')
        }, ttl)
      } catch (err) {
        if (seq !== epoch) return
        error.value = true
        status.value = message(err.message)
      } finally {
        if (seq === epoch) {
          working.value = false
          emit('working', false)
        }
      }
    }
    onBeforeUnmount(() => { ++formGeneration; reset() })
    return { commitBatch, batchResult, actionsRef, t, mode, current, provider, songId, quality, approved, working, blocked, status, error, valid, selectedId, songs, providers, options, reset, run }
  },
}
</script>
<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.panel {
  margin: 6px 0 4px; padding: 10px; border: 1px solid var(--color-line);
  border-radius: @radius-control; background: var(--color-content-background);
  font-size: var(--den-fs-label); color: var(--color-font); line-height: 1.5; min-width: 0;
  summary { cursor: pointer; color: var(--color-primary-dark-200); margin: 5px 0; }
  pre { max-height: 128px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
  p { margin: 5px 0; }
}
.head, .actions, .fields { display: flex; align-items: center; flex-wrap: wrap; min-width: 0; gap: 6px; }
.head strong { overflow-wrap: anywhere; }
.hash, .status { color: var(--color-font-label); }
.status, .error { flex: 1 1 165px; overflow-wrap: anywhere; }
.error { color: var(--color-danger-fg); }
.fields {
  margin: 8px 0;
  input, select {
    flex: 1 1 114px; min-width: 0; max-width: 100%; box-sizing: border-box; appearance: auto;
    height: var(--set-control-h, var(--den-bar-ctrl-h, 30px)); border-radius: @radius-control; border: 1px solid var(--color-line-strong);
    background: var(--color-content-background); color: var(--color-font); font: inherit; padding: 0 5px;
  }
  input:focus-visible, select:focus-visible { outline: 1px solid var(--color-primary); }
}
.consent {
  display: flex; align-items: flex-start; gap: 6px; margin: 8px 0; cursor: pointer;
  input { margin: 3px 0 0; flex: none; appearance: auto; width: 14px; height: 14px; accent-color: var(--color-primary); }
}
.link {
  border: 0; color: var(--color-primary-dark-200); background: transparent; cursor: pointer;
  height: var(--set-control-h, var(--den-bar-ctrl-h, 30px)); padding: 0 6px; margin-left: auto; border-radius: @radius-control; font: inherit;
  &:hover { background: var(--color-hover); }
}
.actions button { height: var(--set-control-h, var(--den-bar-ctrl-h, 30px)); box-sizing: border-box; }
.batch {
  min-width: 0;
  ul { max-height: 8.5em; overflow-y: auto; padding: 0; margin: 4px 0; }
  li { display: flex; justify-content: space-between; gap: 8px; overflow-wrap: anywhere; padding: 2px 0; }
  code { flex: none; font: inherit; color: var(--color-font-label); font-variant-numeric: tabular-nums; }
}
</style>
