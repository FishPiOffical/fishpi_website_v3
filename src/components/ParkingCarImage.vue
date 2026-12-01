<script setup lang="ts">
import { computed, ref } from 'vue'
import { parkingCarArt, parkingCarMotion } from '@/utils/parkingPaint'

const props = defineProps<{
  car: string; paint?: string; small?: boolean; alt: string
  width: string; height: string; loading?: 'lazy' | 'eager'
}>()
const animation = computed(() => parkingCarMotion(props.car, props.paint, props.small))
const failedAnimation = ref('')
</script>

<template>
  <picture class="parking-car-image">
    <source v-if="animation && animation !== failedAnimation" media="(prefers-reduced-motion: no-preference)"
      type="image/webp" :srcset="animation">
    <img :src="parkingCarArt(car, paint)" :alt="alt" :width="width" :height="height" :loading="loading"
      @error="failedAnimation = animation ?? ''">
  </picture>
</template>

<style scoped>
.parking-car-image { display: block; }
.parking-car-image img { display: block; width: 100%; height: 100%; object-fit: contain; }
</style>
