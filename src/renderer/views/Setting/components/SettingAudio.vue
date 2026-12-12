<!-- P31：音效中心。应用内 Web Audio 音效（真实作用于播放）+ 系统音效面板入口 -->
<!-- P32：从「六个预设按钮 + 三段开关」变成一张能读的卡：
     ① 10 段增益的实时曲线（改哪一档，柱子立刻动，不用去播放条上的调音浮层对照）
     ② 预设按听感分三组（人声 / 节奏 / 场景）共 12 档，卡头右侧报当前挂的是哪一档
     ③ 3D 环绕 / 混响 / 变调 / 系统面板各占一段，顺序与信号链一致。 -->
<!-- P34：上面那 12 档只动频响，所以听起来「都是常规的 EQ」。
     真正拉开听感差距的是「频响 + 混响 + 声场」三个维度一起动 —— 这也是网易云那套
     （3D 环绕 / 清澈人声 / 音乐厅 / 留声机…）的做法。这轮加了 10 档场景音效：
     每档同时写 EQ 十段、混响脉冲与干湿比、3D 环绕开关，一键换听感。
     原来那三个滑块（环绕速度/半径、混响选择/干湿、变调）降级收进「高级微调」折叠区：
     它们是同一批参数的旋钮，场景音效已经覆盖常用，滑块留给想再拧两格的人。 -->
<template>
  <dl :class="$style.audio">
    <dt>{{ t('setting_audio') }}</dt>

    <!-- P45：机型校准放在最前。它回答的是"我这台机器该怎么补偿"，
         是后面所有档位的地基 —— 先用均衡器拧半天，再发现设备天生缺 3kHz，等于白拧。 -->
    <dd>
      <div :class="$style.head">
        <h3 id="setting_audio_calib">{{ t('setting_audio_calib') }}</h3>
        <button type="button" :class="$style.resetBtn" data-audio-calib="auto" @click="autoDetect">
          {{ t('setting_audio_calib_auto') }}
        </button>
      </div>
      <div :class="$style.presets" role="radiogroup" :aria-labelledby="'setting_audio_calib'">
        <base-btn
          v-for="id in CALIB_IDS" :key="id" min
          :class="{ [$style.presetOn]: currentCalib === id }"
          :aria-checked="String(currentCalib === id)" role="radio"
          :data-audio-calib="id"
          @click="applyCalib(id)"
        >{{ t('setting_audio_calib_' + id) }}</base-btn>
      </div>
      <p :class="$style.hint">{{ t('setting_audio_calib_hint') }}</p>
      <p v-if="currentCalib === 'off'" :class="$style.nudge" data-audio-calib-nudge>{{ t('setting_audio_calib_nudge') }}</p>
      <p v-if="calibStatus" :class="$style.hint" role="status" aria-live="polite" data-audio-calib-status>{{ calibStatus }}</p>
    </dd>

    <dd>
      <div :class="$style.head">
        <h3 id="setting_audio_scene">{{ t('setting_audio_scene') }}</h3>
        <span :class="$style.current" data-audio-scene-current>{{ t('setting_audio_eq_current', { name: currentSceneName }) }}</span>
      </div>

      <!-- 十个场景音效：名字 + 三字描述。只有名字的话「教堂 / 浴室」还能猜，
           「LiveHouse / 留声机」就只是四个字，用户得逐个点着试才知道是什么味道。 -->
      <div :class="$style.scenes" role="radiogroup" :aria-labelledby="'setting_audio_scene'">
        <button
          v-for="scene in scenes" :key="scene.id" type="button" role="radio" ignore-tip
          :aria-checked="String(scene.active)" :aria-label="`${scene.name}：${scene.desc}`"
          :class="[$style.scene, { [$style.sceneOn]: scene.active }]"
          :data-audio-scene="scene.id"
          @click="applyEffect(scene)"
        >
          <span :class="$style.sceneName">{{ scene.name }}</span>
          <span :class="$style.sceneDesc">{{ scene.desc }}</span>
        </button>
      </div>
      <p :class="$style.hint">{{ t('setting_audio_scene_hint') }}</p>
      <p v-if="vinylActive" :class="$style.hint" data-audio-vinyl-hint>{{ t('setting_audio_vinyl_hint') }}</p>
    </dd>

    <!-- P47：音质配方。与上面的场景音效刻意分开：场景是「换一个空间听」，
         配方是「按设备和场合把频响修正到不难听」。两者都写 EQ，所以互斥 ——
         点配方会把混响 / 环绕 / 黑胶清掉，卡里的 hint 已经把这件事说清楚。 -->
    <dd>
      <div :class="$style.head">
        <h3 id="setting_audio_recipe">{{ t('setting_audio_recipe') }}</h3>
        <span :class="$style.current" data-audio-recipe-current>{{ t('setting_audio_eq_current', { name: currentRecipeName }) }}</span>
      </div>
      <div :class="[$style.scenes, $style.recipes]" role="radiogroup" :aria-labelledby="'setting_audio_recipe'">
        <button
          v-for="recipe in recipes" :key="recipe.id" type="button" role="radio" ignore-tip
          :aria-checked="String(recipe.active)" :aria-label="`${recipe.name}：${recipe.desc}`"
          :class="[$style.scene, { [$style.sceneOn]: recipe.active }]"
          :data-audio-recipe="recipe.id"
          @click="applyEffect(recipe)"
        >
          <span :class="$style.sceneName">{{ recipe.name }}</span>
          <span :class="$style.sceneDesc">{{ recipe.desc }}</span>
        </button>
      </div>
      <p :class="$style.hint">{{ t('setting_audio_recipe_hint') }}</p>
    </dd>

    <dd>
      <div :class="$style.head">
        <h3 id="setting_audio_eq">{{ t('setting_audio_eq_preset') }}</h3>
        <span :class="$style.current" data-audio-current>{{ t('setting_audio_eq_current', { name: currentPreset }) }}</span>
        <!-- M2：总开关。改造前想 A/B 对比「EQ 到底有没有用」，只能把十段抄下来再抄回去。
             关掉时十段节点增益推到 0，曲线本身留在设置里 —— 再打开就是原样。 -->
        <base-checkbox
          id="setting_audio_eq_enabled"
          :class="$style.eqToggle"
          :label="t('setting_audio_eq_enabled')"
          :model-value="eqEnabled"
          @update:model-value="toggleEq"
        />
        <button type="button" :class="$style.resetBtn" data-audio-preset="reset" @click="resetEq">
          {{ t('setting_audio_eq_reset') }}
        </button>
      </div>

      <!-- 曲线不是装饰：每条柱读的是 appSetting 里的真实增益，播放中改预设会跟着动 -->
      <div :class="$style.spectrum" role="img" :aria-label="t('setting_audio_spectrum')" data-audio-spectrum>
        <div
          v-for="band in bands" :key="band.hz" :class="$style.band"
          :title="`${band.hz}Hz · ${band.gain > 0 ? '+' : ''}${band.gain}dB`"
        >
          <!-- 0dB 时柱高为 0，只剩一条淡竖轨 → 整条曲线看起来像没渲染。
               给零位单独一道短刻度：平坦状态也读得成「十段都在，当前是平的」 -->
          <span v-if="band.gain === 0" :class="$style.bandZero" />
          <span v-else :class="[band.gain > 0 ? $style.bandUp : $style.bandDown]" :style="{ height: (band.gain > 0 ? band.up : band.down) + '%' }" />
          <span v-if="band.tick" :class="$style.bandLabel">{{ band.tick }}</span>
        </div>
      </div>
      <p v-if="!eqEnabled" :class="$style.hint" role="status" data-audio-eq-off>{{ t('setting_audio_eq_disabled_hint') }}</p>

      <div :class="$style.presetGroups">
        <div v-for="group in presetGroups" :key="group.id" :class="$style.presetRow" role="group" :aria-label="group.title">
          <span :class="$style.presetLabel">{{ group.title }}</span>
          <div :class="$style.presets">
            <base-btn
              v-for="preset in group.items" :key="preset.name" min
              :class="[$style.preset, { [$style.presetOn]: preset.active }]"
              :aria-pressed="String(preset.active)" :data-audio-preset="preset.name"
              @click="applyPreset(preset)"
            >{{ t('player__sound_effect_biquad_filter_preset_' + preset.name) }}</base-btn>
          </div>
        </div>
      </div>
      <p :class="$style.hint">{{ t('setting_audio_eq_hint') }}</p>
    </dd>

    <!-- 场景音效与上面的预设都已经改过这三组参数，这里的滑块是「再拧细一点」。
         常年展开会让卡长到 1000+，而这几个旋钮一周也拧不到一次 —— 收进 details，
         原生折叠、键盘可用，不需要额外状态。 -->
    <dd>
      <details :class="$style.advance" data-audio-advance>
        <summary :class="$style.advanceSummary">{{ t('setting_audio_advance') }}</summary>
        <div :class="$style.advanceBody">
          <audio-character />
          <audio-width />
          <audio-panner />
          <audio-convolution />
          <pitch-shifter />
        </div>
      </details>
    </dd>

    <dd>
      <h3 id="setting_audio_system">{{ t('setting_audio_system') }}</h3>
      <div :class="$style.presets" role="group" :aria-labelledby="'setting_audio_system'">
        <base-btn min data-audio-panel="nahimic" @click="openPanel('nahimic')">{{ t('setting_audio_panel_nahimic') }}</base-btn>
        <base-btn min data-audio-panel="realtek" @click="openPanel('realtek')">{{ t('setting_audio_panel_realtek') }}</base-btn>
        <base-btn min data-audio-panel="windows" @click="openPanel('windows')">{{ t('setting_audio_panel_windows') }}</base-btn>
      </div>
      <p :class="$style.hint" role="status" aria-live="polite" data-audio-status>{{ statusText }}</p>
      <p :class="$style.hint">{{ t('setting_audio_system_hint') }}</p>
    </dd>
  </dl>
</template>

<script>
import { computed, ref } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, saveMediaDeviceId, updateSetting } from '@renderer/store/setting'
import { guessToneProfile, setMediaDeviceId } from '@renderer/plugins/player'
// M2：曲线 / 场景 / 配方 / 机型推荐档位全部来自 effects.ts 这一处。
// 改造前曲线在这里（hz31 形状）、场景在下面（eq 数组形状）、机型提示又是第三份
// 0–20 整数，而 tone.ts 用的是 0–1 小数 —— 四份数据三种形状。
import {
  CALIB_HINTS,
  EFFECT_RECIPES,
  EFFECT_SCENES,
  EQ_GAIN_LIMIT,
  EQ_FREQS,
  PRESET_CURVES,
  eqSettingKey,
  eqSettingOfCurve,
  findCurveByEq,
  isEffectActive,
  settingOfEffect,
  stateFromSetting,
  stateKey,
} from '@renderer/utils/audio/effects'
import { openAudioPanel } from '@renderer/utils/ipc'

import AudioPanner from '@renderer/components/common/SoundEffectBtn/AudioPanner.vue'
import AudioConvolution from '@renderer/components/common/SoundEffectBtn/AudioConvolution.vue'
import PitchShifter from '@renderer/components/common/SoundEffectBtn/PitchShifter.vue'
import AudioWidth from '@renderer/components/common/SoundEffectBtn/AudioWidth.vue'
import AudioCharacter from '@renderer/components/common/SoundEffectBtn/AudioCharacter.vue'

// P45：机型校准。off 必须排第一，它是"什么都不做"的退路。
const CALIB_IDS = ['off', 'speakers', 'headphones', 'external', 'bluetooth', 'tv']
// 按听感分组，而不是沿用 PRESET_CURVES 的原始顺序：用户找的是「我这首歌想要什么味道」，
// 不是「厂商当年按什么顺序录的这九条曲线」
const PRESET_GROUPS = [
  { id: 'vocal', titleKey: 'setting_audio_group_vocal', names: ['vocal', 'soft', 'slow'] },
  { id: 'beat', titleKey: 'setting_audio_group_beat', names: ['pop', 'dance', 'rock', 'electronic', 'subwoofer'] },
  { id: 'scene', titleKey: 'setting_audio_group_scene', names: ['classical', 'jazz', 'acoustic', 'live'] },
]

// 键名拼装与幅值上限都来自 effects.ts —— 改造前这里又各写了一遍
const hzKey = eqSettingKey

export default {
  name: 'SettingAudio',
  components: {
    AudioWidth,
    AudioPanner,
    AudioConvolution,
    PitchShifter,
    AudioCharacter,
  },
  setup() {
    const t = useI18n()
    const statusText = ref('')

    const eqValues = computed(() => EQ_FREQS.map(hz => Number(appSetting[hzKey(hz)]) || 0))
    const eqKey = computed(() => eqValues.value.join(','))

    const presetGroups = computed(() => PRESET_GROUPS.map(group => ({
      id: group.id,
      title: t(group.titleKey),
      items: group.names
        .map(name => PRESET_CURVES.find(curve => curve.name === name))
        .filter(Boolean)
        .map(curve => ({
          ...curve,
          active: curve.eq.join(',') === eqKey.value,
        })),
    })))

    const currentPreset = computed(() => {
      if (eqValues.value.every(gain => gain === 0)) return t('setting_audio_eq_flat')
      const hit = findCurveByEq(eqValues.value)
      return hit ? t('player__sound_effect_biquad_filter_preset_' + hit.name) : t('setting_audio_eq_custom')
    })

    // 一个档位算「当前」，要频响、混响文件、干湿比、环绕开关、声场宽度、黑胶强度、
    // 三项音色全对上 —— 只比 EQ 会把「调过混响的音乐厅」也认成音乐厅，
    // 用户拧完旋钮看不到状态变化。
    // M2：这套判据搬进 effects.ts 的 stateFromSetting / stateFromEffect / stateKey，
    // 与写入路径 settingOfEffect 共用同一张维度表 —— 加一个维度不会再漏改另一半。
    const currentState = computed(() => stateKey(stateFromSetting(key => appSetting[key])))

    // 场景与配方只差 i18n 前缀，数据形状完全一样，所以界面项从 effect 直接摊开生成。
    const labelKeyOf = preset => `setting_audio_${preset.kind === 'recipe' ? 'recipe' : 'scene'}_${preset.id}`
    const toItem = effect => ({
      ...effect,
      name: t(labelKeyOf(effect)),
      desc: t(labelKeyOf(effect) + '_desc'),
      active: isEffectActive(effect, currentState.value),
    })

    const scenes = computed(() => EFFECT_SCENES.map(toItem))
    const recipes = computed(() => EFFECT_RECIPES.map(toItem))

    const currentSceneName = computed(() => {
      const hit = EFFECT_SCENES.find(scene => isEffectActive(scene, currentState.value))
      return hit ? t('setting_audio_scene_' + hit.id) : t('setting_audio_scene_custom')
    })

    // 配方卡头的「当前」只在精确命中某一档时报名字。没命中时不写「自定义」——
    // 十有八九用户正挂着某个场景音效，说成「自定义」会让人以为自己手滑改了参数。
    const currentRecipeName = computed(() => {
      const hit = EFFECT_RECIPES.find(recipe => isEffectActive(recipe, currentState.value))
      return hit ? t('setting_audio_recipe_' + hit.id) : t('setting_audio_recipe_none')
    })

    // 柱高按「半幅百分比」算：正值向上长、负值向下长，0 落在中线
    const bands = computed(() => EQ_FREQS.map((hz, i) => {
      const gain = eqValues.value[i]
      const pct = Math.min(Math.abs(gain), EQ_GAIN_LIMIT) / EQ_GAIN_LIMIT * 100
      return {
        hz,
        gain,
        up: gain > 0 ? pct : 0,
        down: gain < 0 ? pct : 0,
        tick: i === 0 ? '31' : (i === EQ_FREQS.length - 1 ? '16k' : ''),
      }
    }))

    // 与 BiquadFilter.vue 的 handleUpdate 保持一致：
    // 非默认输出设备下 Web Audio 链路不参与播放，先切回 default 再改频段
    const ensureDefaultDevice = async() => {
      if (appSetting['player.mediaDeviceId'] == 'default') return
      await setMediaDeviceId('default').catch(_ => _)
      saveMediaDeviceId('default')
    }

    const applyPreset = async(curve) => {
      await ensureDefaultDevice()
      updateSetting(eqSettingOfCurve(curve, true))
      statusText.value = t('setting_audio_eq_applied', { name: t('player__sound_effect_biquad_filter_preset_' + curve.name) })
    }

    // 一次把十项参数一起写：useSoundEffect 里各自的 watch 会分别落到
    // biquad gain / convolver buffer+干湿 / panner 启停 / 音色支路，不需要在这里碰音频节点。
    // 场景与配方走同一条路径 —— 区别只在数据里填了哪几个维度，没填的一律归零。
    // M2：这份「十项」原来在这里手写一遍、在 presetStateKey 里再手写一遍，
    // 现在只剩 effects.ts 的 settingOfEffect 一处。
    const applyEffect = async(effect) => {
      if (!effect) return
      await ensureDefaultDevice()
      updateSetting(settingOfEffect(effect))
      statusText.value = t('setting_audio_eq_applied', { name: t(labelKeyOf(effect)) })
    }

    // 「重置」只清十段增益，不动混响 / 环绕 / 声场 —— 那是场景与配方的地盘。
    // 和场景里的「原声」不是一回事：原声会把空间效果一起关掉。
    const resetEq = async() => {
      await ensureDefaultDevice()
      updateSetting(eqSettingOfCurve(null))
      statusText.value = t('setting_audio_eq_reset_done')
    }

    const openPanel = async(panel) => {
      try {
        await openAudioPanel(panel)
        statusText.value = t('setting_audio_opened')
      } catch (err) {
        statusText.value = t('setting_audio_open_fail', { message: err.message })
      }
    }

    // 黑胶会真的叠加底噪，不说清楚会被当成播放器坏了（Folia 那边被报过两次障）
    const vinylActive = computed(() => Number(appSetting['player.soundEffect.vinyl.amount']) > 0)

    // ── M2：均衡器总开关（对齐 Alger 的 EQ bypass）──────────────────
    // 关掉只是把十段节点增益推 0，曲线完整留在设置里，所以能随时来回 A/B。
    // 与「重置」是两件事：重置会真的把曲线抹平。
    const eqEnabled = computed(() => appSetting['player.soundEffect.biquadFilter.enable'])
    const toggleEq = async(value) => {
      await ensureDefaultDevice()
      updateSetting({ 'player.soundEffect.biquadFilter.enable': value === true })
    }

    // ── P45：机型校准 ────────────────────────────────────────────────
    const calibStatus = ref('')
    const currentCalib = computed(() => appSetting['player.soundEffect.calibration.profile'] ?? 'off')

    // 切档案时顺手把低频补偿 / 耳机串扰调到该设备的推荐档位。
    // 这一步是有意为之：用户点"笔记本扬声器"期待的是"按这台机器调好"，
    // 而不是"只改了一个我还不认识的均衡曲线，剩下三个旋钮你自己拧"。
    const applyCalib = async(id) => {
      await ensureDefaultDevice()
      const hints = CALIB_HINTS[id] ?? CALIB_HINTS.off
      updateSetting({
        'player.soundEffect.calibration.profile': id,
        'player.soundEffect.bass.amount': hints.bass,
        'player.soundEffect.crossfeed.amount': hints.crossfeed,
      })
      calibStatus.value = t('setting_audio_calib_applied', { name: t('setting_audio_calib_' + id) })
    }

    const autoDetect = async() => {
      try {
        const id = await guessToneProfile()
        if (id == 'off') {
          calibStatus.value = t('setting_audio_calib_auto_fail')
          return
        }
        await applyCalib(id)
      } catch (err) {
        calibStatus.value = t('setting_audio_calib_auto_fail_with', { message: err.message })
      }
    }

    return {
      t,
      currentPreset,
      currentSceneName,
      currentRecipeName,
      scenes,
      recipes,
      presetGroups,
      bands,
      statusText,
      vinylActive,
      eqEnabled,
      toggleEq,
      CALIB_IDS,
      currentCalib,
      calibStatus,
      applyCalib,
      autoDetect,
      applyEffect,
      applyPreset,
      resetEq,
      openPanel,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.audio {
  margin: 0;
}

.head {
  display: flex;
  align-items: baseline;
  gap: @space-4;

  h3 {
    margin: 0;
    margin-right: auto;
  }
}

.current {
  flex: none;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  white-space: nowrap;
}

/* M2：均衡器总开关。贴在「当前：××」右侧、重置左边 —— 三样东西说的是同一个对象。
   不加粗、不换行：卡头这一行已经有标题在抢占宽度的右侧。 */
.eqToggle {
  flex: none;
  font-size: var(--den-fs-label);
  white-space: nowrap;
}

/* 「重置」不是第十三档预设，所以不进那三行（原来它挂在「场景」末尾，
   读起来像一种场景）。放在卡头右侧，和「当前：××」并排：说的是同一个对象。 */
.resetBtn {
  flex: none;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-label);
  line-height: 1.4;
  cursor: pointer;
  transition: opacity @transition-fast;

  &:hover {
    opacity: .72;
  }
  &:focus-visible {
    outline: none;
    border-radius: @radius-control;
    box-shadow: var(--color-focus-ring);
  }
}

/* 场景音效：一格一个味道。固定五列 —— auto-fill 在宽卡上会排成 6+4，
   第二行短一截，看起来像没加载完；固定五列两行才是"十个选项"的形状。
   63px 是窄卡（828 单列）下的极限，所以名字要短，「LiveHouse」放在描述位。 */
.scenes {
  // 从 grid 换成 flex-wrap：场景档原本是 10 个（5×2 正好填满），P36 加黑胶后
  // 变成 11 个，grid 会把最后一个孤零零留在最后一行的最左边，右边空出四格。
  // flex 下用同样的五等分宽度，配合 justify-content: center，最后一行不满时自动居中。
  display: flex;
  flex-wrap: wrap;
  gap: @space-15;
  margin-bottom: @space-05;
  justify-content: center;
}

// 配方只有 6 条，按五等分排会变成 5+1（最后一行单张居中，看着像漏了一个）。
// 改成三等分：两行各 3 张，格子也宽得足以放下「谐波补低音」这类四字描述。
.recipes .scene {
  flex: 0 0 calc((100% - 12px) / 3);
}

/* P50：边缘重做。原来 1px 的 --color-line + 透明底 —— 白卡上这条线只有
   rgb(230,232,236) 一级的对比，13 张格子并排时彼此连成一片，看不出「这是一颗按钮」，
   更像卡里划出来的几个字。现在给三层：实底色（raised，比卡片亮/暗一档）、
   line-strong 描边（约 2:1，肉眼能立住）、1px 投影（离开纸面一点点）。
   只加粗描边不加底色仍然不行 —— 铺满的框线会把整片变成表格。 */
.scene {
  display: flex;
  flex-direction: column;
  gap: 1px;
  box-sizing: border-box;
  min-width: 0;
  // 五等分（含 4 个 6px 间隙）。原来靠 grid 的 1fr，换 flex 后要自己算。
  flex: 0 0 calc((100% - 24px) / 5);
  padding: @space-15 @space-2 @space-2;
  border: 1px solid var(--color-line-strong);
  border-radius: 7px;
  background-color: var(--color-raised);
  box-shadow: @elevation-1;
  text-align: left;
  cursor: pointer;
  transition: border-color @transition-fast, background-color @transition-fast, box-shadow @transition-fast;

  &:hover {
    border-color: var(--color-primary);
    background-color: var(--color-hover);
  }
  &:active {
    box-shadow: none;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--color-focus-ring);
  }
}

/* 选中态与均衡器预设同一套语言：主色描边 + 名字提色。
   底色用最淡的一档主色（alpha .1）而不是填实 —— 实底会把十格变成一片色块。
   P50：描边从「1px 边框 + inset 1px 影」改成 2px 实边（inset 影改到 -1px 吃进边框内侧），
   在 13 格里找当前那一个，靠的是边框厚度的差，而不是色相的差。 */
.sceneOn {
  border-color: var(--color-primary);
  background-color: var(--color-primary-alpha-900);
  box-shadow: inset 0 0 0 1px var(--color-primary), 0 1px 2px rgba(0, 0, 0, .04);

  .sceneName {
    color: var(--color-primary-dark-200);
    font-weight: 500;
  }
  .sceneDesc {
    color: var(--color-primary-alpha-400);
  }
}

.sceneName {
  overflow: hidden;
  color: var(--color-font);
  font-size: var(--den-fs-body);
  line-height: 1.35;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.sceneDesc {
  overflow: hidden;
  color: var(--color-font-label);
  font-size: var(--den-fs-num); // 场景描述小字，跟随密度 num 档
  line-height: 1.3;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 10 段曲线：半幅 16px（band 高 34，中线在 17），下方 14px 留给两端频率标。
   底衬用 --color-panel：卡片是白面，曲线区是「内凹的仪表盘」——
   不给底衬时这片 48px 的淡线在卡里几乎不可见，像没加载完。 */
.spectrum {
  display: flex;
  flex-flow: row nowrap;
  align-items: flex-start;
  gap: 3px;
  box-sizing: border-box;
  height: 48px;
  margin: @space-05 0 @space-25;
  padding: 0 8px 14px;
  border-radius: @radius-control;
  background-color: var(--color-panel);
}

.band {
  position: relative;
  flex: 1 1 0;
  height: 34px;
  min-width: 0;

  /* 中线：压在柱子的 zero 位置，让「加了还是减了」一眼可见 */
  &::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 1px;
    background-color: var(--color-line-strong);
  }

  /* 每段一条竖轨。平坦（全部 0dB）时柱高为 0，没有竖轨这 48px 就是一格空白，
     看起来像没渲染出来；有竖轨才读得成「十段均衡器，当前是平的」。
     用 line-strong 而不是 line：--color-line 在暗色的卡片底上几乎不可见。 */
  &::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    width: 1px;
    margin-left: -.5px;
    background-color: var(--color-line-strong);
    opacity: .55;
  }
}

.bandUp,
.bandDown {
  position: absolute;
  left: 20%;
  right: 20%;
  z-index: 1;                 /* 压在竖轨之上，否则中线会从柱子上穿过去 */
  border-radius: 2px;
  background-color: var(--color-primary);
  transition: height @transition-fast;
}

/* 零位刻度：0dB 的柱子，宽度与柱体一致、厚 2px，居中压在中线上 */
.bandZero {
  position: absolute;
  left: 20%;
  right: 20%;
  top: 50%;
  z-index: 1;
  height: 2px;
  margin-top: -1px;
  border-radius: 1px;
  background-color: var(--color-primary-alpha-400);
  transition: opacity @transition-fast;
}

.bandUp {
  bottom: 50%;
  margin-bottom: 1px;
}

.bandDown {
  top: 50%;
  margin-top: 1px;
  /* 负增益走主色的降饱和版本：同一根柱子，方向不同，强度也不同 */
  background-color: var(--color-primary-alpha-400);
}

/* 只标两端频率：中间八段都标出来会挤成一条糊线，柱子的 title 里有精确值 */
.bandLabel {
  position: absolute;
  left: 50%;
  bottom: -13px;
  transform: translateX(-50%);
  color: var(--color-font-label);
  font-size: var(--den-fs-num); // 滑杆刻度小字，跟随密度 num 档
  line-height: 1;
  white-space: nowrap;
}

.presetGroups {
  display: flex;
  flex-flow: column nowrap;
  gap: @space-15;
  margin-top: @space-15;
}

.presetRow {
  display: flex;
  flex-flow: row nowrap;
  align-items: flex-start;
  gap: @space-25;
}

.presetLabel {
  flex: none;
  width: 34px;
  padding-top: @space-1;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.4;
}

.presets {
  display: flex;
  flex-flow: row wrap;
  gap: @space-15;
  min-width: 0;

  /* 当前挂着的这一档：主色描边，不填底色（填了会和选中的分段控件撞语义）。
     两段选择器是刻意的 —— base-btn 自己的 .btn / .min 也是单类，顺序不可依赖。 */
  .presetOn {
    box-shadow: inset 0 0 0 1px var(--color-primary);
    color: var(--color-primary-dark-200);
    font-weight: 500;
  }
}

/* 高级微调：默认收起。summary 去掉浏览器自带的三角，自己画一个会转的箭头 ——
   原生三角在 12px 字旁显得过大，而且和这套卡片的描边语言不搭。 */
.advance {
  border-top: 1px solid var(--color-line);
  padding-top: @space-25;

  &[open] .advanceSummary::before {
    transform: rotate(90deg);
  }
}

.advanceSummary {
  display: flex;
  align-items: center;
  gap: @space-15;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
  list-style: none;
  cursor: pointer;
  transition: color @transition-fast;

  &::-webkit-details-marker {
    display: none;
  }
  &::before {
    content: '';
    width: 0;
    height: 0;
    border-top: 3.5px solid transparent;
    border-bottom: 3.5px solid transparent;
    border-left: 4.5px solid currentColor;
    transition: transform @transition-fast;
  }
  &:hover {
    color: var(--color-font);
  }
  &:focus-visible {
    outline: none;
    border-radius: @radius-control;
    box-shadow: var(--color-focus-ring);
  }
}

.advanceBody {
  display: flex;
  flex-flow: column nowrap;
  gap: 18px;
  padding-top: 14px;
}

.hint {
  margin: @space-15 0 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}

/* 未校准时的提示。用主色而不是灰色：这条是"点一下就会变好听"的操作指引，
   和上面那些解释性文字不是一个分量，压低成灰字就没人看了。 */
.nudge {
  margin: @space-15 0 0;
  color: var(--color-primary-dark-200);
  font-size: var(--den-fs-label);
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .bandUp,
  .bandDown {
    transition: none;
  }
}
</style>
