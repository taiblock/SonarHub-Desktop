<!-- Modified by Sonar Hub contributors, 2026-12-12. Upstream attribution: NOTICE. -->
<template lang="pug">
material-modal(:show="modelValue" :title="$t('user_api__title')" bg-close teleport="#view" @close="handleClose")
  main(:class="$style.main")
    ul.scroll(v-if="apiList.length" :class="$style.list")
      li(v-for="(api, index) in apiList" :key="api.id" :class="[$style.listItem, {[$style.active]: appSetting['common.apiSource'] == api.id}]")
        div(:class="$style.listLeft")
          h3
            | {{ api.name }}
            span(v-if="api.version") {{ /^\d/.test(api.version) ? `v${api.version}` : api.version }}
            span(v-if="api.author") {{ api.author }}
          p {{ api.description }}
          div
            base-checkbox(:id="`user_api_${api.id}`" v-model="api.allowShowUpdateAlert" :class="$style.checkbox" :label="$t('user_api__allow_show_update_alert')" @change="handleChangeAllowUpdateAlert(api, $event)")
        button(:class="$style.listBtn" type="button" :aria-label="$t('user_api__btn_remove')" @click.stop="handleRemove(index)")
          svg(v-once version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 212.982 212.982" space="preserve")
            use(xlink:href="#icon-delete")
    div(v-else :class="$style.empty") {{ $t('user_api__noitem') }}
    div(:class="$style.note")
      p {{ $t('user_api__note') }}
    div(:class="$style.footer")
      base-btn(:class="$style.btn" outline :disabled="importBusy" @click="openOnlineImport") {{ $t('user_api__btn_import_online') }}
      base-btn(:class="$style.btn" :disabled="importBusy" @click="handleImport") {{ $t('user_api__btn_import') }}
UserApiOnlineImportModal(:show="isShowOnlineImportModal" :import-source="importUserApi" @update:show="setOnlineImport")
</template>

<script>
import { importUserApi, removeUserApi, showSelectDialog, setAllowShowUserApiUpdateAlert } from '@renderer/utils/ipc'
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
    modelValue: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue', 'import-busy', 'imported'],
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
  data: () => ({ importBusy: false }),
  methods: {
    setOnlineImport(show) {
      this.isShowOnlineImportModal = show
      this.$emit('import-busy', show || this.importBusy)
    },
    openOnlineImport() {
      if (!this.importBusy) this.setOnlineImport(true)
    },
    async importUserApi(script) {
      if (this.userApi.list.length >= 20) throw Error(this.$t('user_api__max_tip'))
      const { apiInfo, apiList } = await importUserApi(script)
      userApi.list = apiList
      this.$emit('imported', apiInfo.id)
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
        await this.importUserApi(getSourceScriptText(bytes.subarray(0, length)))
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
    async handleRemove(index) {
      const api = this.apiList[index]
      if (!api) return
      const remaining = await removeUserApi([api.id])
      userApi.list = remaining
      if (appSetting['common.apiSource'] === api.id) updateSetting({ 'common.apiSource': '' })
    },
    handleClose() {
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

/* P53：整块重排。改造前：标题是内容里一颗 16px 居中的 h2（顶上还压着一条 18px 主色窄带），
   每条音源是一张 8px 圆角的「卡」浮在同色底上，页脚两颗 36px 高、通栏等分的按钮。
   结果是一个 550 宽的弹窗里出现「大标题 / 大卡片 / 大按钮」三种大，而主界面同时只有 13px 字和 28px 控件。
   现在：标题并进 30px 标题栏（外壳统一渲染）；列表是一张 1px 描边的整块，行与行之间只隔一条线，
   选中行靠 2px 主色内描边 + 淡底（与歌单列表同一种选中语言）；页脚两颗 28px 小圆角按钮右对齐。
   全部颜色走 --color-canvas / --color-line / --color-hover / --color-selected，换主题自动跟随。 */
.main {
  padding: 12px 14px 14px;
  max-width: 540px;
  min-width: 320px;
  display: flex;
  flex-flow: column nowrap;
  min-height: 0;
}

.list {
  flex: auto;
  min-height: 80px;
  max-height: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--color-line);
  border-radius: @radius-rect;
  overflow-y: auto;
}

.listItem {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  padding: 10px 10px 10px 12px;
  border-bottom: 1px solid var(--color-line);
  transition: background-color @transition-fast;

  &:last-child {
    border-bottom: none;
  }
  &:hover {
    background-color: var(--color-hover);
  }
  &.active {
    background-color: var(--color-selected);
    box-shadow: inset 2px 0 0 var(--color-primary);
  }
  h3 {
    font-size: var(--den-fs-title);
    font-weight: 600;
    color: var(--color-font);
    word-break: break-all;
    span {
      margin-left: 6px;
      font-size: var(--den-fs-label);
      font-weight: 400;
      color: var(--color-font-label);
    }
  }
  p {
    margin-top: 3px;
    font-size: var(--den-fs-body);
    line-height: 1.4;
    color: var(--color-font-label);
    word-break: break-all;
  }
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 96px;
  border: 1px dashed var(--color-line);
  border-radius: @radius-rect;
  font-size: var(--den-fs-body);
  color: var(--color-font-label);
}

.checkbox {
  margin-top: 2px;
  font-size: var(--den-fs-body);
  opacity: .9;
}

.listLeft {
  flex: auto;
  min-width: 0;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
}

/* 删除键：24×24 透明按钮，hover 才出底。原来是一颗 30×30 的描边 base-btn，
   在一个 13px 标题、12px 描述的列表里比标题还重。 */
.listBtn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-left: 8px;
  padding: 0;
  border: none;
  border-radius: @radius-rect;
  background-color: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  transition: background-color @transition-fast, color @transition-fast;

  svg {
    width: 12px;
    height: 12px;
  }
  &:hover {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
  &:active {
    background-color: var(--color-selected);
  }
  &:focus-visible {
    box-shadow: var(--color-focus-ring);
  }
}

/* 说明文案：11px 次要色。原来是 12px --color-font（正文色），两段免责声明比音源描述还亮 */
.note {
  margin-top: 10px;
  font-size: var(--den-fs-label);
  line-height: 1.5;
  color: var(--color-font-label);
  p + p {
    margin-top: 4px;
  }
}

.footer {
  .mixin-dialog-footer();
  margin-top: 12px;
}
.btn {
  .mixin-dialog-btn();
  min-width: 86px;
}

</style>
