<script setup lang="ts">
import type { Plate } from './menu'
defineProps<{ meal: Plate }>()
</script>

<template>
  <span class="harvest-plate" aria-hidden="true" :style="{ backgroundPosition: (meal.col * 100 / 3) + '% ' + (meal.row * 50) + '%' }"></span>
</template>

<style scoped>
.harvest-plate {
  display: block; aspect-ratio: 1; width: 100%; flex: none;
  background: url('/images/town/harvest/plates.webp') no-repeat 0 0 / 400% 300%;
}
</style>
