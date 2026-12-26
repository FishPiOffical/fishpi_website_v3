<script setup lang="ts">
import { gameScene } from '@/utils/parkGameArt'
import type { HostDish } from '@/api/v3-town-host'
import HarvestPlate from '../harvest/HarvestPlate.vue'
import { plate } from '../harvest/menu'
import { snack } from './banquet'

defineProps<{ name: HostDish }>()
</script>

<template>
  <span class="host-dish" aria-hidden="true">
    <HarvestPlate v-if="snack(name)" :meal="plate(name)" />
    <img v-else :src="gameScene(name)" width="160" height="130" alt="">
  </span>
</template>

<style scoped>
.host-dish {
  display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center;
  min-width: 0; min-height: 0; flex: none; aspect-ratio: 1;
}
.host-dish > img { display: block; width: 100%; height: 100%; object-fit: contain; }
</style>
