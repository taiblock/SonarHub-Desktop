<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template lang="pug">
material-modal(:show="modelValue" teleport="#view" height="80%" width="80%" :title="$t('setting__dislike_list_title')" @close="$emit('update:modelValue', false)")
  main(:class="$style.main")
    div(:class="$style.content")
      textarea.scroll(v-model="rules" :class="$style.textarea" :placeholder="$t('setting__dislike_list_input_tip')")
  div(:class="$style.footer")
    div(:class="$style.tips") {{ $t('setting__dislike_list_tips') }}
    base-btn(:class="$style.btn" @click="handleSave") {{ $t('setting__dislike_list_save_btn') }}
</template>

<script>
import { watch, ref } from '@common/utils/vueTools'
import { overwirteDislikeInfo } from '@renderer/core/dislikeList'
import { dislikeInfo } from '@renderer/store/dislikeList'

export default {
  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const rules = ref('')

    const handleSave = async() => {
      if (rules.value.trim() != dislikeInfo.rules.trim()) {
        await overwirteDislikeInfo(rules.value)
      }
      emit('update:modelValue', false)
    }

    watch(() => props.modelValue, (visible) => {
      if (!visible) return
      rules.value = dislikeInfo.rules.length ? dislikeInfo.rules + '\n' : dislikeInfo.rules
    })

    return {
      rules,
      handleSave,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.main {
  // padding: 15px;
  // max-width: 400px;
  // min-width: 460px;
  // min-height: 200px;
  // width: ;
  flex: auto;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  // min-height: 0;
  // max-height: 100%;
  // overflow: hidden;
}

.content {
  flex: auto;
  // min-height: 100px;
  max-height: 100%;
  display: flex;
  padding: 12px 14px 0;
}
/* P53：与输入框同源 —— raised 底 + 1px 描边 + 4px 圆角，12 号字；原来是主色淡底、无描边。 */
.textarea {
  width: 100%;
  height: 100%;
  border: 1px solid var(--color-line);
  outline: none;
  border-radius: @radius-rect;
  padding: 8px;
  background-color: var(--color-raised);
  color: var(--color-font);
  box-sizing: border-box;
  font-family: inherit;
  font-size: var(--den-fs-body);
  line-height: 1.6;
  resize: none;

  &::placeholder {
    color: var(--color-font-label);
  }
  &:focus {
    border-color: var(--color-primary-alpha-500);
    box-shadow: var(--color-focus-ring);
  }
}

.footer {
  box-sizing: border-box;
  flex: none;
  // width: @width;
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.tips {
  // padding: 10px 15px;
  font-size: var(--den-fs-label);
  line-height: 1.5;
  color: var(--color-font-label);
  white-space: pre-wrap;
}
.btn {
  min-width: 80px;
}

</style>
