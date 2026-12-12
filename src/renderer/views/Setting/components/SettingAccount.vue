<template>
  <div :class="$style.wrap">
    <h3 id="account_current">{{ $t('setting__account_current') }}</h3>
    <div :class="$style.row">
      <span :class="$style.avatar">{{ currentName.slice(0, 1) }}</span>
      <span :class="$style.name">{{ currentName }}</span>
      <span :class="$style.hint">{{ $t('setting__account_local_hint') }}</span>
    </div>

    <h3 id="account_list">{{ $t('setting__account_list') }}</h3>
    <ul :class="$style.list">
      <li
        v-for="account in accountState.list"
        :key="account.id"
        :class="[$style.item, { [$style.active]: account.id === accountState.currentId }]"
        @click="handleSwitch(account)"
      >
        <span :class="$style.itemName">{{ account.name }}</span>
        <span v-if="account.id === accountState.currentId" :class="$style.badge">{{ $t('setting__account_active') }}</span>
        <button
          v-if="account.id !== 'default'"
          type="button"
          :class="$style.del"
          :aria-label="$t('setting__account_delete')"
          @click.stop="handleDelete(account)"
        >×</button>
      </li>
    </ul>

    <div :class="$style.row">
      <base-input
        v-model="newName"
        :class="$style.input"
        :placeholder="$t('setting__account_name_tip')"
        @keydown.enter="handleAdd"
      />
      <base-btn min outline @click="handleAdd">{{ $t('setting__account_add') }}</base-btn>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { dialog } from '@renderer/plugins/Dialog'
import {
  accountState,
  loadAccountState,
  addAccount,
  removeAccount,
  setCurrentAccount,
  currentAccountName,
} from '@renderer/store/account'

export default {
  name: 'SettingAccount',
  setup() {
    const t = useI18n()
    const newName = ref('')

    // 账号状态从组件局部 ref 提到 store（store/account.ts）：别的模块要看「现在是谁」
    // 直接读 store，不需要各自再 load 一遍，也就不会出现两份状态不同步。
    const currentName = computed(() => currentAccountName() || t('setting__account_default'))

    const handleAdd = async() => {
      const name = newName.value.trim()
      if (!name) return
      if (accountState.list.some(a => a.name === name)) {
        void dialog({ message: t('setting__account_exists') })
        return
      }
      await addAccount(name)
      newName.value = ''
    }

    const handleSwitch = async(account) => {
      if (account.id === accountState.currentId) return
      await setCurrentAccount(account.id)
      // 身份层阶段不切数据目录；这里只提示，避免让用户误以为歌单已经隔离。
      void dialog({ message: t('setting__account_switch_tip') })
    }

    const handleDelete = async(account) => {
      const yes = await dialog.confirm({
        message: t('setting__account_delete_confirm', { name: account.name }),
        cancelButtonText: t('cancel_button_text'),
        confirmButtonText: t('confirm_button_text'),
      }).catch(() => false)
      if (!yes) return
      await removeAccount(account.id)
    }

    onMounted(() => {
      if (!accountState.loaded) void loadAccountState()
    })

    return {
      accountState,
      currentName,
      newName,
      handleAdd,
      handleSwitch,
      handleDelete,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/variables.less';
.wrap {
  display: flex;
  flex-direction: column;
  gap: @space-2;
}
.row {
  display: flex;
  align-items: center;
  gap: @space-2;
  flex-wrap: wrap;
}
.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-primary-background);
  color: var(--color-primary);
  font-weight: 600;
}
.name {
  font-weight: 500;
  color: var(--color-font);
}
.hint {
  font-size: var(--den-fs-body);
  color: var(--color-font-label);
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: @space-1;
}
.item {
  display: flex;
  align-items: center;
  gap: @space-2;
  padding: @space-15 @space-2;
  border-radius: 5px;
  border: 1px solid var(--color-line);
  cursor: pointer;
}
.item:hover {
  background: var(--color-hover);
}
.active {
  border-color: var(--color-primary);
  background: var(--color-primary-background);
}
.itemName {
  flex: 1;
  color: var(--color-font);
}
.badge {
  font-size: var(--den-fs-label);
  color: var(--color-primary);
}
.del {
  border: 0;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;
  font-size: 16px; // 展示级：图标字形按钮，不参与密度
  line-height: 1;
}
.input {
  width: 160px;
}
</style>
