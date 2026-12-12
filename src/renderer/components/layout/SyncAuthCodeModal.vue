<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <material-modal :show="sync.isShowAuthCodeModal" :bg-close="false" :title="$t('sync__auth_code_title')" @close="handleClose" @after-enter="$refs.input.focus()">
    <main :class="$style.main">
      <base-input
        ref="input"
        v-model="authCode"
        :class="$style.input"
        :placeholder="$t('sync__auth_code_input_tip')"
        @submit="handleSubmit" @blur="verify"
      />
      <div :class="$style.footer">
        <base-btn :class="$style.btn" @click="handleSubmit">{{ $t('btn_confirm') }}</base-btn>
      </div>
    </main>
  </material-modal>
</template>

<script>
import { ref } from '@common/utils/vueTools'
import { sync } from '@renderer/store'
import { appSetting } from '@renderer/store/setting'
import { sendSyncAction } from '@renderer/utils/ipc'

export default {
  setup() {
    const authCode = ref('')
    const handleClose = () => {
      sync.isShowAuthCodeModal = false
    }
    const verify = () => {
      if (authCode.value.length > 100) authCode.value = authCode.value.substring(0, 100)
      return authCode.value
    }
    const handleSubmit = () => {
      let code = verify()
      if (code == '') return
      authCode.value = ''
      handleClose()
      sendSyncAction({
        action: 'enable_client',
        data: {
          enable: appSetting['sync.enable'],
          host: appSetting['sync.client.host'],
          authCode: code,
        },
      }).catch(err => {
        console.log(err)
      })
    }
    return {
      sync,
      authCode,
      handleClose,
      verify,
      handleSubmit,
    }
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P53：标题进外壳标题栏；内边距 12×14；输入框通栏；页脚 28px 按钮右对齐。 */
.main {
  padding: 12px 14px 14px;
  max-width: 460px;
  min-width: 280px;
  display: flex;
  flex-flow: column nowrap;
  min-height: 0;
}

.input {
  width: 100%;
}
.footer {
  .mixin-dialog-footer();
}
.btn {
  .mixin-dialog-btn();
  min-width: 72px;
}


</style>
