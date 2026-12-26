<script setup lang="ts">
import { computed } from 'vue'
import type { CropId } from '@/api/v3-farm'
import { pic, spriteStyle } from '../town/picture'
import { cropArt } from './cropArt'

const tools = ['sow', 'water', 'fertilize', 'harvest', 'warehouse', 'shop', 'expand', 'friends'] as const
type Icon = typeof tools[number] | CropId
const props = defineProps<{ name: Icon; variant?: boolean }>()
const style = computed(() => {
  const tool = tools.findIndex(t => t === props.name)
  return spriteStyle(tool < 0 ? cropArt(props.name as CropId, props.variant) : pic('farm/tools', 4, 2, tool))
})
</script>

<template>
  <span class="farm-art" :style="style" aria-hidden="true" />
</template>

<style scoped>
.farm-art { display: inline-block; flex: none; width: 40px; aspect-ratio: 1; background-repeat: no-repeat; }
</style>
