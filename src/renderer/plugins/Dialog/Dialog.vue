<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <Modal :show="visible" :close-btn="false" :teleport="teleport" @close="handleCancel" @after-leave="afterLeave">
    <main class="scroll" :class="[$style.main, { 'select': selection }]">{{ message }}</main>
    <footer :class="$style.footer">
      <Btn v-if="showCancel" :class="$style.btn" @click="handleCancel">{{ cancelBtnText }}</Btn>
      <Btn :class="$style.btn" @click="handleComfirm">{{ confirmBtnText }}</Btn>
    </footer>
  </Modal>
</template>

<script>
import Modal from '@renderer/components/material/Modal.vue'
import Btn from '@renderer/components/base/Btn.vue'
import { useI18n } from '@renderer/plugins/i18n'
import { computed } from '@common/utils/vueTools'
export default {
  components: {
    Modal,
    Btn,
  },
  props: {
    afterLeave: {
      type: Function,
      default: () => {},
    },
  },
  setup() {
    const t = useI18n()

    const defaultBtnTexts = computed(() => {
      return {
        confirm: t('confirm_button_text'),
        cancel: t('cancel_button_text'),
      }
    })

    return {
      defaultBtnTexts,
    }
  },
  data() {
    return {
      visible: false,
      message: '',
      showCancel: false,
      cancelButtonText: '',
      confirmButtonText: '',
      teleport: '#root',
      selection: false,
    }
  },
  computed: {
    cancelBtnText() {
      return this.cancelButtonText || this.defaultBtnTexts.cancel
    },
    confirmBtnText() {
      return this.confirmButtonText || this.defaultBtnTexts.confirm
    },
  },
  beforeUnmount() {
    const el = this.$el
    el.parentNode.removeChild(el)
  },
  methods: {
    handleCancel() {
    },
    handleComfirm() {
    },
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P53：确认框与全站弹窗同一套度量。原来 15px 内边距、14px 正文、
   页脚两颗 32px 高按钮右对齐 —— 按钮比正文大两圈，且与弹窗标题的字号体系脱节。
   现在正文 13px、页脚 28px 按钮、8px 间距，最小宽度 260 保证两行文案不折成三行。 */
.main {
  flex: auto;
  min-width: 260px;
  min-height: 40px;
  padding: 14px 16px 0;
  font-size: var(--den-fs-body);
  line-height: 1.55;
  white-space: pre-line;
}

.footer {
  flex: none;
  padding: 14px 16px;
  display: flex;
  flex-flow: row nowrap;
  justify-content: flex-end;
  gap: 8px;
}

.btn {
  .mixin-dialog-btn();
  min-width: 72px;
}
</style>
