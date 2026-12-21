<script setup lang="ts">
import { cropIds, type CropId } from '@/api/v3-farm'

const tools = ['sow', 'water', 'fertilize', 'harvest', 'warehouse', 'shop', 'expand', 'friends'] as const
type Icon = typeof tools[number] | CropId
const props = defineProps<{ name: Icon }>()
function position(name: Icon) {
  const items: readonly string[] = tools
  const tool = items.indexOf(name)
  const index = tool < 0 ? cropIds.indexOf(name === 'goldrice' ? 'rice' : name as CropId) : tool
  return { backgroundImage: 'url(/images/farm/' + (tool < 0 ? 'plants' : 'tools') + '.webp)',
    backgroundPosition: (index % 4 * 100 / 3) + '% ' + Math.floor(index / 4) * 100 + '%' }
}
</script>

<template>
  <span class="farm-art" :class="{ golden: name === 'goldrice' }" :style="position(props.name)" aria-hidden="true" />
</template>

<style scoped>
.farm-art { display: inline-block; flex: none; width: 40px; aspect-ratio: 1; background-size: 400% 200%; background-repeat: no-repeat; }
.golden { filter: saturate(1.65) drop-shadow(0 0 4px #ffa322); }
</style>
