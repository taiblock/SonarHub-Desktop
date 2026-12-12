// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
import { getEnvParams, getViewPrevState, sendInited } from '@renderer/utils/ipc'

import { proxy, isFullscreen, themeId } from '@renderer/store'
import { appSetting } from '@renderer/store/setting'

import useSync from './useSync'
import useOpenAPI from './useOpenAPI'
import useStatusbarLyric from './useStatusbarLyric'
import useDataInit from './useDataInit'
import useHandleEnvParams from './useHandleEnvParams'
import useEventListener from './useEventListener'
import useDeeplink from './useDeeplink'
import usePlayer from './usePlayer'
import useSettingSync from './useSettingSync'
import useHotkeyFeedback from './useHotkeyFeedback'
import { useRouter } from '@common/utils/vueRouter'
import handleListAutoUpdate from './listAutoUpdate'
import { reapplySavedTheme } from '@renderer/store/utils'
import { loadPlayHistory } from '@renderer/store/playHistory'
import { initSleepTimer } from '@renderer/store/sleepTimer'
import { initLocalMusic } from '@renderer/store/localMusic'


export default () => {
  // apiSource.value = appSetting['common.apiSource']
  proxy.enable = appSetting['network.proxy.enable']
  proxy.host = appSetting['network.proxy.host']
  proxy.port = appSetting['network.proxy.port']
  isFullscreen.value = appSetting['common.startInFullscreen']
  themeId.value = appSetting['theme.id']
  // L2：首屏颜色是 index.html 从 URL 快照里铺的，reload 之后那份快照会过时。
  // 启动时按 appSetting 重新铺一次，保证「设置里存的主题」与画面一致。
  reapplySavedTheme()

  const router = useRouter()
  const initSyncService = useSync()
  const initOpenAPI = useOpenAPI()
  const initStatusbarLyric = useStatusbarLyric()
  useEventListener()
  const initPlayer = usePlayer()
  const handleEnvParams = useHandleEnvParams()
  const initData = useDataInit()
  const initDeeplink = useDeeplink()
  // const handleListAutoUpdate = useListAutoUpdate()

  useSettingSync()
  // M4：快捷键浮层提示。只订阅「动作已触发」，不改任何播放行为，
  // 所以位置随意 —— 放在这里是为了紧挨 usePlayer 的绑定，读起来是一条线。
  useHotkeyFeedback()

  // M1：历史只在进「历史」页时才用得到，但它也要参与记录（启动即恢复播放会记一条），
  // 所以越早拉越好；不等 getEnvParams，历史与音源无关。
  void loadPlayHistory()

  // M1：睡眠定时器要在曲目切换时递减剩余首数，所以得在这里挂上监听。
  // 它不改任何播放状态，纯被动计数，晚一点初始化没有副作用。
  initSleepTimer()

  // M5：本地音乐库只需要读一下设置里的文件夹清单，不碰数据、不触发扫描。
  // 扫描是用户显式动作（点「重新扫描」），启动即扫会在大音乐盘上卡住首屏。
  initLocalMusic()

  void getEnvParams().then(envParams => {
    // 移除代理相关的环境变量设置，防止请求库自动应用它们
    // eslint-disable-next-line no-undef
    // const processEnv = ENVIRONMENT
    // for (const key of Object.keys(processEnv)) {
    //   // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    //   if (/^(?:http_proxy|https_proxy|NO_PROXY)$/i.test(key)) delete processEnv[key]
    // }
    const envProxy = envParams.cmdParams['proxy-server']
    if (envProxy && typeof envProxy == 'string') {
      const [host, port = ''] = envProxy.split(':')
      proxy.envProxy = {
        host,
        port,
      }
    }

    void getViewPrevState().then(state => {
      void router.push({ path: state.url, query: state.query })
    })

    // 初始化我的列表、下载列表等数据
    void initData().then(() => {
      initPlayer()
      handleEnvParams(envParams) // 处理传入的启动参数
      void initDeeplink(envParams)
      void initSyncService()
      void initOpenAPI()
      void initStatusbarLyric()
      sendInited()

      handleListAutoUpdate()
      // 仅设置页开放手动版本入口，不在启动时请求新版本。
    })
  })
}
