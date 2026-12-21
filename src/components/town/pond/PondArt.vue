<script setup lang="ts">
import type { LampColor } from '@/api/v3-town-pond'
defineProps<{ name: 'letter' | 'reeds' | LampColor }>()
</script>

<template>
  <span class="pond-art" :class="'pond-' + name" aria-hidden="true" />
</template>

<style scoped>
.pond-art {
  display: inline-block; flex: none; width: 46px; aspect-ratio: 1;
  background: url(/images/town/boats.webp) 0 0 / 200% 200% no-repeat;
}
.pond-reeds { background-position: 100% 0; }
.pond-moon { background-position: 0 100%; }
.pond-sun { background-position: 100% 100%; }
</style>
