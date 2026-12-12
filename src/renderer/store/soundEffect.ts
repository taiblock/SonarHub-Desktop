// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Modified by 音枢 Sonar Hub on 2026-12-03
// M2：EQ 与卷积两套「用户预设」的读写完全同构 —— 只差一个 IPC 通道和字段形状。
// 改造前这里是两段近 30 行的复制粘贴（连 `if (userEqPresetList == null)` 的注释
// 都一样），外加第三段被整块注释掉的 PitchShifter 版本。谁改了其中一段的加载时机，
// 另一段不会跟着改；而被注释掉的那段还占着 24 行，每次有新人读到这里都要判断一次
// 「这东西到底还活着吗」。
//
// 现在一个工厂出两套，删掉死代码。字段差异由泛型吸收。
import { reactive, toRaw } from '@common/utils/vueTools'
import {
  getUserSoundEffectConvolutionPresetList,
  getUserSoundEffectEQPresetList,
  saveUserSoundEffectConvolutionPresetList,
  saveUserSoundEffectEQPresetList,
} from '@renderer/utils/ipc'

interface UserPresetStore<T> {
  /** 首次调用时从磁盘读，之后返回同一份响应式数组 */
  getAll: () => Promise<T[]>
  /** 同 id 覆盖，无则追加 */
  upsert: (preset: T) => Promise<void>
  remove: (id: string) => Promise<void>
}

const createUserPresetStore = <T extends { id: string }>(
  loader: () => Promise<T[]>,
  save: (list: T[]) => void,
): UserPresetStore<T> => {
  // 惰性加载 + 单例缓存：预设列表在「点开面板」时才需要，启动时不读盘。
  // 必须是 reactive —— 面板把这份数组直接当 v-for 的数据源，非响应式的话
  // 新增一个预设得关掉面板再打开才看得见。
  let cache: T[] | null = null
  const ensure = async(): Promise<T[]> => {
    // eslint-disable-next-line require-atomic-updates -- 惰性单例：并发首调最多各读一次盘，后写覆盖前写，结果相同
    if (cache == null) cache = reactive(await loader()) as unknown as T[]
    return cache
  }

  return {
    getAll: ensure,
    async upsert(preset) {
      const list = await ensure()
      const target = list.find(item => item.id === preset.id)
      if (target) Object.assign(target, preset)
      else list.push(preset)
      // 落盘必须 toRaw：直接存代理会把 Vue 的 getter/setter 判成不可序列化字段
      save(toRaw(list) as T[])
    },
    async remove(id) {
      const list = await ensure()
      const index = list.findIndex(item => item.id === id)
      if (index < 0) return
      list.splice(index, 1)
      save(toRaw(list) as T[])
    },
  }
}

const eqPresetStore = createUserPresetStore<LX.SoundEffect.EQPreset>(
  getUserSoundEffectEQPresetList,
  saveUserSoundEffectEQPresetList,
)
const convolutionPresetStore = createUserPresetStore<LX.SoundEffect.ConvolutionPreset>(
  getUserSoundEffectConvolutionPresetList,
  saveUserSoundEffectConvolutionPresetList,
)

export const getUserEQPresetList = eqPresetStore.getAll
export const saveUserEQPreset = eqPresetStore.upsert
export const removeUserEQPreset = eqPresetStore.remove

export const getUserConvolutionPresetList = convolutionPresetStore.getAll
export const saveUserConvolutionPreset = convolutionPresetStore.upsert
export const removeUserConvolutionPreset = convolutionPresetStore.remove
