<template lang="pug">
div(
  :class="[$style.sleeve, { [$style.vinyl]: enabled, [$style.playing]: enabled && isPlay }]"
  :data-vinyl="enabled ? 'turntable' : null"
)
  div(:class="$style.record")
    div(:class="[$style.label, { [$style.rotate]: rotating, [$style.stopped]: !running }]" :data-vinyl="enabled ? 'label' : null")
      slot
  svg(v-if="enabled" :class="$style.arm" viewBox="0 0 200 240" fill="none" aria-hidden="true")
    circle(cx="140" cy="34" r="31" fill="#101119" stroke="#959194" stroke-width="2")
    circle(cx="140" cy="34" r="25" fill="#444650" stroke="#878b8f")
    g(:class="$style.wand" stroke-linecap="round" stroke-linejoin="round")
      path(d="m144 17-6 60a42 42 0 0 1-17 30l-62 43" stroke="#16171e" stroke-width="14")
      path(d="m144 17-6 60a42 42 0 0 1-17 30l-62 43" stroke="#8a8c97" stroke-width="11")
      path(d="m141 17-6 60a42 42 0 0 1-17 28l-62 43" stroke="#e6e6e8" stroke-width="4")
      path(d="m139 17-6 60a42 42 0 0 1-17 27l-62 43" stroke="#fff" stroke-width="1")
      path(d="m67 141-26 18" stroke="#20222b" stroke-width="17")
      path(d="m68 139-26 18" stroke="#747681" stroke-width="7")
      path(d="m58 137 15 22-33 22-15-22Z" fill="#262731" stroke="#0f1119" stroke-width="2")
      path(d="m58 141 5 7-27 18-5-7Z" fill="#4c4f59")
      path(d="m41 168 21-14" stroke="#f0a878" stroke-width="4")
    circle(cx="140" cy="34" r="16" fill="#c3c5ca" stroke="#1f1f25" stroke-width="3")
    circle(cx="140" cy="34" r="12" fill="#777b85" stroke="#f4f5f7")
    path(d="m135 38 10-8" stroke="#292c35" stroke-width="3" stroke-linecap="round")
</template>

<script setup>
import { computed, ref, watch } from '@common/utils/vueTools'
import { isPlay } from '@renderer/store/player/state'
import { appSetting } from '@renderer/store/setting'

const props = defineProps({ enabled: Boolean, reading: Boolean })
const rotating = computed(() => props.enabled && appSetting['playDetail.vinyl.spin'] && appSetting['common.isShowAnimation'])
const visible = ref(!document.hidden)
const running = computed(() => rotating.value && isPlay.value && visible.value && !props.reading)

watch(rotating, (on, _, clean) => {
  if (!on) return
  const update = () => { visible.value = !document.hidden }
  update()
  document.addEventListener('visibilitychange', update)
  clean(() => { document.removeEventListener('visibilitychange', update) })
}, { immediate: true })
</script>

<style lang="less" module>
// Preserve the artwork node across switches. In classic and immersive these
// are transparent wrappers, not additional flex items or duplicated image loads.
.sleeve, .record, .label { display: contents; }
.vinyl {
  grid-column: 1;
  grid-row: 1 / -1;
  place-self: center;
  position: relative;
  display: block;
  width: min(100%, var(--vinyl-size));
  aspect-ratio: 1;
  flex: none;

  .record {
    position: absolute;
    display: grid;
    place-items: center;
    inset: 8% 6% 0 2%;
    border-radius: 50%;
    background:
      repeating-radial-gradient(circle, transparent 0 1.1px, #fff1 1.2px, #0006 1.8px, transparent 2.4px),
      conic-gradient(from -50deg, #24252b, #101015 25deg, #26262a 64deg, #4f4f53 90deg, #18181c 117deg, #0d0d10 152deg, #292930 181deg, #0f0f13 209deg, #39393f 265deg, #15151b 293deg, #131416 325deg, #24252b);
    box-shadow: inset 0 0 0 3px #141416, inset 0 0 0 4px #55565f, inset 0 0 0 7px #151518,
      0 0 0 1px #0009, 0 0 0 8px var(--dt-subtle), 0 24px 40px -14px #0c11194d, 0 4px 9px #0c111928;

    &::before, &::after {
      content: '';
      position: absolute;
      inset: 6.6%;
      pointer-events: none;
      border-radius: 50%;
      box-shadow: 0 0 0 1px #0005, inset 0 0 0 1px #fff2;
    }
    &::after { inset: 12.7%; }
  }
  .label {
    display: grid;
    position: relative;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    width: 64%;
    aspect-ratio: 1;
    border-radius: 50%;
    overflow: hidden;
    box-shadow: 0 0 0 2px #141419, 0 0 0 3px #49494e, 0 0 0 6px #171820;
    > * {
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      box-shadow: none;
      border-radius: 50%;
    }
    &::after {
      content: '';
      position: absolute;
      place-self: center;
      width: 3.5%;
      aspect-ratio: 1;
      border: 1px solid #272930;
      border-radius: 50%;
      background: radial-gradient(circle at 28% 23%, #fff, #b5b6bc 34%, #42444c 74%);
      box-shadow: 0 1px 3px #0204077a, 0 0 0 3px #fff4;
    }
  }
}
.arm {
  pointer-events: none;
  position: absolute;
  right: 2%;
  top: 0;
  width: 36%;
  filter: drop-shadow(1px 3px 2px #0a0c1350);
}
.wand { transform-origin: 140px 34px; transform: rotate(-45deg); }
.playing .wand { transform: none; }

@media (prefers-reduced-motion: no-preference) {
  .wand { transition: transform .46s cubic-bezier(.2,.8,.28,1); }
  .rotate {
    animation: turn 32s linear infinite;
    &.stopped { animation-play-state: paused; }
  }
}
@keyframes turn {
  to { transform: rotate(1turn); }
}
</style>
