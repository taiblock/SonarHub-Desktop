<!-- Modified by Sonar Hub contributors, 2026-12-13. See NOTICE. -->
<!-- Modified by lx-optimize, 2026-11-21; Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <div :class="$style.page">
    <div :class="$style.column">
      <!-- P32：这一条从「标题 + 分组胶囊」改成导航条。原来「设置」是页面上最大的字，
           分组胶囊是淡色块 —— 最该被点的东西像个 tag，最不该抢注意力的东西最重。
           现在：页名降成小节标签（右侧一条竖线收尾），分组升成下划线 tab（选中靠字重 + 2px 主色线），
           筛选框仍在右端吃空档（P24）。 -->
      <header :class="$style.head">
        <h1 :class="$style.h1">{{ t('setting') }}</h1>
        <nav :class="$style.groups" role="tablist" :aria-label="t('setting')" @keydown="onGroupKey">
          <button
            v-for="group in groups" :id="'settings-tab-' + group.id" :key="group.id"
            type="button" role="tab" aria-controls="settings-panel" ignore-tip
            :tabindex="activeGroup.id == group.id ? 0 : -1"
            :aria-selected="activeGroup.id == group.id"
            :class="[$style.groupTab, { [$style.groupTabActive]: activeGroup.id == group.id }]"
            @click="selectGroup(group.id)"
          >{{ group.title }}</button>
        </nav>
        <!-- P24：宽屏铺满后标题行右侧空出近千像素，正好放设置筛选 ——
             23 张卡片里找一个开关，比在瀑布流里滚着看快得多 -->
        <div :class="$style.filter">
          <svg :class="$style.searchIcon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5" /><path d="m15 15 5 5" /></svg>
          <base-input
            class="ignore-esc" type="search" :trim="false" :auto-paste="false"
            :class="{ [$style.hasText]: keyword }"
            :placeholder="t('setting_page_search')"
            :aria-label="t('setting_page_search')"
            data-setting-filter
            :model-value="keyword"
            @update:model-value="setKeyword"
            @keydown.esc.stop="clearFilter"
          />
          <button
            v-if="keyword" type="button" :class="$style.clearFilter"
            :title="t('history__clear')" :aria-label="t('history__clear') + ' · ' + t('setting_page_search')"
            @click="clearFilter"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      </header>

      <!-- P32：组内目录条。一组 3–5 张卡，卡片高度差极大（密度卡 104、桌面歌词卡 1000+），
           滚动后卡头就看不见了 —— 原来只能靠卡片左上角的编号回忆「这是第几块」。
           目录条把这一组的卡名常驻在标题行下方：点一下滚到那张卡，滚动时当前卡高亮。
           编号因此退场：它只是「这是第几块」，而目录条是「这块叫什么、在哪儿、能点」。 -->
      <nav v-if="!keyword" :class="$style.jump" :aria-label="t('setting_page_toc')" data-setting-jump>
        <button
          v-for="item in activeGroup.items" :key="'jump-' + item.id"
          type="button" ignore-tip
          :class="[$style.jumpBtn, { [$style.jumpBtnActive]: item.id === activeToc }]"
          :aria-current="item.id === activeToc ? 'true' : null"
          :data-jump="item.id"
          @click="scrollToSetting(item.id)"
        >{{ item.short ?? item.title }}</button>
      </nav>

      <div id="settings-panel" ref="dom_body_ref" class="scroll" :class="$style.body" role="tabpanel" :aria-labelledby="'settings-tab-' + activeGroup.id">
        <p v-if="matchCount === 0" :class="$style.empty" role="status" data-setting-empty>{{ t('setting_page_search_empty') }}</p>
        <!-- P24：卡片改多列瀑布。多列容器必须比滚动容器矮一层（height:auto），
             否则 Chrome 会拿滚动容器的高度当列高，内容被横向挤成「一屏多列」。 -->
        <div ref="gridRef" :class="$style.grid" :data-setting-group="activeGroup.id">
          <section
            v-for="item in activeGroup.items" :key="item.id"
            :data-setting="item.id" :class="$style.card"
            :aria-labelledby="'settings-title-' + item.id"
          >
            <header :class="$style.cardHead">
              <h2 :id="'settings-title-' + item.id" :class="$style.cardTitle">{{ item.title }}</h2>
            </header>
            <div :class="[$style.cardBody, { [$style.cardBodyWide]: item.wide }]">
              <component :is="item.id" />
            </div>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from '@common/utils/vueTools'
import { useI18n } from '@renderer/plugins/i18n'
import { useRoute } from '@common/utils/vueRouter'

import { currentSetting } from './settingNavigation'
import SettingAppearance from './components/SettingAppearance.vue'
import SettingGeneral from './components/SettingGeneral.vue'
import SettingDensity from './components/SettingDensity.vue'
import SettingPlay from './components/SettingPlay.vue'
import SettingPlayDetail from './components/SettingPlayDetail.vue'
import SettingAudio from './components/SettingAudio.vue'
import SettingDesktopLyric from './components/SettingDesktopLyric.vue'
import SettingSearch from './components/SettingSearch.vue'
import SettingList from './components/SettingList.vue'
import SettingSource from './components/SettingSource.vue'
import SettingDownload from './components/SettingDownload.vue'
// R2：以下四张卡的组件文件已随功能整体删除（此前 P34 仅卸载、文件保留）：
//   SettingSync    数据同步要自建 lx-music-sync 服务端，单机用不到；主进程 sync
//                  模块与平台契约保留（安卓端走同一契约）。
//   SettingOpenAPI 开放 HTTP 接口给外部程序，主进程 openApi 模块与契约保留。
//   SettingOdc     两个「搜索后自动清空」开关已并进 SettingSearch。
//   SettingUpdate  本仓是本地分发版，更新 = 重新安装，整个更新子系统已移除。
import SettingHotKey from './components/SettingHotKey.vue'
import SettingNetwork from './components/SettingNetwork.vue'
import SettingBackup from './components/SettingBackup.vue'
import SettingOther from './components/SettingOther.vue'
import SettingAccount from './components/SettingAccount.vue'

export default {
  name: 'Setting',
  components: {
    SettingAppearance,
    SettingGeneral,
    SettingDensity,
    SettingPlay,
    SettingPlayDetail,
    SettingAudio,
    SettingDesktopLyric,
    SettingSearch,
    SettingList,
    SettingSource,
    SettingDownload,
    SettingHotKey,
    SettingNetwork,
    SettingBackup,
    SettingOther,
    SettingAccount,
  },
  setup() {
    const t = useI18n()
    const route = useRoute()

    const dom_body_ref = ref(null)

    // 16 项平铺时找不到东西，按「用户想干什么」分组；顺序即从上到下的可见顺序。
    // 组内的每一项 = 一张卡片（原来靠左目录点击切换，现在整组一次铺开）。
    // P34：从 5 组减到 4 组 —— 「数据与同步」那组三张卡里，同步要服务端、开放接口要外部客户端，
    // 只剩备份一张有用，挪进「系统与关于」。卡片总数 20 → 16。
    const groups = computed(() => [
      {
        id: 'appearance',
        title: t('setting_group__appearance'),
        items: [
          // P21：原来一张「基本设置」独占 10 段（动画/主题/音源/窗口/字号/字体/语言…），
          // 卡片名与内容对不上。按「改行为 / 改外观」拆成两张，密度卡紧跟界面卡（都与尺幅有关）。
          { id: 'SettingGeneral', title: t('setting__basic') },
          { id: 'SettingAppearance', title: t('setting__appearance') },
          // P5：判据锚是 data-setting="SettingDensity"，卡头编号沿用组内 index+1，不钉数字
          { id: 'SettingDensity', title: t('setting_density') },
          { id: 'SettingDesktopLyric', title: t('setting__desktop_lyric') },
          { id: 'SettingHotKey', title: t('setting__hot_key') },
        ],
      },
      {
        id: 'play',
        title: t('setting_group__play'),
        items: [
          // P50：音源并入「播放」，降为组内子页。P44 把它提成一级 tab，是因为
          // 它藏在「内容与搜索」第四张卡里没人找得到；但一个只装一张 19 行列表的
          // 一级 tab，占的是最贵的那排位置。放进「播放」组的首张卡 —— 组内目录条
          // 常驻把「音源」两个字摆在标题行下方，一样一眼可见，还少一个 tab。
          // 放首位而不是末尾：它是放歌的前置，先选源再谈怎么播。
          { id: 'SettingSource', title: t('setting_source') },
          { id: 'SettingPlay', title: t('setting__play') },
          { id: 'SettingPlayDetail', title: t('setting__play_detail') },
          // P31：均衡器/3D环绕/混响/变调 + 系统音效面板入口
          { id: 'SettingAudio', title: t('setting_audio') },
        ],
      },
      {
        id: 'content',
        title: t('setting_group__content'),
        items: [
          { id: 'SettingSearch', title: t('setting__search') },
          { id: 'SettingList', title: t('setting__list') },
          { id: 'SettingDownload', title: t('setting__download') },
        ],
      },
      {
        id: 'system',
        title: t('setting_group__system'),
        items: [
          // P34：备份从「数据与同步」组挪过来 —— 那一组另外两张卡（同步 / 开放接口）
          // 都需要外部服务配合，删掉后只剩一张卡撑不起一个分组
          { id: 'SettingBackup', title: t('setting__backup') },
          { id: 'SettingNetwork', title: t('setting__network') },
          { id: 'SettingOther', title: t('setting__other') },
          // V30 本地账号身份层：只管理本机身份标识，不隔离数据、不接云
          { id: 'SettingAccount', title: t('setting__account') },
          // P47：「关于」卡整张移除。它装的全是上游 lx-music 的品牌信息（GitHub 仓库、
          // Releases、官方 FAQ、Issue、落雪无痕署名、许可协议入口），对本地改造版是误导；
          // 版本号单独挪到下面 systems 组末尾的「版本」行里回答，不再需要一张卡。
        ],
      },
    ])

    const findGroupOf = name => groups.value.find(group => group.items.some(item => item.id == name))

    // 深链 /setting?name=SettingXxx 仍然有效：落到那一项所在的组，再滚到那张卡片
    const activeGroupId = ref(findGroupOf(route.query.name)?.id ?? groups.value[0].id)
    const activeGroup = computed(() => groups.value.find(group => group.id == activeGroupId.value) ?? groups.value[0])

    // 多列布局的 DOM 顺序不是屏幕上的高度顺序；同一行要区分用户点的是哪一列。
    const activeToc = ref(activeGroup.value.items[0].id)
    const gridRef = ref(null)
    let preferredToc = ''
    let tocRaf = 0
    let observer

    const scrollToSetting = name => {
      if (!activeGroup.value.items.some(item => item.id === name)) return
      preferredToc = name
      activeToc.value = name
      void nextTick(() => {
        const body = dom_body_ref.value
        const card = body?.querySelector('[data-setting="' + name + '"]')
        if (!card || !gridRef.value || preferredToc !== name || keyword.value) return
        // 只滚动内容区，避免 scrollIntoView 把整个设置页的标题与页签一起卷走。
        const top = card.getBoundingClientRect().top - gridRef.value.getBoundingClientRect().top
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('disableAnimation')
        body.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' })
      })
    }

    const syncActiveToc = () => {
      const body = dom_body_ref.value
      if (!body || !gridRef.value || keyword.value) return
      // 缩放后面板内边距可能是小数，目录和点击跳转共用卡片区实际起点。
      const offset = -gridRef.value.getBoundingClientRect().top
      const anchors = Array.from(body.querySelectorAll('[data-setting]'), card => ({
        id: card.dataset.setting,
        top: card.getBoundingClientRect().top + offset,
      }))
      activeToc.value = currentSetting(anchors, body.scrollTop, body.scrollHeight - body.clientHeight, preferredToc)
    }
    const handleBodyScroll = () => {
      if (tocRaf) return
      tocRaf = window.requestAnimationFrame(() => {
        tocRaf = 0
        syncActiveToc()
      })
    }

    // P24：筛选。只按卡片整块的可见文字匹配（字段名、开关标签、说明都在里面），
    // 匹配不到的卡片打 data-hidden 而不是从数组里删 —— 删了要重渲染组件，
    // 那些卡里的本地状态（当前的输入、弹窗开关）会跟着丢。
    const keyword = ref('')
    const matchCount = ref(null)

    const applyFilter = () => {
      const words = keyword.value.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean)
      const cards = dom_body_ref.value?.querySelectorAll('[data-setting]') ?? []
      if (!words.length) {
        for (const card of cards) card.removeAttribute('data-hidden')
        matchCount.value = null
        return
      }
      let hits = 0
      for (const card of cards) {
        const text = card.textContent.normalize('NFKC').toLowerCase()
        if (words.every(word => text.includes(word))) {
          card.removeAttribute('data-hidden')
          hits++
        } else {
          card.setAttribute('data-hidden', '')
        }
      }
      matchCount.value = hits
    }

    const setKeyword = value => { keyword.value = typeof value === 'string' ? value : '' }

    const clearFilter = event => {
      if (event.isComposing) return
      const input = event.currentTarget.parentElement.querySelector('[data-setting-filter]')
      if (!keyword.value) return input?.blur()
      keyword.value = ''
      input?.focus()
    }

    watch(keyword, () => {
      applyFilter()
      dom_body_ref.value?.scrollTo({ top: 0 })
      syncActiveToc()
    }, { flush: 'post' })

    const selectGroup = (id, target) => {
      if (id === activeGroupId.value && !target && !keyword.value) return
      activeGroupId.value = id
      keyword.value = ''
      preferredToc = ''
      activeToc.value = activeGroup.value.items[0].id
      if (target) {
        if (document.activeElement?.matches('[role=tab][aria-controls=settings-panel]')) {
          document.getElementById('settings-tab-' + id)?.focus({ preventScroll: true })
        }
        scrollToSetting(target)
        return
      }
      void nextTick(() => {
        dom_body_ref.value?.scrollTo({ top: 0 })
        syncActiveToc()
      })
    }

    const onGroupKey = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
      const buttons = Array.from(event.currentTarget.querySelectorAll('[role=tab]'))
      const index = buttons.indexOf(event.target)
      if (index < 0) return
      const count = buttons.length
      const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count, Home: 0, End: count - 1 }[event.key]
      if (next == null) return
      event.preventDefault()
      buttons[next].focus()
      selectGroup(groups.value[next].id)
    }

    onMounted(() => {
      dom_body_ref.value.addEventListener('scroll', handleBodyScroll, { passive: true })
      observer = new ResizeObserver(handleBodyScroll)
      observer.observe(dom_body_ref.value)
      observer.observe(gridRef.value)
      scrollToSetting(route.query.name)
      void nextTick(syncActiveToc)
    })

    onBeforeUnmount(() => {
      dom_body_ref.value?.removeEventListener('scroll', handleBodyScroll)
      observer?.disconnect()
      if (tocRaf) window.cancelAnimationFrame(tocRaf)
    })

    watch(() => route.query.name, name => {
      const group = findGroupOf(name)
      if (group) selectGroup(group.id, name)
    })

    return {
      t,
      groups,
      activeGroup,
      dom_body_ref,
      gridRef,
      selectGroup,
      clearFilter,
      onGroupKey,
      keyword,
      matchCount,
      setKeyword,
      activeToc,
      scrollToSetting,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

/* P11：设置页改成「单列卡片流」——页面自己一块底色（--color-panel），
   每张卡片是内容面（--color-canvas），靠 1px 描边和 8px 圆角分层。
   这样和 Veriscan 的浅色/深色映射一致（浅：灰页白卡；深：近黑页 #1E2126 卡）。 */
.page {
  container: settings-page / inline-size;
  --set-label-w: 160px;                        /* 左列字段名宽度：最长「正在播放歌词活动位置」11 字 */
  --set-col-gap: 14px;
  --set-control-h: max(var(--den-bar-ctrl-h), calc(var(--den-fs-body) * 1.5 + .375rem));
  --set-card-pad: calc(var(--den-card-pad) - 4px);  /* 标准档 14 → 10 */
  /* P24：卡片间距从 -4 改回原值。单列时 8px 够用，铺成两列后左右也隔着同样的 8px，
     框与框之间分不开，看起来像一张卡被划了几刀 */
  --set-card-gap: var(--den-card-gap);              /* 标准档 12 */
  /* P24：页边跟着窗口走。旧版是「固定 14 + 内容上限 1080」，
     1500 宽时左右各空 228（合计 456），卡片区只占页面 70%。 */
  --set-page-pad: clamp(10px, 1.05vw, 22px);
  /* 单卡最小宽。这个数不是审美挑的，是两头倒推出来的：
     下限 —— 最小的卡宽要能装下「窗口尺寸」那组六段控件（450）加卡片内边距；
     上限 —— 500 是「1116 窗口给 2 列、1500 窗口仍给 2 列」的唯一窄区间：
     1116 可用 1032，要 2 列就得 ≤(1032-8)/2=512；1500 可用 1408，
     要还停在 2 列就得 >(1408-16)/3≈464。取 500 同时满足两边。 */
  --set-card-min: 500px;

  display: flex;
  flex-flow: column nowrap;
  height: 100%;
  box-sizing: border-box;
  background-color: var(--color-panel);
}
/* P24：去掉 1080 上限，内容区铺满窗口；卡片自己靠多列控制宽窄，不用整页居中 */
.column {
  display: flex;
  flex-flow: column nowrap;
  flex: auto;
  min-height: 0;
  width: 100%;
}

/* P32：标题行改成「页名 + 分组 + 筛选」的一条带下划线的导航条。
   原来「设置」是页面上最大的字（14px 600 黑字），分组胶囊是淡绿底 —— 结果最该被点的
   东西（分组）像个 tag，最不该抢注意力的东西（页名）最重。现在反过来：
   页名降成小节标签（13px label 色，右侧一条 18px 高的竖线收尾），分组升成下划线 tab，
   选中项靠字体 + 2px 主色下划线，不靠底色块 —— 底色块会和卡片里那些「已选中」的
   胶囊控件撞语义，让人以为整块内容被选中了。 */
.head {
  flex: none;
  display: flex;
  align-items: stretch;
  gap: 18px;
  height: max(38px, calc(var(--set-control-h) + 12px));
  min-width: 0;
  padding: 0 var(--set-page-pad);
  border-bottom: 1px solid var(--color-line);
}
.h1 {
  flex: none;
  align-self: center;
  margin: 0 2px 0 0;
  padding-right: 14px;
  border-right: 1px solid var(--color-line);
  font-size: var(--den-fs-title);
  font-weight: 500;
  line-height: 18px;
  letter-spacing: .02em;
  color: var(--color-font-label);
}

.groups {
  flex: 0 1 auto;
  min-width: 0;
  display: flex;
  flex-flow: row nowrap;
  gap: 6px;
  margin-left: -5px;
  overflow-x: auto;

  &::-webkit-scrollbar {
    display: none;
  }
}
.groupTab {
  position: relative;
  flex: none;
  height: 100%;
  padding: 0 5px;
  border: none;
  background: none;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  white-space: nowrap;
  cursor: pointer;
  transition: color @transition-fast;

  /* 保留整条下划线，不让横向滚动容器裁掉最下方 1px。 */
  &::after {
    content: '';
    position: absolute;
    left: 5px;
    right: 5px;
    bottom: 0;
    height: 2px;
    border-radius: 1px;
    background-color: transparent;
    transition: background-color @transition-fast;
  }

  &:hover {
    color: var(--color-font);
  }
}
.groupTabActive {
  color: var(--color-font);
  font-weight: 600;

  &::after {
    background-color: var(--color-primary);
  }
}

/* 组内目录条：常驻在标题条下方，不随内容滚走。12px 字、无底色、无边框 ——
   它是「这一组有哪几张卡」的索引，不该比分组本身更响。 */
.jump {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  gap: 6px;
  height: calc(var(--set-control-h) + 4px);
  padding: 0 calc(var(--set-page-pad) - 5px);
  overflow-x: auto;

  &::-webkit-scrollbar {
    display: none;
  }
}
.jumpBtn {
  position: relative;
  flex: none;
  height: 100%;
  padding: 0 5px;
  border: none;
  background: none;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  white-space: nowrap;
  cursor: pointer;
  transition: color @transition-fast;

  &::after {
    content: '';
    position: absolute;
    left: 5px;
    right: 5px;
    bottom: 3px;
    height: 2px;
    border-radius: 1px;
    background-color: transparent;
    transition: background-color @transition-fast;
  }

  &:hover {
    color: var(--color-font);
  }
}
.jumpBtnActive {
  color: var(--color-font);

  &::after {
    background-color: var(--color-primary);
  }
}

.groupTab, .jumpBtn, .clearFilter {
  &:focus-visible {
    outline: 1px solid var(--color-primary);
    outline-offset: -2px;
    border-radius: @radius-control;
  }
}

.clearFilter {
  position: absolute;
  right: 2px;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: none;
  padding: 0;
  border-radius: @radius-control;
  background: transparent;
  color: var(--color-font-label);
  cursor: pointer;

  svg {
    width: 13px;
    height: 13px;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
  }

  &:hover, &:focus-visible {
    background-color: var(--color-hover);
    color: var(--color-font);
  }
}

.filter {
  position: relative;
  flex: none;
  align-self: center;
  width: clamp(8rem, 18vw, 15rem);
  margin-left: auto;

  input.hasText { padding-right: 28px; }

  /* base-input 自带内边距与背景，用元素选择器压过它自己的同名类 */
  input {
    box-sizing: border-box;
    width: 100%;
    min-height: 0;
    height: var(--set-control-h);
    padding: 0 10px 0 30px;
    border: 1px solid var(--color-line-strong);
    border-radius: @radius-control;
    background-color: transparent;
    color: var(--color-font);
    font-size: var(--den-fs-body);

    &::placeholder {
      color: var(--color-font-label);
    }
    &:hover,
    &:focus {
      background-color: transparent;
      border-color: var(--color-font-label);
    }
  }
}

.searchIcon {
  position: absolute;
  left: 9px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--color-font-label);
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}

.empty {
  margin: 0;
  padding: 28px 0;
  color: var(--color-font-label);
  font-size: var(--den-fs-body);
  text-align: center;
}

.body {
  flex: auto;
  min-height: 0;
  padding: 10px var(--set-page-pad) var(--set-page-pad);
  overflow-y: auto;
}

/* P24：卡片改多列瀑布。用多列而不是 grid 行式排布，是因为组内卡片高度差极大
   （密度卡 100、桌面歌词卡 1083），行式两列会在矮卡下面留出近千像素的洞。
   多列按列自上而下填，短卡贴着长卡走，总高直接砍半。
   注意：多列容器必须比滚动容器矮一层并且 height:auto，否则 Chrome 会拿滚动容器
   的高度当列高，把内容横向挤成一屏多列。 */
.grid {
  column-width: var(--set-card-min);
  column-gap: var(--set-card-gap);

  /* 音源与音效各自通栏；中间的播放与歌词仍按实际可用宽度排成一至两列。 */
  &[data-setting-group='play'] {
    column-count: 2;
    column-width: max(var(--set-card-min), 31.25rem);

    > .card:has(+ [data-setting='SettingAudio']:not([data-hidden])) {
      margin-bottom: 0;
    }

    > [data-setting='SettingSource'] { column-span: all; }

    > [data-setting='SettingAudio'] {
      column-span: all;
      margin-top: var(--set-card-gap);
    }

    /* 播放页按钮、下拉框和字号步进与当前密度档、缩放同步。 */
    .cardBody {
      [data-segmented],
      [data-lyric-size],
      button[aria-haspopup='listbox'],
      button[data-source-import-online],
      button[data-source-import-local],
      button[data-source-manage],
      button[data-source-action],
      button[data-win-audio-preset='flat'] {
        box-sizing: border-box;
        min-height: var(--set-control-h);
        border-radius: @radius-control;
      }

      [data-segmented] {
        height: auto;
        flex-wrap: wrap;
        vertical-align: middle;
      }

      [data-segment-option] {
        flex-grow: 1;
        height: auto;
        min-height: calc(var(--set-control-h) - 2px);
      }

      [data-lyric-size]:not([data-lyric-size='reset']) {
        width: var(--set-control-h);
      }

      [data-lyric-preview] {
        max-width: 48rem;
        height: clamp(8.25rem, 19cqi, 12rem);
      }

      // 保持长文案和帮助图标在同一个开关格内。
      :global(.gap-top) {
        display: flex;
        align-items: center;
        min-width: 0;
        min-height: var(--set-control-h);
      }

      :global(.help-icon) { flex: none; }

      button:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: -2px;
      }
    }
  }

  /* 只有一张普通卡命中时不能只占屏幕左侧；音效始终独占整行。 */
  &:not(:has(> .card:not([data-hidden], [data-setting='SettingSource'], [data-setting='SettingAudio']) ~ .card:not([data-hidden], [data-setting='SettingSource'], [data-setting='SettingAudio']))) {
    column-count: 1;
  }
}

.card {
  box-sizing: border-box;
  margin-bottom: var(--set-card-gap);
  /* 标准档 10/12/12；左右与底部多出的 2px 由同一个 token 派生，不再各写一份 */
  padding: var(--set-card-pad) calc(var(--set-card-pad) + 2px) calc(var(--set-card-pad) + 2px);
  border: 1px solid var(--color-line);
  border-radius: @radius-card;
  background-color: var(--color-canvas);
  /* 卡片被多列从中间切开比换个位置难看得多，宁可让列高不均 */
  break-inside: avoid;
  -webkit-column-break-inside: avoid;

  /* 筛选不中的卡片只是「不可见」，不删节点：删了要重建组件，卡里的本地状态会丢 */
  &[data-hidden] {
    display: none;
  }

  &:last-child {
    margin-bottom: 0;
  }
}

/* P32：卡头原来挂「01 / 02 / 03」的编号。编号在瀑布流里没有稳定含义 ——
   两列之后「03」可能在「02」上面（左列先填），它既不是顺序也不是层级的记号，
   只是给一排卡找节奏。这份节奏改由卡头下方的 1px 线 + 目录条承担，
   卡头只留卡名，和卡内 h3 字段名（label 色）靠字号与颜色分开。 */
.cardHead {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding-bottom: 7px;
  margin-bottom: calc(var(--set-card-gap) - 1px);
  border-bottom: 1px solid var(--color-line);
}
.cardTitle {
  margin: 0;
  font-size: var(--den-fs-head);
  line-height: 1.3;
  font-weight: 600;
  color: var(--color-font);
}

.cardBody {
  /* P24：两列字段的「锚」。字段名要不要挪到左列，取决于这张卡有多宽，
     不是窗口有多宽 —— 同一个窗口里瀑布流的列宽也会变。 */
  container-type: inline-size;
  font-size: var(--den-fs-body);

  :global {
    /* 项名已经在卡片头上，dt 只留 #id 锚点与语义 */
    dt {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    /* 每个 dd 是一「行字段」：hairline 分隔、上下 12px，字段名在左上的 h3 */
    dd {
      margin: 0;
      padding: var(--den-card-gap) 0;
      border-top: 1px solid var(--color-line);

      &:first-of-type {
        padding-top: 0;
        border-top: none;
      }
      &:last-child {
        padding-bottom: 0;
      }
    }

    h3 {
      margin: 0 0 8px;
      font-size: var(--den-fs-label);
      font-weight: 500;
      letter-spacing: .02em;
      color: var(--color-font-label);
    }

    /* P24：纯开关堆叠的 dd 折成多列。桌面歌词卡原来 15 个开关一路排到底，
       单独一张卡就 1083 高，比其余四张加起来还长。
       两种结构都要覆盖：多数卡片是 dd > .gap-top，SettingGeneral 中间多包了一层 div。 */
    dd:not(:has(h3)):has(> .gap-top),
    dd:not(:has(h3)):has(> div > .gap-top) > div {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
      gap: 4px var(--set-col-gap);
    }
    /* .gap-top 自带 10px 相邻外边距，进网格后与 gap 叠加会变成 14 */
    dd:not(:has(h3)) > .gap-top,
    dd:not(:has(h3)) > div > .gap-top {
      margin-top: 0;
    }
    /* 按钮行、说明段落跨满整行，别被塞进开关格里 */
    dd:not(:has(h3)) > .p,
    dd:not(:has(h3)) > div > .p {
      grid-column: 1 / -1;
    }

    /* P24：卡片够宽时，字段名挪到左列、控件并到右列。
       630 同样是倒推的：右列要能完整放下六段控件（450），
       减去标签列 160 与列距 14，卡片内宽至少 624，取 630 留一点余量。
       所以永远不会有「字段并排了但控件溢出」的组合。 */
    @container (min-width: 630px) {
      dd:has(> h3) {
        display: grid;
        grid-template-columns: var(--set-label-w) minmax(0, 1fr);
        column-gap: var(--set-col-gap);
        align-items: start;

        > h3 {
          grid-column: 1;
          grid-row: 1;
          margin: 0;
          line-height: 1.5;
          padding-top: max(0px, calc((var(--set-control-h) - 1.5em) / 2));
        }
        /* 一个 dd 里可能有多个控件块（快捷键的本地/全局两组），全部落右列自上而下 */
        > :not(h3) {
          grid-column: 2;
          min-width: 0;
        }
      }

      /* 卡宽够了，开关格也放宽到 300：828 窗口是 1 列、卡片 747，
         230 的格会切出 3 列，「关闭窗口时不退出软件将其最小化到系统托盘」
         这类长标签在 240 宽里换行，和邻列参差成一团 */
      dd:not(:has(h3)):has(> .gap-top),
      dd:not(:has(h3)):has(> div > .gap-top) > div {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
      }
    }

    .p {
      padding: 3px 0;
      line-height: 1.4;

      .btn + .btn {
        margin-left: 10px;
      }
    }

    .help-btn {
      padding: 0;
      margin: 0 .4em;
      border: none;
      background: none;
      color: var(--color-button-font);
      cursor: pointer;
      transition: opacity .2s ease;

      &:hover {
        opacity: .7;
      }
    }
    .help-icon {
      margin: 0 .4em;
    }
  }
}


/* On a narrow settings panel, keep all group tabs reachable without squeezing the search field. */
@container settings-page (max-width: 38rem) {
  .head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto auto;
    height: auto;
    gap: 0 10px;
    padding-top: 6px;
  }
  .filter { grid-column: 2; grid-row: 1; width: min(100%, 18rem); }
  .groups { grid-column: 1 / -1; grid-row: 2; margin: 2px 0 0; min-height: max(32px, var(--set-control-h)); }
  .groupTab { height: auto; padding-inline: 7px; }
}

.filter input[type='search'] {
  appearance: none;
  background: var(--color-raised);
  border-radius: calc(@radius-control + 3px);
  &::-webkit-search-cancel-button { display: none; }
  &:focus { background: var(--color-canvas); outline: 2px solid var(--color-primary); outline-offset: -2px; }
}
.cardBody {
  /* A command has a filled face; a choice keeps a split trailing chevron; text remains an inset field. */
  button[data-sonar-action] {
    min-height: var(--set-control-h);
    box-sizing: border-box;
    border: 1px solid var(--color-line-strong);
    border-radius: @radius-control;
    color: var(--color-button-font);
    background: var(--color-button-background);
    &:not(:disabled):hover { background: var(--color-button-background-hover); }
    &:not(:disabled):active { background: var(--color-button-background-active); }
    &:disabled { color: var(--color-button-font-disabled); background: var(--color-button-background-disabled); }
  }
  button[aria-haspopup='listbox'] {
    min-height: var(--set-control-h);
    border-color: var(--color-line-strong);
    background: var(--color-canvas);
    :global(.icon) { border-inline-start: 1px solid var(--color-line); padding-inline-start: 7px; }
    &[aria-expanded='true'] { border-color: var(--color-primary); }
  }
  :is(button, input, [tabindex]):focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }
  :is(input, button):disabled { cursor: default; }
  [aria-invalid='true'] { border-style: dashed; border-width: 2px; }
}
</style>
