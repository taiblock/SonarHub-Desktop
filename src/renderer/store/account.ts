// 当前账号（渲染层共享状态）。
//
// 原来这份状态只活在 SettingAccount.vue 的局部 ref 里：卡片一卸载就没了，
// 别的地方想看「现在是谁」得自己再 load 一遍。
//
// 账号是本地身份标识，不隔离数据、不接云。

import { reactive } from '@common/utils/vueTools'
import { getLocalAccounts, saveLocalAccounts } from '@renderer/utils/localAccount'
import type { LocalAccount } from '@renderer/utils/localAccount'

export const accountState = reactive({
  list: [] as LocalAccount[],
  currentId: 'default',
  loaded: false,
})

type Listener = (id: string) => void
const listeners = new Set<Listener>()

/** 换账号后要跟着刷新的模块在这里登记，避免两个 store 互相 import。 */
export const onCurrentAccountChange = (listener: Listener): void => {
  listeners.add(listener)
}

export const currentAccount = (): LocalAccount | undefined =>
  accountState.list.find(a => a.id === accountState.currentId)

export const currentAccountName = (): string => currentAccount()?.name ?? ''

export const loadAccountState = async(): Promise<void> => {
  const state = await getLocalAccounts()
  accountState.list = state.accounts
  accountState.currentId = state.currentId
  accountState.loaded = true
}

const persist = async(): Promise<void> => {
  await saveLocalAccounts({ accounts: accountState.list, currentId: accountState.currentId })
}

export const setCurrentAccount = async(id: string): Promise<void> => {
  if (accountState.currentId === id) return
  accountState.currentId = id
  await persist()
  for (const listener of listeners) listener(id)
}

export const addAccount = async(name: string): Promise<LocalAccount> => {
  const id = `acc_${Date.now().toString(36)}`
  const account: LocalAccount = { id, name, createdAt: Date.now() }
  accountState.list = [...accountState.list, account]
  await setCurrentAccount(id)
  return account
}

export const removeAccount = async(id: string): Promise<void> => {
  accountState.list = accountState.list.filter(a => a.id !== id)
  if (accountState.currentId === id) {
    accountState.currentId = 'default'
    for (const listener of listeners) listener('default')
  }
  await persist()
}
