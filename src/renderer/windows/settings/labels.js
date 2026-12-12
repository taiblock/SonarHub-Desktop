import { computed } from '@common/utils/vueTools'
import { appSetting } from '@renderer/store/setting'

const labels = {
  'zh-cn': {
    exclusive: '场景与音质配方只选一种。设备校准和变调可单独调整。',
    chooseDefault: '切换到系统默认输出',
    blocked: '指定输出设备时，应用内音效不参与播放。保留设备或手动切换。',
    switchFailed: '无法切换输出设备，请在播放设置检查。',
    presets: '选择预设',
    eq: '均衡器 · 自定义预设',
    advanced: '声音微调',
    devices: '设备与系统音效',
    account: '管理本地名称（不区分歌单或设置）',
    maintenance: '缓存、版本与数据维护',
    category: '当前预设',
  },
  'zh-tw': {
    exclusive: '場景與音質配方只選一種。裝置校正和變調可單獨調整。',
    chooseDefault: '切換到系統預設輸出',
    blocked: '指定輸出裝置時，應用程式內的音效不參與播放。可保留裝置或手動切換。',
    switchFailed: '無法切換輸出裝置，請在播放設定檢查。',
    presets: '選擇預設',
    eq: '等化器 · 自訂預設',
    advanced: '聲音微調',
    devices: '裝置與系統音效',
    account: '管理本機名稱（不區分歌單或設定）',
    maintenance: '快取、版本與資料維護',
    category: '目前預設',
  },
  'en-us': {
    exclusive: 'Choose a scene or a listening preset. Device calibration and pitch are adjusted separately.',
    chooseDefault: 'Use system default output',
    blocked: 'A specific output device bypasses in-app effects. Keep it or switch manually.',
    switchFailed: 'Could not switch output. Check the playback settings.',
    presets: 'Presets',
    eq: 'Equalizer · custom presets',
    advanced: 'Sound adjustments',
    devices: 'Device and system audio',
    account: 'Manage local names (shared playlists and settings)',
    maintenance: 'Cache, version, and data maintenance',
    category: 'Current preset',
  },
  'ko-kr': {
    exclusive: '장면 또는 청취 환경 프리셋을 선택하세요. 장치 보정과 음정은 별도로 조정됩니다.',
    chooseDefault: '시스템 기본 출력 사용',
    blocked: '출력 장치를 지정하면 앱 음향 효과를 사용하지 않습니다. 장치를 유지하거나 직접 변경하세요.',
    switchFailed: '출력을 변경할 수 없습니다. 재생 설정을 확인하세요.',
    presets: '프리셋',
    eq: '이퀄라이저 · 사용자 프리셋',
    advanced: '음향 조정',
    devices: '장치 및 시스템 오디오',
    account: '로컬 이름 관리 (재생목록 및 설정 공유)',
    maintenance: '캐시, 버전 및 데이터 관리',
    category: '현재 프리셋',
  },
}
export const useSettingsLabels = () => computed(() =>
  labels[String(appSetting['common.langId']).toLowerCase()] || labels['zh-cn'])
