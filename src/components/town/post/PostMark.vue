<script setup lang="ts">
withDefaults(defineProps<{ name?: 'mail' | 'bridge' | 'car' }>(), { name: 'mail' })
</script>

<template>
  <svg class="post-mark" viewBox="0 0 48 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"
    stroke-linejoin="round" stroke-linecap="round">
    <g v-if="name === 'mail'" transform="rotate(-8 24 20)">
      <rect x="4" y="6" width="40" height="28" rx="4" fill="#ffeec5" stroke="#885725" />
      <path d="m6 32 13-13m23 13L29 19" stroke="#ce964b" />
      <path d="m5 9 19 14L43 9" stroke="#995619" fill="#fff8e3" />
      <circle cx="24" cy="22" r="6" fill="#d15435" stroke="#9e3420" stroke-width="1.5"/>
      <path d="M22 22h4" stroke="#ffdc88" />
    </g>
    <g v-else-if="name === 'bridge'">
      <path d="M3 26H12A12 12 0 0 1 36 26H45M4 18Q24 -3 44 18M8 23V12M17 14V6M31 14V6M40 23V12" />
      <path d="M5 32q4-4 9 0t10 0t10 0t9 0"/>
    </g>
    <g v-else>
      <path d="M9 30H4V20Q4 16 10 16L15 8Q16 6 20 6H30Q33 6 35 10L38 16Q44 17 44 21V30H39M19 30H29M10 16H38M24 7V16M4 22H9M39 22H44" />
      <circle cx="14" cy="30" r="5" /><circle cx="34" cy="30" r="5" />
    </g>
  </svg>
</template>

<style scoped>
.post-mark { display: inline-block; width: 1.6em; height: auto; flex: none; }
</style>
