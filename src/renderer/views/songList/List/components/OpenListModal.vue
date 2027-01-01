<!-- Modified by Sonar Hub contributors. Upstream attribution: NOTICE. -->
<template>
  <material-modal :show="props.modelValue" :title="$t('songlist__import_input_title')"
    teleport="#view" width="min(620px, calc(100vw - 32px))" max-width="calc(100vw - 24px)" min-width="0" max-height="calc(100% - 12px)"
    @close="emit('update:model-value', $event)" @after-enter="input?.focus()">
    <section :class="$style.sheet" data-sonar-shared-list-modal>
      <main class="scroll" :class="$style.main">
        <div :class="$style.inputContent">
          <base-selection v-model="source" :class="$style.select" :list="props.sourceList" item-key="id" item-name="name" />
          <base-input
            ref="input"
            v-model.trim="text"
            :class="$style.input"
            :placeholder="$t('songlist__import_input_tip')"
            :aria-label="$t('songlist__import_input_tip')"
            @submit="handleSubmit"
          />
        </div>
        <details :class="$style.tips">
          <summary>{{ $t('songlist__import_input_tip_1') }}</summary>
          <ul>
            <li>{{ $t('songlist__import_input_tip_2') }}</li>
            <li>{{ $t('songlist__import_input_tip_3') }}</li>
          </ul>
        </details>
      </main>
      <footer :class="$style.footer">
        <base-btn outline @click="emit('update:model-value', false)">{{ $t('btn_cancel') }}</base-btn>
        <base-btn :class="$style.primary" :disabled="!text.trim().length || !source" @click="handleSubmit">
          {{ $t('songlist__import_input_btn_confirm') }}
        </base-btn>
      </footer>
    </section>
  </material-modal>
</template>

<script setup>
import { openSongListInputInfo } from '@renderer/store/songList/state'
import { setOpenSongListInputInfo } from '@renderer/store/songList/action'
import { ref, watch } from '@common/utils/vueTools'
import { useRoute, useRouter } from '@common/utils/vueRouter'

const props = defineProps({
  modelValue: Boolean,
  sourceList: {
    type: Array,
    required: true,
  },
})

const emit = defineEmits(['update:model-value'])

const router = useRouter()
const route = useRoute()
const text = ref('')
const input = ref(null)
const source = ref('')

watch(() => props.modelValue, (visible) => {
  if (!visible) return
  const preferred = openSongListInputInfo.source || route.query.source
  source.value = props.sourceList.some(item => item.id === preferred) ? preferred : props.sourceList[0]?.id ?? ''
  // text.value = openSongListInputInfo.text
})

const handleSubmit = () => {
  if (!text.value.trim() || !props.sourceList.some(item => item.id === source.value)) return
  setOpenSongListInputInfo(text.value, source.value)
  void router.push({
    path: '/songList/detail',
    query: {
      source: source.value,
      id: text.value,
      refresh: 'true',
    },
  })
}

</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';
.sheet { display: flex; flex-direction: column; min-height: 0; }
.main {
  flex: 0 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 16px 8px;
  display: grid;
  min-width: 0;
  gap: 8px;
}
.inputContent {
  display: grid;
  align-items: center;
  gap: 8px;
  grid-template-columns: minmax(94px, max-content) minmax(0, 1fr);
}
.select {
  min-width: 0;
  :global {
    .label-content {
      height: var(--den-bar-ctrl-h, 30px);
      border-radius: @radius-control;
    }
    .selection-list li {
      line-height: 32px;
      font-size: var(--den-fs-body);
      &:hover { background: var(--color-button-background-hover); }
    }
  }
}
.input {
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  height: var(--den-bar-ctrl-h, 30px);
  color: var(--color-font);
  border-radius: @radius-control;
}
.tips {
  font-size: var(--den-fs-label);
  line-height: 1.5;
  color: var(--color-font-label);
  summary { cursor: pointer; overflow-wrap: anywhere; }
  ul { list-style: disc; padding-inline-start: 18px; margin-block: 5px 0; }
}
.footer {
  flex: none;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
  border-top: 1px solid var(--color-line);
  padding: 8px 0;
  margin: 0 16px;
  button { min-width: 72px; }
}
.primary:not(:disabled) {
  border: 1px solid transparent;
  background: var(--color-action);
  color: var(--color-action-ink);
  font-weight: 600;
  &:hover { background: var(--color-action-hover); }
  &:focus-visible { outline: 2px solid var(--color-action-focus); outline-offset: 2px; }
}
@media (max-width: 440px) {
  .main { padding: 7px 12px 5px; gap: 5px; }
  .inputContent { grid-template-columns: minmax(0, 1fr); gap: 5px; }
  .footer { margin-inline: 12px; padding-block: 5px; }
}
</style>
