<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize on 2026-11-21 -->
<template>
  <nav :class="$style.menu" aria-label="Sonar Hub">
    <ul :class="$style.list">
      <li v-for="item in menus" :key="item.to" :class="[$style.navItem, { [$style.footerItem]: item.footer }]">
        <router-link v-slot="{ href, navigate }" :to="item.to" custom>
          <a
            :href="href" :class="[$style.link, { [$style.active]: $route.meta.name == item.name }]"
            :aria-current="$route.meta.name == item.name ? 'page' : undefined"
            :aria-label="item.tips" :title="item.tips" @click="navigate"
          >
            <span :class="$style.iconBox" aria-hidden="true">
              <nav-icon :name="item.icon" />
            </span>
          </a>
        </router-link>
      </li>
    </ul>
  </nav>
</template>

<script lang="ts">
import { appSetting } from '@renderer/store/setting'
import { useI18n } from '@root/lang'
import { computed } from '@common/utils/vueTools'
import NavIcon from './NavIcon.vue'

export default {
  name: 'NavBar',
  components: { NavIcon },
  setup() {
    const t = useI18n()

    const menus = computed(() => {
      return [
        // P13：「发现」整页去掉 —— 它的搜索能力已经变成顶栏唤起的内容区浮层，
        // 每一页都能用；留着这一页只剩一个「点进去再搜」的多余入口
        {
          to: '/songList/list',
          tips: t('song_list'),
          icon: 'album',
          name: 'SongList',
          enable: true,
        },
        {
          to: '/leaderboard',
          tips: t('leaderboard'),
          icon: 'rank',
          name: 'Leaderboard',
          enable: true,
        },
        {
          to: '/list',
          tips: t('my_list'),
          icon: 'heart',
          name: 'List',
          enable: true,
        },
        {
          // M1：收听历史。位置在「我的列表」之后 —— 两者都是「我自己的东西」，
          // 列表是主动整理的，历史是自动攒下的，顺序上先主动后自动
          to: '/history',
          tips: t('history'),
          icon: 'history',
          name: 'History',
          enable: true,
        },
        {
          to: '/localMusic',
          tips: t('local_music'),
          icon: 'folder',
          name: 'LocalMusic',
          enable: true,
        },
        {
          to: '/download',
          tips: t('download'),
          icon: 'download',
          enable: appSetting['download.enable'],
          name: 'Download',
        },
        // 设置不属于「日常切换的五个去处」，沉到栏底并用一条 hairline 隔开（Veriscan 底部齿轮）
        {
          to: '/setting',
          tips: t('setting'),
          icon: 'setting',
          enable: true,
          name: 'Setting',
          footer: true,
        },
      ].filter(m => m.enable)
    })
    return {
      appSetting,
      menus,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.menu {
  flex: auto;
  min-height: 0;
}
.list {
  -webkit-app-region: no-drag;
  /* 竖排满高：最后一项才能靠 margin-top:auto 沉底（设置） */
  display: flex;
  flex-flow: column nowrap;
  height: 100%;
  box-sizing: border-box;
  padding: @space-15 0;
}
.navItem {
  position: relative;
}
/* 设置沉底：上方自动吃掉剩余空间，hairline 贴在自己头顶 */
.footerItem {
  margin-top: auto;

  &:before {
    content: '';
    display: block;
    height: 1px;
    margin: @space-15 @space-2;
    background-color: var(--color-line);
  }
}
.link {
  position: relative;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  /* 内边距从栏宽与图标块派生：标准档 36-26=10 → 左右各 5，三档自动 5/5/6 */
  height: var(--den-nav-row);
  margin: 1px 0;
  padding: 0 calc((var(--den-sidebar-w) - var(--den-nav-box)) / 2);
  /* P10：未选中的图标退到次要文字色（原来直接吃主色，六个图标全在喊），
     选中才升到主色 —— Veriscan 的侧栏就是这个口径 */
  color: var(--color-nav-font);
  cursor: pointer;
  text-decoration: none;
  outline: none;
  transition: color @transition-fast;

  &.active {
    color: var(--color-primary-dark-100);

    .iconBox {
      background-color: var(--color-selected);
    }
  }

  &:hover:not(.active) {
    color: var(--color-font);
    .iconBox {
      background-color: var(--color-hover);
    }
  }
  &:active:not(.active) {
    .iconBox {
      background-color: var(--color-hover);
    }
  }
  // 键盘聚焦要有可见反馈（原来 outline: none 之后就什么都没有）
  &:focus-visible {
    .iconBox {
      box-shadow: var(--color-focus-ring);
    }
  }
}

// 图标块三档 22/26/32；图标本身 15px / stroke 1.6 恒定，不随档位变
.iconBox {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--den-nav-box);
  height: var(--den-nav-box);
  border-radius: @radius-control;
  transition: background-color @transition-fast, box-shadow @transition-fast;
}

</style>
