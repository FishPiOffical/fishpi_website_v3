<script setup lang="ts">
import type { Material } from '@/api/v3-farm-nursery'
import { crafts } from './nursery'
defineProps<{ crop: Material }>()
</script>

<template>
  <span class="craft-art" :class="crop" role="img" :aria-label="crafts[crop]" />
</template>

<style scoped>
.craft-art {
  display: inline-block; width: 60px; aspect-ratio: 1; flex: none;
  background: var(--art-town-crafts) no-repeat 0 0 / 300% 200%;
  filter: drop-shadow(0 2px 1px #42231055);
}
.berry { background-position-x: 50%; }
.sunflower { background-position-x: 100%; }
</style>
