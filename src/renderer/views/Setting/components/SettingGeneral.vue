<!-- Modified by Sonar Hub contributors, 2026-12-12. Upstream attribution: NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-24 -->
<!-- P21：原「基本设置」是一张 10 段的巨型卡片（动画/主题/音源/窗口/字号/字体/语言/…），
     卡片名既不是「基本」也不只一项。按「改行为」与「改外观」拆成两张：
     这里只留行为与语言/音源，外观项移到 SettingAppearance。 -->
<!-- P32：音源那一整段搬去 SettingSource。原来音源在两处出现：这张卡的「自定义源」
     （19 行单选框）与「内容」组的「音源管理」（19 行仓库列表）—— 同一批源两套界面、
     两套操作语言，用户问的正是「这两个音源可以做成一个吧」。现在本卡只剩行为与语言。 -->
<template lang="pug">
dt#basic {{ $t('setting__basic') }}
dd
  div
    .gap-top
      base-checkbox(id="setting_show_animate" :model-value="appSetting['common.isShowAnimation']" :label="$t('setting__basic_show_animation')" @update:model-value="updateSetting({'common.isShowAnimation': $event})")
    .gap-top
      base-checkbox(id="setting_to_tray" :model-value="appSetting['tray.enable']" :label="$t('setting__basic_to_tray')" @update:model-value="updateSetting({'tray.enable': $event})")
    .p.gap-top
      base-btn.btn(min @click="isShowPlayTimeoutModal = true") {{ $t('setting__play_timeout')}} {{ timeLabel ? ` (${timeLabel})` : '' }}

dd
  h3#basic_lang {{ $t('setting__basic_lang') }}
  div
    //- P21：语言是四选一，与其它单选行统一成分段控件（原为一排原生 radio 圆点）
    setting-segmented(
      name="lang" :aria-label="$t('setting__basic_lang')"
      :options="langOptions" :model-value="appSetting['common.langId']"
      @update:model-value="updateSetting({'common.langId': $event})")

play-timeout-modal(v-model="isShowPlayTimeoutModal")
</template>

<script>
import { computed, ref } from '@common/utils/vueTools'
import { langList } from '@root/lang'
import { useTimeout } from '@renderer/core/player/timeoutStop'

import PlayTimeoutModal from './PlayTimeoutModal.vue'
import SettingSegmented from './SettingSegmented.vue'
import { appSetting, updateSetting } from '@renderer/store/setting'

export default {
  name: 'SettingGeneral',
  components: {
    PlayTimeoutModal,
    SettingSegmented,
  },
  setup() {
    const langOptions = computed(() => langList.map(item => ({ value: item.locale, label: item.name })))
    const isShowPlayTimeoutModal = ref(false)
    const { timeLabel } = useTimeout()

    return {
      appSetting,
      updateSetting,
      isShowPlayTimeoutModal,
      timeLabel,
      langOptions,
    }
  },
}
</script>
