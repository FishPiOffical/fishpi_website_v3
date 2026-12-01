<script setup lang="ts">
export type CultivationIconKind =
  | 'shop'
  | 'artifact'
  | 'trial'
  | 'affairs'
  | 'journal'
  | 'ranking'
  | 'refresh'
  | 'gear'
  | 'sword'
  | 'shield'
  | 'pet'
  | 'buff-spirit'
  | 'buff-treasure'
  | 'buff-ward'
  | 'buff-forage'

defineProps<{ kind: CultivationIconKind }>()
</script>

<template>
  <svg class="cult-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <template v-if="kind === 'shop'">
      <path d="M5 10h14l-1.2 9a2 2 0 0 1-2 1.7H8.2a2 2 0 0 1-2-1.7L5 10Z" />
      <path d="M8.5 10a3.5 3.5 0 0 1 7 0" />
      <circle cx="12" cy="15" r="2.2" />
    </template>
    <template v-else-if="kind === 'artifact'">
      <path d="M10 3.5h4l-.8 2.5a4.8 4.8 0 0 1 2.8 4.4A4 4 0 0 1 13.8 14a5.4 5.4 0 0 1-3.6 0A4 4 0 0 1 8 10.4 4.8 4.8 0 0 1 10.8 6L10 3.5Z" />
      <path d="M8.2 14.2a4.6 4.6 0 1 0 7.6 0" />
      <path d="M12 10.2v1.6" />
    </template>
    <template v-else-if="kind === 'trial'">
      <path d="M6.5 14.5a4 4 0 0 1-.4-7.9A5.5 5.5 0 0 1 16.8 6a3.8 3.8 0 0 1 .9 7.5" />
      <path d="M13 10.5 9.8 15h3.4L11 20.5" />
    </template>
    <template v-else-if="kind === 'affairs'">
      <path d="M6 4.5h12v15H6z" />
      <path d="M4.5 4.5h15M4.5 19.5h15" />
      <path d="M8.5 14.5 11.2 11l2.2 2.4 2.1-3 1.8 4.1" />
    </template>
    <template v-else-if="kind === 'journal'">
      <path d="M5.5 5.5A2.5 2.5 0 0 1 8 3h10.5v16.5H8a2.5 2.5 0 0 0-2.5 2.5V5.5Z" />
      <path d="M5.5 19.5A2.5 2.5 0 0 1 8 17h10.5" />
      <path d="M9.5 7.5h5M9.5 11h4" />
    </template>
    <template v-else-if="kind === 'ranking'">
      <path d="M4 20h16M5 19v-7h4v7m1.5 0V7h4v12m1.5 0v-9h3v9" />
      <path d="M11 4.5h3" />
    </template>
    <template v-else-if="kind === 'refresh'">
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4.5v4h-4" />
    </template>
    <template v-else-if="kind === 'gear'">
      <path d="M12 3.5 18.5 6v5.2c0 4.4-2.8 7.8-6.5 9.3-3.7-1.5-6.5-4.9-6.5-9.3V6L12 3.5Z" />
      <path d="M12 8.2v6.6M9.2 11.2h5.6" />
    </template>
    <template v-else-if="kind === 'sword'">
      <path d="M18.5 4.5 14 5.5 6.5 13l4.5 4.5 7.5-7.5 1-5.5Z" />
      <path d="m5 15 4 4M4 20l2.2-2.2" />
    </template>
    <template v-else-if="kind === 'shield'">
      <path d="M12 3.8 18.5 6.5v5.1c0 4.1-2.7 7.3-6.5 8.7-3.8-1.4-6.5-4.6-6.5-8.7V6.5L12 3.8Z" />
    </template>
    <template v-else-if="kind === 'pet'">
      <circle cx="8" cy="9" r="1.6" />
      <circle cx="16" cy="9" r="1.6" />
      <circle cx="12" cy="6.8" r="1.5" />
      <path d="M7.5 16.5c0-2.4 2-4.2 4.5-4.2s4.5 1.8 4.5 4.2a2.5 2.5 0 0 1-2.5 2.5h-4a2.5 2.5 0 0 1-2.5-2.5Z" />
    </template>
    <template v-else-if="kind === 'buff-spirit'">
      <path d="M12 3.5c2.2 3.2 4.5 5.4 4.5 8.5a4.5 4.5 0 1 1-9 0c0-3.1 2.3-5.3 4.5-8.5Z" />
      <path d="M12 11v4" />
    </template>
    <template v-else-if="kind === 'buff-treasure'">
      <path d="m12 3.8 6 4.7-6 11.7-6-11.7 6-4.7Z" />
      <path d="M6 8.5h12" />
    </template>
    <template v-else-if="kind === 'buff-ward'">
      <path d="M12 3.8 18.5 6.5v5.1c0 4.1-2.7 7.3-6.5 8.7-3.8-1.4-6.5-4.6-6.5-8.7V6.5L12 3.8Z" />
      <path d="M9.5 11.8 11.3 13.6 14.8 10" />
    </template>
    <template v-else-if="kind === 'buff-forage'">
      <path d="M6.5 17.5C6.5 11 11 6.5 18 6c-.5 7-5 11.5-11.5 11.5Z" />
      <path d="M6.5 17.5 13 11" />
    </template>
  </svg>
</template>

<style scoped>
.cult-nav-icon {
  flex: none;
  inline-size: 1.05em;
  block-size: 1.05em;
  vertical-align: -0.15em;
}
</style>
