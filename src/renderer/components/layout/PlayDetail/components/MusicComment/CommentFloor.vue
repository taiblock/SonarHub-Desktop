<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template lang="pug">
div(:class="$style.container")
  ul
    li(v-for="item in comments" :key="item.id" :class="$style.listItem")
      div(:class="$style.content")
        div(:class="$style.left")
          span(:class="$style.initial" aria-hidden="true") {{ Array.from(item.userName || '♪')[0] }}
          img(v-if="item.avatar" :key="item.avatar" :class="$style.avatar" :src="item.avatar" loading="lazy" decoding="async" alt="" @error="$event.target.hidden = true")
        div(:class="$style.right")
          div(:class="$style.info")
            div(:class="$style.baseInfo")
              div.select(:class="$style.name") {{ item.userName }}
              div(:class="$style.metaInfo")
                time(v-if="item.timeStr" :class="$style.label") {{ item.timeStr }}
                div(v-if="item.location" :class="$style.label") {{ $t('comment__location', { location: item.location }) }}
            div(v-if="item.likedCount != null" :class="$style.likes")
              svg(:class="$style.likesIcon" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" space="preserve")
                use(xlink:href="#icon-thumbs-up")
              | {{ item.likedCount }}
          p.select(:class="$style.comment_text") {{ item.text }}
          div(v-if="item.images?.length" :class="$style.comment_images")
            img(v-for="(url, index) in item.images" :key="index" :src="url" loading="lazy" decoding="async" alt="")
      comment-floor(v-if="item.reply && item.reply.length" :class="$style.reply_floor" :comments="item.reply")
</template>

<script>
export default {
  name: 'CommentFloor',
  props: {
    comments: {
      type: Array,
      default() {
        return []
      },
    },
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.listItem {
  border-bottom: 1px solid var(--color-line);

  &:last-child {
    border-bottom: none;
  }
}

.content {
  display: flex;
  gap: 10px;
  padding: 18px 0;
  font-size: 14px;
  color: var(--color-font);
}
.left {
  flex: none;
  position: relative;
  width: 34px;
  height: 34px;
}
.initial {
  display: grid;
  place-items: center;
  color: var(--dt-accent);
  font-weight: 600;
  background-color: var(--dt-subtle);
  width: 100%;
  height: 100%;
  border-radius: 50%;
}
.avatar {
  position: absolute;
  inset: 0;
  width: 34px;
  height: 34px;
  object-fit: cover;
  border-radius: 50%;
  background-color: var(--color-selected);
}
.right {
  flex: 1 1 auto;
  min-width: 0;
}

.info {
  display: flex;
  flex-flow: row nowrap;
  align-items: flex-start;
  gap: 8px;
  color: var(--dt-muted);
}
.baseInfo {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-flow: column nowrap;
  gap: 2px;
}
.metaInfo {
  display: flex;
  flex-flow: row nowrap;
  min-width: 0;
  gap: 8px;
  overflow: hidden;
}
.name {
  flex: 0 1 auto;
  min-width: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-font);
  .mixin-ellipsis-1();
}
.label {
  flex: none;
  font-size: 12px;
  color: var(--dt-muted);
}
.likes {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding-top: 1px;
  font-size: 12px;
  color: var(--dt-muted);
}
.likesIcon {
  width: 12px;
  height: 12px;
  color: var(--dt-muted);
}
.comment_text {
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--color-font);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}
.comment_images {
  display: flex;
  flex-flow: row wrap;
  gap: 6px;
  margin-top: 6px;

  img {
    max-width: min(180px, 100%);
    max-height: 230px;
    object-fit: contain;
    border-radius: @radius-rect;
  }
}

.reply_floor {
  margin: 0 0 16px 44px;
  .content { padding: 8px 0; }
  .left { display: none; }
  .reply_floor { margin-left: 0; }
  padding: 8px 10px;
  border-radius: @radius-rect;
  background-color: var(--color-hover);
  &:last-child {
    margin-bottom: 8px;
  }
  .listItem:last-child {
    border-bottom: none;
  }
  .right {
    margin-right: 0;
  }
}


:global([data-player-layout='vinyl']) .container {
  .baseInfo { flex-direction: row; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
  .name { font-size: 13px; }
  .metaInfo { flex-shrink: 1; }
  .comment_text { font-size: 15px; line-height: 1.75; margin-top: 6px; }
  .reply_floor {
    margin-top: -4px;
    padding: 0 0 0 14px;
    border-left: 2px solid var(--dt-subtle);
    border-radius: 0;
    background: transparent;
    .content { padding: 4px 0; }
    .comment_text { font-size: 14px; color: var(--dt-muted); }
  }
}
</style>
