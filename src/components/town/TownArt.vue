<script setup lang="ts">
import { townImageCss } from '@/utils/townImageUrls'
import type { Ingredient } from './town'

const souvenirs = townImageCss('town/souvenirs.webp')
const items = ['pinwheel', 'chime', 'broth', 'cup', 'chili', 'skewer', 'kelp', 'pot'] as const
defineProps<{ name: Ingredient | 'pinwheel' | 'chime' }>()
</script>
<template>
  <span class="town-art" :class="{ lower: items.indexOf(name) >= 4 }"
    :style="{ backgroundImage: souvenirs, backgroundPositionX: items.indexOf(name) % 4 * 100 / 3 + '%' }" aria-hidden="true" />
</template>
<style scoped>
.town-art {
  display: inline-block; width: 44px; aspect-ratio: 443 / 472; flex: none;
  background: no-repeat 0 top / 400% auto;
}
.lower { aspect-ratio: 443 / 414; background-position-y: bottom; }
</style>
