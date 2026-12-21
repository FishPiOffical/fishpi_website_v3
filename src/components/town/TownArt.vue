<script setup lang="ts">
import type { Ingredient } from './town'

const items = ['pinwheel', 'chime', 'broth', 'cup', 'chili', 'skewer', 'kelp', 'pot'] as const
defineProps<{ name: Ingredient | 'pinwheel' | 'chime' }>()
</script>
<template>
  <span class="town-art" :class="{ lower: items.indexOf(name) >= 4 }"
    :style="{ backgroundPositionX: items.indexOf(name) % 4 * 100 / 3 + '%' }" aria-hidden="true" />
</template>
<style scoped>
.town-art {
  display: inline-block; width: 44px; aspect-ratio: 443 / 472; flex: none;
  background: url(/images/town/souvenirs.webp) no-repeat 0 top / 400% auto;
}
.lower { aspect-ratio: 443 / 414; background-position-y: bottom; }
</style>
