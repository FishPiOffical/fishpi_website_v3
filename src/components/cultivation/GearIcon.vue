<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationGearItem } from '@/api/v3-cultivation'
import { dyeColor, gearArt } from './itemArt'
const props = defineProps<{ catalog: CultivationCatalog; item: CultivationGearItem }>()
const src = computed(() => gearArt(props.item))
const swatch = computed(() => props.item.slot === 'dye' ? dyeColor(props.catalog, props.item.id) : undefined)
</script>
<template>
  <span v-if="src || swatch" aria-hidden="true" class="gear-icon">
    <img v-if="src" :src="src" alt="" width="120" height="100" loading="lazy" decoding="async">
    <span v-else class="fabric" :style="{ backgroundColor: swatch }"></span>
  </span>
</template>
<style scoped>
.gear-icon { flex: none; display: inline-grid; place-items: center; inline-size: var(--gear-width, 4rem); aspect-ratio: 6 / 5; vertical-align: middle; }
.gear-icon img { inline-size: 100%; block-size: 100%; object-fit: contain; }
.fabric { display: block; inline-size: 48%; block-size: 54%; transform: skew(-8deg) rotate(-8deg); border: .1rem solid #0003; border-inline-end: .35rem double #fffc; border-block-end: .25rem double #fffc; }
</style>
