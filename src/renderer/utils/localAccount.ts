// V30 本地账号身份层。
//
// 为什么单独一个文件：renderer/utils/ipc.ts 的导出面就是 96 契约的 117 个端口，
// 安卓侧门禁会逐条比对「桌面每个导出都有实现」。账号是桌面独有的本地能力，
// 不属于跨平台契约，放进去会让门禁误报，所以独立成模块。
//
// 账号只作为本机数据分区的标识，不做密码校验：能碰到这个 profile 目录的人
// 本来就能读所有数据，加一道本机密码只会制造「被保护了」的错觉。
import { rendererSend, rendererInvoke } from '@common/rendererIpc'
import { WIN_MAIN_RENDERER_EVENT_NAME } from '@common/ipcNames'
import { DATA_KEYS } from '@common/constants'

export interface LocalAccount {
  id: string
  name: string
  createdAt: number
}
export interface LocalAccountState {
  accounts: LocalAccount[]
  currentId: string
}
export const DEFAULT_LOCAL_ACCOUNTS: LocalAccountState = {
  accounts: [{ id: 'default', name: '默认账号', createdAt: 0 }],
  currentId: 'default',
}

export const getLocalAccounts = async(): Promise<LocalAccountState> => {
  const raw = await rendererInvoke<string, LocalAccountState | null>(
    WIN_MAIN_RENDERER_EVENT_NAME.get_data, DATA_KEYS.localAccounts)
  if (!raw || !Array.isArray(raw.accounts) || raw.accounts.length === 0) {
    return { accounts: [{ ...DEFAULT_LOCAL_ACCOUNTS.accounts[0] }], currentId: 'default' }
  }
  const currentId = raw.accounts.some(a => a.id === raw.currentId) ? raw.currentId : raw.accounts[0].id
  return { accounts: raw.accounts, currentId }
}

export const saveLocalAccounts = async(state: LocalAccountState): Promise<void> => {
  rendererSend(WIN_MAIN_RENDERER_EVENT_NAME.save_data, {
    path: DATA_KEYS.localAccounts,
    data: state,
  })
}
