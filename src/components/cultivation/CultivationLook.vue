<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
const props = defineProps<{ catalog: CultivationCatalog; outfit: string; dye: string }>()
const name = (id: string) => props.catalog.gear.items.find(item => item.id === id)?.name
const shopColors = new Map([['leaf-dye', '#588260'], ['rose-dye', '#aa5156']])
const hue = computed(() => props.dye
  ? props.catalog.journey.seeds.find(seed => seed.dye === props.dye)?.swatch ?? shopColors.get(props.dye)
  : props.outfit === 'fisher' ? '#8a7759' : '#6c8295')
</script>
<template>
  <span class="cult-look"><i v-if="hue" aria-hidden="true" :style="{ backgroundColor: hue }"></i>
    {{ name(outfit) || outfit || '素色道袍' }} · {{ name(dye) || dye || '原色' }}
  </span>
</template>
