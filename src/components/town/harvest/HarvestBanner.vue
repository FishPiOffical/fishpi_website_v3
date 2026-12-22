<script setup lang="ts">
import type { Banner } from '@/api/v3-town-harvest'

defineProps<{ name: Banner }>()
</script>

<template>
  <span class="harvest-banner" :class="name" aria-hidden="true"></span>
</template>

<style scoped>
.harvest-banner {
  display: block; width: 100%; aspect-ratio: 8/15;
  background: url('/images/town/harvest/banners.webp') 20% 0 / 375% 200% no-repeat;
}
.post { background-position-x: 80%; }
.herb { background-position-y: 100%; }
.koi { background-position: 80% 100%; }
</style>
