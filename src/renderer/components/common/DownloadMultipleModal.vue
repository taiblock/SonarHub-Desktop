<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <material-modal :show="show" :bg-close="bgClose" :teleport="teleport" @close="handleClose">
    <main :class="$style.main">
      <h2>{{ $t('download__multiple_tip', { len: list.length }) }}<br>{{ $t('download__multiple_tip2') }}</h2>
      <base-btn :class="$style.btn" @click="handleClick('128k')">{{ $t('download__normal') }} - 128K</base-btn>
      <base-btn :class="$style.btn" @click="handleClick('320k')">{{ $t('download__high_quality') }} - 320K</base-btn>
      <base-btn :class="$style.btn" @click="handleClick('flac')">{{ $t('download__lossless') }} - FLAC</base-btn>
      <base-btn :class="$style.btn" @click="handleClick('flac24bit')">{{ $t('download__lossless') }} - FLAC Hires</base-btn>
    </main>
  </material-modal>
</template>

<script>
import { createDownloadTasks } from '@renderer/store/download/action'

export default {
  props: {
    show: {
      type: Boolean,
      default: false,
    },
    bgClose: {
      type: Boolean,
      default: true,
    },
    listId: {
      type: String,
      default: '',
    },
    list: {
      type: Array,
      default() {
        return []
      },
    },
    teleport: {
      type: String,
      default: '#root',
    },
  },
  emits: ['update:show', 'confirm'],
  methods: {
    handleClick(quality) {
      void createDownloadTasks(this.list.filter(item => item.source != 'local'), quality, this.listId)
      this.handleClose()
      this.$emit('confirm')
    },
    handleClose() {
      this.$emit('update:show', false)
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P53：与单曲下载菜单同源（10×14 内边距 / 13px 标题 / 28px 按钮 / 6px 行距） */
.main {
  padding: 10px 14px 14px;
  max-width: 340px;
  min-width: 220px;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  h2 {
    margin-bottom: 10px;
    font-size: var(--den-fs-title);
    font-weight: 600;
    color: var(--color-font);
    line-height: 1.4;
    text-align: left;
  }
}

.btn {
  display: block;
  width: 100%;
  margin-bottom: 6px;
  .mixin-dialog-btn();
  &:last-child {
    margin-bottom: 0;
  }
}

</style>
