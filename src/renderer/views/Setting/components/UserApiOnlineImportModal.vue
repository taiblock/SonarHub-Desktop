<!-- Modified by Sonar Hub contributors, 2026-12-12. Upstream attribution: NOTICE. -->
<template>
  <material-modal :show="show" teleport="#view" :title="$t('user_api_import_online__title')" @close="handleClose" @after-enter="$refs.input?.focus()">
    <main :class="$style.main">
      <base-input
        ref="input"
        v-model="url"
        :class="$style.input"
        type="url"
        :disabled="busy"
        :placeholder="$t('user_api_import_online__input_tip')"
        :aria-label="$t('user_api_import_online__input_tip')"
        @submit="handleSubmit"
      />
      <p :class="$style.info">{{ $t('user_api_import_online__hint') }}</p>
      <p v-if="error" role="alert" :class="$style.info">{{ error }}</p>
      <p v-else-if="preview" role="status" :class="$style.info">{{ $t('user_api_import_online__ready', { name: preview }) }}</p>
      <div :class="$style.footer">
        <base-btn :class="$style.btn" :disabled="saving" @click="handleClose">{{ $t('btn_close') }}</base-btn>
        <base-btn :class="$style.btn" :disabled="busy || !url.trim()" @click="handleSubmit">
          {{ $t(busy ? 'user_api_import_online__input_loading' : preview ? 'user_api_import_online__input_confirm' : 'user_api_import_online__inspect') }}
        </base-btn>
      </div>
    </main>
  </material-modal>
</template>

<script>
import { downloadSourceScript, parseSourceImportUrl } from './sourceImport'

export default {
  props: {
    show: { type: Boolean, default: false },
    importSource: { type: Function, required: true },
  },
  emits: ['update:show'],
  data: () => ({ url: '', busy: false, saving: false, error: '', preview: '', script: '', request: null }),
  watch: {
    show(active) {
      if (!active) this.cancelDownload()
      this.url = ''
      this.error = ''
      this.preview = ''
      this.script = ''
    },
    url() {
      this.error = ''
      this.preview = ''
      this.script = ''
    },
  },
  beforeUnmount() { this.cancelDownload() },
  methods: {
    cancelDownload() {
      this.request?.abort()
      this.request = null
      this.busy = false
    },
    handleClose() {
      if (this.saving) return
      this.cancelDownload()
      this.$emit('update:show', false)
    },
    async handleSubmit() {
      if (this.busy) return
      if (this.script) {
        this.error = ''
        this.busy = this.saving = true
        try {
          await this.importSource(this.script)
          this.$emit('update:show', false)
        } catch (err) {
          this.error = this.$t('user_api_import__failed', { message: err.message })
        } finally {
          this.busy = this.saving = false
        }
        return
      }
      let url
      try { url = parseSourceImportUrl(this.url) } catch {
        this.error = this.$t('user_api_import_online__https_required')
        return
      }
      const request = new AbortController()
      this.request = request
      this.busy = true
      this.error = ''
      try {
        const script = await downloadSourceScript(url, request.signal)
        if (this.request?.signal !== request.signal) return
        this.script = script
        this.preview = script.slice(0, Math.min(4096, script.indexOf('*/'))).match(/@name[ \t]+([^\r\n*]+?)[ \t]*$/m)?.[1]?.trim().slice(0, 100) ?? url.hostname
      } catch {
        if (this.request?.signal === request.signal) this.error = this.$t('user_api_import_online__download_error')
      } finally {
        if (this.request?.signal === request.signal) {
          this.request = null
          this.busy = false
        }
      }
    },
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P53：标题进外壳标题栏；内边距 12×14；输入框通栏；页脚 28px 按钮右对齐。 */
.main {
  padding: 12px 14px 14px;
  width: 450px;
  max-width: 90vw;
  min-width: 280px;
  display: flex;
  flex-flow: column nowrap;
  min-height: 0;
}

.input {
  width: 100%;
}
.info {
  margin: 8px 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
}
.footer {
  .mixin-dialog-footer();
}
.btn {
  .mixin-dialog-btn();
  min-width: 72px;
}


</style>
