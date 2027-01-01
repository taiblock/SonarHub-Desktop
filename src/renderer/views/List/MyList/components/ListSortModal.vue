<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <material-modal :show="visible" teleport="#view" :bg-close="!sortBusy" @close="closeModal" @after-leave="handleAfterLeave">
    <main class="scroll" :class="$style.main" :aria-busy="sortBusy">
      <div :class="$style.header">
        <h2>{{ listName }}</h2>
      </div>
      <section>
        <h3 :class="$style.title">{{ $t('list_sort_modal_by_field') }}</h3>
        <ul :class="$style.list">
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_field_name" v-model="sortField" name="list_sort_modal_field" :aria-label="$t('list_sort_modal_by_name')"
              need="need" value="name" :disabled="disabledSortFislds" :label="$t('list_sort_modal_by_name')"
            />
          </li>
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_field_singer" v-model="sortField" name="list_sort_modal_field"
              need="need" value="singer" :disabled="disabledSortFislds" :label="$t('list_sort_modal_by_singer')"
            />
          </li>
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_field_album" v-model="sortField" name="list_sort_modal_field"
              need="need" value="albumName" :disabled="disabledSortFislds" :label="$t('list_sort_modal_by_album')"
            />
          </li>
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_field_time" v-model="sortField" name="list_sort_modal_field"
              need="need" value="interval" :disabled="disabledSortFislds" :label="$t('list_sort_modal_by_time')"
            />
          </li>
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_field_source" v-model="sortField" name="list_sort_modal_field"
              need="need" value="source" :disabled="disabledSortFislds" :label="$t('list_sort_modal_by_source')"
            />
          </li>
        </ul>
      </section>
      <section>
        <h3 :class="$style.title">{{ $t('list_sort_modal_by_type') }}</h3>
        <ul :class="$style.list">
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_type_up" v-model="sortType" name="list_sort_modal_type" :disabled="sortBusy"
              need="need" value="up" :label="$t('list_sort_modal_by_up')"
            />
          </li>
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_type_down" v-model="sortType" name="list_sort_modal_type" :disabled="sortBusy"
              need="need" value="down" :label="$t('list_sort_modal_by_down')"
            />
          </li>
          <li :class="$style.listItem">
            <base-checkbox
              id="list_sort_modal_type_random" v-model="sortType" name="list_sort_modal_type" :disabled="sortBusy"
              need="need" value="random" :label="$t('list_sort_modal_by_random')"
            />
          </li>
        </ul>
      </section>
      <p v-if="sortNote" :class="$style.status" role="status">{{ sortNote }}</p>
      <div :class="$style.footer">
        <base-btn :class="$style.btn" :disabled="sortBusy" @click="closeModal">{{ $t('btn_cancel') }}</base-btn>
        <base-btn :class="$style.btn" :disabled="sortBusy || !canSort" @click="handleSort">{{ $t('btn_confirm') }}</base-btn>
      </div>
    </main>
  </material-modal>
</template>

<script>
import { ref, computed } from '@common/utils/vueTools'
// import { dialog } from '@renderer/plugins/Dialog'
import { getListMusics, updateListMusicsPosition } from '@renderer/store/list/action'
import { useI18n } from '@root/lang'
import { LIST_IDS } from '@common/constants'


export default {
  props: {
    visible: {
      type: Boolean,
      default: false,
    },
    listInfo: { // { id: '', name: '' }
      type: Object,
      required: true,
    },
  },
  emits: ['update:visible'],
  setup(props, { emit }) {
    const t = useI18n()
    const sortField = ref('')
    const sortType = ref('')
    const sortBusy = ref(false)
    const sortNote = ref('')
    const closeModal = () => {
      if (!sortBusy.value) emit('update:visible', false)
    }
    const handleAfterLeave = () => {
      sortField.value = ''
      sortType.value = ''
      sortNote.value = ''
    }
    const canSort = computed(() => !!sortType.value && (!!sortField.value || sortType.value === 'random'))
    const handleSort = async() => {
      if (sortBusy.value || !canSort.value) return
      const { id } = props.listInfo
      const type = sortType.value
      const field = sortField.value
      sortBusy.value = true
      sortNote.value = t('sonar_sort_busy')
      try {
        const list = [...(await getListMusics(id))]
        const originalIds = list.map(m => m.id)
        const ordered = await window.lx.worker.main.sortListMusicInfo(list, type, field, window.i18n.locale)
        const current = await getListMusics(id)
        if (props.listInfo.id !== id || current.length !== originalIds.length || current.some((item, i) => item.id !== originalIds[i])) {
          sortNote.value = t('sonar_sort_changed')
          return
        }
        const ids = ordered.map(m => m.id)
        if (ids.some((id, i) => id !== originalIds[i])) await updateListMusicsPosition({ listId: id, position: 0, ids })
        emit('update:visible', false)
      } catch {
        sortNote.value = t('sonar_sort_failed')
      } finally {
        sortBusy.value = false
      }
    }

    const listName = computed(() => {
      switch (props.listInfo.id) {
        case LIST_IDS.DEFAULT:
          return t(props.listInfo.name)
        case LIST_IDS.LOVE:
          return t(props.listInfo.name)
        default:
          return props.listInfo.name
      }
    })

    const disabledSortFislds = computed(() => {
      return sortBusy.value || sortType.value === 'random'
    })

    return {
      sortField,
      sortType,
      disabledSortFislds,
      canSort,
      sortBusy,
      sortNote,
      closeModal,
      handleSort,
      handleAfterLeave,
      listName,
    }
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.header {
  flex: none;
  padding: 15px;
  text-align: center;
  h2 {
    color: var(--color-font);
    word-break: break-all;
  }
}

.main {
  padding: 0 15px;
  width: 360px;
  display: flex;
  flex-flow: column nowrap;
  min-height: 0;
  // max-height: 100%;
  // overflow: hidden;
}
.title {
  font-size: var(--den-fs-head);
  color: var(--color-font-label);
  padding: 10px 0 8px;
}
.list {
  display: flex;
  flex-flow: row wrap;
  font-size: var(--den-fs-head);
}
.listItem {
  width: (100% / 2);
  padding-left: 10px;
  margin-bottom: 8px;
  box-sizing: border-box;
}
.status {
  margin: 8px 0 0;
  color: var(--color-font);
  font-size: var(--den-fs-body, 13px);
  overflow-wrap: anywhere;
}
.footer {
  margin: 20px 0 15px auto;
}
.btn {
  // box-sizing: border-box;
  // margin-left: 15px;
  // margin-bottom: 15px;
  // height: 36px;
  // line-height: 36px;
  // padding: 0 10px !important;
  min-width: 70px;
  // .mixin-ellipsis-1();

  +.btn {
    margin-left: 10px;
  }
}


</style>
