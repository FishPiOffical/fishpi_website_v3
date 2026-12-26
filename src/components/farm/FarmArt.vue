<script setup lang="ts">
import { cropIds, type ClassicCropId, type CropId } from '@/api/v3-farm'
import plants from './nursery/plants.svg?url'

const tools = ['sow', 'water', 'fertilize', 'harvest', 'warehouse', 'shop', 'expand', 'friends'] as const
type Icon = typeof tools[number] | CropId
defineProps<{ name: Icon; variant?: boolean }>()
function atlas(name: Icon, variant?: boolean) {
  return tools.some(t => t === name) || (!variant && cropIds.some(c => c === name))
}
function position(name: Icon) {
  const items: readonly string[] = tools
  const tool = items.indexOf(name)
  const index = tool < 0 ? cropIds.indexOf(name === 'goldrice' ? 'rice' : name as ClassicCropId) : tool
  return { backgroundImage: 'url(/images/farm/' + (tool < 0 ? 'plants' : 'tools') + '.webp)',
    backgroundPosition: (index % 4 * 100 / 3) + '% ' + Math.floor(index / 4) * 100 + '%' }
}
</script>

<template>
  <span v-if="atlas(name, variant)" class="farm-art" :class="{ golden: name === 'goldrice' }" :style="position(name)" aria-hidden="true" />
  <span v-else class="farm-art drawing" aria-hidden="true">
    <svg viewBox="0 0 72 72" focusable="false"><use :href="plants + '#' + name + (variant ? '-v' : '')" /></svg>
  </span>
</template>

<style scoped>
.farm-art { display: inline-block; flex: none; width: 40px; aspect-ratio: 1; background-size: 400% 200%; background-repeat: no-repeat; }
.drawing > svg { display: block; width: 100%; height: 100%; filter: drop-shadow(0 1px 1px #6638163b); }
.golden { filter: saturate(1.65) drop-shadow(0 0 4px #ffa322); }
</style>
