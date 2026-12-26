<script setup lang="ts">
import { computed, ref } from 'vue'
import { townCarArt } from '@/utils/parkingPaint'
import { townImage } from '@/utils/townImageUrls'

const props = defineProps<{
  car: string; paint?: string; small?: boolean; garage?: boolean; alt: string
  width: string; height: string; loading?: 'lazy' | 'eager'
}>()
const animation = computed(() => townCarArt(props.car, props.paint, props.small ? 'small' : 'full'))
const failedAnimation = ref('')
</script>

<template>
  <span class="parking-car-image" :class="{ garage }" :data-car="garage ? car : undefined">
    <img v-if="garage" class="scenery" :src="townImage('town/garage-bay.webp')" alt=""
      width="1056" height="704" :loading="loading">
    <picture>
      <source v-if="animation && animation !== failedAnimation" media="(prefers-reduced-motion: no-preference)"
        type="image/webp" :srcset="animation">
      <img :src="townCarArt(car, paint)" :alt="alt" :width="width" :height="height" :loading="loading"
        @error="failedAnimation = animation ?? ''">
    </picture>
  </span>
</template>

<style scoped>
.parking-car-image { display: block; }
picture, img { display: block; width: 100%; height: 100%; }
img { object-fit: contain; }
.garage { position: relative; overflow: hidden; background: #efdabe; }
.garage .scenery { position: absolute; inset: 0; object-fit: cover; object-position: center 30%; }
.garage::before {
  content: ''; position: absolute; z-index: 1; inset: 69% 14% 3%; transform: rotate(-11deg);
  background: radial-gradient(ellipse at 50% 58%, #46230d91, #73411f55 40%, transparent 71%);
}
.garage picture { position: absolute; z-index: 1; inset: 14% 5% 5%; width: auto; height: auto; }
/* 这几组原画上下透明留白较多，车轮仍应落在同一块地面上。 */
.garage:is([data-car="creek"], [data-car="tide"], [data-car="moon"]) picture { inset-block: 8% -2%; }
.garage:is([data-car="nightbus"], [data-car="fin"]) picture { inset-block: 12% 2%; }
.garage picture img { object-position: center bottom; }
</style>
