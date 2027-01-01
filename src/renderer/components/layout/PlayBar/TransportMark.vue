<!-- Sonar Hub: equivalent transport symbols on a common 24-unit grid. -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path v-if="kind === 'play'" d="M8 5.7a.9.9 0 0 1 1.37-.76l10.12 6.27a.92.92 0 0 1 0 1.57L9.37 19.05A.9.9 0 0 1 8 18.3z" />
    <path v-else-if="kind === 'pause'" d="M7.8 5.7h2.55a.85.85 0 0 1 .85.85v10.9a.85.85 0 0 1-.85.85H7.8a.85.85 0 0 1-.85-.85V6.55a.85.85 0 0 1 .85-.85Zm5.85 0h2.55a.85.85 0 0 1 .85.85v10.9a.85.85 0 0 1-.85.85h-2.55a.85.85 0 0 1-.85-.85V6.55a.85.85 0 0 1 .85-.85Z" />
    <g v-else :transform="kind === 'previous' ? 'translate(24 0) scale(-1 1)' : undefined">
      <path d="M5 6.3a.85.85 0 0 1 1.31-.7l8.25 5.69a.85.85 0 0 1 0 1.4L6.3 18.4A.85.85 0 0 1 5 17.7z" />
      <rect x="15.9" y="5.6" width="2.3" height="12.8" rx=".86" />
    </g>
  </svg>
</template>
<script setup>
defineProps({ kind: { type: String, required: true }, size: { type: Number, default: 20 } })
</script>
