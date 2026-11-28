<script setup lang="ts">
defineProps<{ route: string }>()
</script>

<template>
  <svg v-if="route === 'foot' || route === 'pet' || route === 'cart'" viewBox="0 0 32 32" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g v-if="route === 'foot'">
      <path d="M7 20c-1-2-2-5-1-8 1-2 3-3 5-2 3 1 3 6 2 9l-6 1Zm1 3 5-1 1 3c0 3-4 4-5 1l-1-3Z"/>
      <path d="M20 13c0-3 0-7 3-9 2-1 4 0 4 3 1 3-1 6-3 8l-4-2Zm-1 3 5 2-1 3c-1 2-5 1-5-2l1-3Z"/>
    </g>
    <g v-else-if="route === 'pet'">
      <path d="M8 23c1-3 3-4 5-7 2-3 5-3 7 0 1 3 4 4 5 7 1 3-2 5-5 4l-4-1-4 1c-3 1-6-1-4-4Z"/>
      <ellipse cx="6" cy="14" rx="2.5" ry="3.6" transform="rotate(-24 6 14)"/>
      <ellipse cx="12" cy="8.5" rx="2.5" ry="4"/><ellipse cx="20" cy="8.5" rx="2.5" ry="4"/>
      <ellipse cx="26" cy="14" rx="2.5" ry="3.6" transform="rotate(24 26 14)"/>
    </g>
    <g v-else>
      <path d="M3 12c2-5 6-6 11-6s8 1 10 6H3Zm3 0v9h15v-9m-8 0v8m8 0h5l3-5"/>
      <circle cx="8" cy="24" r="3"/><circle cx="21" cy="24" r="3"/>
    </g>
  </svg>
</template>

<style scoped>
svg { width: 1.8rem; height: 1.8rem; }
</style>
