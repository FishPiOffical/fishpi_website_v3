<script setup lang="ts">
import type { SupperRoute } from '@/api/v3-farm-mix'

defineProps<{ route: SupperRoute }>()
</script>

<template>
  <span class="supper-art" :class="route" aria-hidden="true" />
</template>

<style scoped>
.supper-art {
  display: inline-block; flex: none; width: 72px; aspect-ratio: 1;
  background: url(/images/town/supper.webp) no-repeat 0 0 / 200% 100%;
}
.supper-art.table { background-position: 100% 0; }
</style>
