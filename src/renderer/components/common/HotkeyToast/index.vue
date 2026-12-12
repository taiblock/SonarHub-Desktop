<!-- Modified by lx-optimize on 2026-12-03 -->
<template>
  <teleport to="body">
    <transition name="hotkey-toast">
      <div
        v-if="state.visible"
        :class="$style.toast"
        role="status"
        aria-live="polite"
        data-hotkey-toast
        :data-hotkey-toast-key="state.key"
      >
        <span :class="$style.icon">
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <template v-if="state.icon === 'play'">
              <path d="M9.2 6.4 18.6 12 9.2 17.6Z" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="state.icon === 'pause'">
              <path d="M8.9 5.8h2.4v12.4H8.9zM12.7 5.8h2.4v12.4h-2.4z" fill="currentColor" stroke="none" />
            </template>
            <template v-else-if="state.icon === 'prev'">
              <path d="M17.8 6.6 10.4 12l7.4 5.4Z" fill="currentColor" stroke="none" />
              <path d="M7 6v12" stroke-width="2" />
            </template>
            <template v-else-if="state.icon === 'next'">
              <path d="M6.2 6.6 13.6 12l-7.4 5.4Z" fill="currentColor" stroke="none" />
              <path d="M17 6v12" stroke-width="2" />
            </template>
            <template v-else-if="state.icon === 'volume' || state.icon === 'volume-low'">
              <path d="M4.6 9.4h3.1L11.9 6v12L7.7 14.6H4.6z" fill="currentColor" stroke="none" />
              <path d="M14.9 9.3a4 4 0 0 1 0 5.4" />
              <path v-if="state.icon === 'volume'" d="M17.5 7a7.4 7.4 0 0 1 0 10" />
            </template>
            <template v-else-if="state.icon === 'mute'">
              <path d="M4.6 9.4h3.1L11.9 6v12L7.7 14.6H4.6z" fill="currentColor" stroke="none" />
              <path d="m15.2 9.7 4.2 4.6M19.4 9.7l-4.2 4.6" />
            </template>
            <template v-else-if="state.icon === 'heart'">
              <path
                d="M12 19.7c-.3 0-.5-.1-.7-.3C7.3 16.5 4.4 14 4.4 10.7 4.4 8.3 6.3 6.4 8.7 6.4c1.3 0 2.5.6 3.3 1.7.8-1.1 2-1.7 3.3-1.7 2.4 0 4.3 1.9 4.3 4.3 0 3.3-2.9 5.8-6.9 8.7-.2.2-.4.3-.7.3Z"
                fill="currentColor"
              />
            </template>
            <template v-else-if="state.icon === 'heart-outline'">
              <path
                d="M12 19.7c-.3 0-.5-.1-.7-.3C7.3 16.5 4.4 14 4.4 10.7 4.4 8.3 6.3 6.4 8.7 6.4c1.3 0 2.5.6 3.3 1.7.8-1.1 2-1.7 3.3-1.7 2.4 0 4.3 1.9 4.3 4.3 0 3.3-2.9 5.8-6.9 8.7-.2.2-.4.3-.7.3Z"
              />
            </template>
            <template v-else-if="state.icon === 'dislike'">
              <path d="M10.2 14.2h6.3a1.7 1.7 0 0 0 1.7-2l-.8-4.1a2.2 2.2 0 0 0-2.2-1.8h-5v7.9Z" />
              <path d="M10.2 6.3H7a1.4 1.4 0 0 0-1.4 1.4v5a1.4 1.4 0 0 0 1.4 1.5h3.2" />
              <path d="M10.2 14.2v3.3a1.9 1.9 0 0 0 3.6.8l1.1-2.4" />
            </template>
            <template v-else-if="state.icon === 'seek-forward'">
              <!-- 顺时针圆箭头：从右侧 (19.5,12) 走 300° 到 (15.75,5.5)，
                   箭头两条短线落在该点的顺时针切向上（朝左上），20px 下才看得出方向 -->
              <path d="M19.5 12a7.5 7.5 0 1 1-3.75-6.5" />
              <path d="M15.75 5.5 18 6.8M15.75 5.5l.9-2.4" />
            </template>
            <template v-else-if="state.icon === 'seek-backward'">
              <path d="M4.5 12a7.5 7.5 0 1 0 3.75-6.5" />
              <path d="M8.25 5.5 6 6.8M8.25 5.5l-.9-2.4" />
            </template>
          </svg>
        </span>
        <span :class="$style.text">
          <span :class="$style.title" data-hotkey-toast-title>{{ state.title }}</span>
          <span v-if="state.subtitle" :class="$style.subtitle" data-hotkey-toast-subtitle>{{ state.subtitle }}</span>
        </span>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { hotkeyToastState as state } from '@renderer/store/hotkeyToast'
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

// 底部居中、播放条上方。
// 用 teleport 到 body 而不是挂在 App 的容器里 —— #container 和 #player 上有
// contain / overflow 约束，子元素超出边界会被裁掉（M1 的睡眠面板就是这么只露一条边）。
.toast {
  position: fixed;
  left: 50%;
  bottom: 104px;
  z-index: 9999;
  transform: translateX(-50%);
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  gap: @space-25;
  max-width: 420px;
  padding: 9px 16px;
  border-radius: 10px;
  color: var(--color-font);
  background: var(--color-raised);
  box-shadow: @elevation-3;
  // 浮层要跟主题走，但不该是「卡片」——加一圈描边让它从任何背景上都浮出来
  border: 1px solid var(--color-line);
  pointer-events: none;
  user-select: none;
}

.icon {
  display: flex;
  flex: none;
  align-items: center;
  color: var(--color-primary);
}

.text {
  display: flex;
  flex-flow: column nowrap;
  min-width: 0;
  line-height: 1.3;
}

.title {
  font-size: var(--den-fs-title);
  font-weight: 600;
  white-space: nowrap;
}

.subtitle {
  margin-top: @space-05;
  color: var(--color-font-label);
  font-size: var(--den-fs-label);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

// 入场：轻微上移 + 淡入。不做缩放 —— 底部浮层缩放会像「从地里长出来」
.hotkey-toast-enter-active {
  transition: opacity .16s ease-out, transform .16s ease-out;
}
.hotkey-toast-leave-active {
  transition: opacity .18s ease-in, transform .18s ease-in;
}
.hotkey-toast-enter-from,
.hotkey-toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(6px);
}
</style>
