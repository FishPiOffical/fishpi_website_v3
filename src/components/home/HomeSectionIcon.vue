<script setup lang="ts">
defineProps<{ name: 'latest' | 'more' | 'checkin' | 'online' | 'chat' | 'hot' | 'books' | 'tags' }>()
</script>

<template>
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" :class="name">
    <g v-if="name === 'latest'">
      <path d="M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v13l-3-2-3 2-3-2-3 2-3-2-3 2Z" fill="currentColor" fill-opacity=".12" />
      <path d="M7 9h10M7 13h6" />
    </g>
    <g v-else-if="name === 'more'"><path d="M4 7h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8Z" fill="currentColor" fill-opacity=".12"/><path d="M7 3h10a4 4 0 0 1 4 4v9M7 12h7M7 16h4"/></g>
    <g v-else-if="name === 'checkin'">
      <path d="M6 4h12v5c0 9-12 9-12 0Z" fill="currentColor" fill-opacity=".16" /><path d="M6 6H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v4m-4 0h8"/>
    </g>
    <g v-else-if="name === 'online'"><circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".12"/><path d="M12 7v5l3.5 2.5"/></g>
    <g v-else-if="name === 'chat'"><path d="M7 4h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-6l-5 3v-3a4 4 0 0 1-3-4V8a4 4 0 0 1 4-4Z" fill="currentColor" fill-opacity=".12"/><path d="M8 11h.1m3.9 0h.1m3.9 0h.1" stroke-width="2.6"/></g>
    <path v-else-if="name === 'hot'" d="M12 22a8 8 0 0 1-6-13c0 3 1 4 2 4 0-5 5-6 4-11 5 3 8 8 8 12a8 8 0 0 1-8 8Z" fill="currentColor" fill-opacity=".18" />
    <path v-else-if="name === 'books'" d="M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" fill="currentColor" fill-opacity=".12" />
    <path v-else d="M10 3 6 21M18 3l-4 18M4 9h17M3 15h17"/>
  </svg>
</template>

<style scoped>
svg { flex: none; color: var(--home-ink); }
.checkin, .hot { color: var(--fp-accent); }
.online, .books { color: var(--fp-link); }
</style>
