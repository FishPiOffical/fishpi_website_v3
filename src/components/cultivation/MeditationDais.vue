<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import CultivationAvatar from './CultivationAvatar.vue'
import { dyeColor } from './itemArt'
import { outfitDye, playerLookFromGear, wornOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; gear: CultivationState['gear'] }>()
const look = computed(() => playerLookFromGear(props.gear))
const dye = computed(() => dyeColor(props.catalog, outfitDye(props.catalog, wornOutfit(look.value), props.gear.equipped.dye)))
</script>

<template>
  <div class="meditation-dais">
    <img class="dais-stone" src="/images/cultivation/spirit-array.webp" width="400" height="320" alt="">
    <CultivationAvatar class="dais-sitter" :look="look" :dye="dye" size="large" pose="meditate" />
  </div>
</template>

<style scoped>
.meditation-dais { position: relative; isolation: isolate; width: 100%; aspect-ratio: 1; }
.dais-stone { position: absolute; inset: auto 1% 1%; width: 98%; height: 49%; }
.meditation-dais::after {
  content: ''; position: absolute; inset: 66% 26% auto; height: 11%; border-radius: 50%;
  background: radial-gradient(ellipse, #16352f80, #24433740 50%, transparent 73%); pointer-events: none;
}
.meditation-dais .dais-sitter { position: absolute; z-index: 1; top: 0; left: 9%; width: 82%; height: 82%; }
</style>
