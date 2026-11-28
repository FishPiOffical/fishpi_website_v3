<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import CultivationAvatar from './CultivationAvatar.vue'
import { dyeColor } from './itemArt'
import { outfitDye, playerLookFromGear, wornOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; gear: CultivationState['gear'] }>()
const look = computed(() => playerLookFromGear(props.gear))
const dye = computed(() => dyeColor(props.catalog, outfitDye(props.catalog, wornOutfit(look.value), props.gear.equipped.dye)))
// From three points on the stone rim to the hands folded in the seated sprite's lap.
const qiPaths = [
  'M17 145 C10 137 18 124 30 124 C44 122 48 134 61 134 C76 134 85 120 99 121',
  'M181 137 C187 127 180 116 168 115 C153 113 150 127 136 128 C121 129 115 120 101 121',
  'M125 170 C108 175 77 164 77 152 C77 142 93 143 101 136 C108 130 106 125 100 122',
]
</script>

<template>
  <div class="meditation-dais">
    <img class="dais-stone" src="/images/cultivation/spirit-array.webp" width="400" height="320" alt="">
    <CultivationAvatar class="dais-sitter" :look="look" :dye="dye" size="large" pose="meditate" />
    <svg class="meditation-aura" viewBox="0 0 200 200" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round">
      <g v-for="curve in qiPaths" :key="curve" class="qi-stream">
        <path :d="curve" pathLength="100" class="qi-halo" />
        <path :d="curve" pathLength="100" class="qi-filament" />
        <path :d="curve" pathLength="100" class="qi-tip" />
      </g>
    </svg>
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
.meditation-aura { display: none; position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .meditation-aura { display: block; }
  .qi-stream { color: #9cf5da; animation: gather-qi 7.5s ease-in-out infinite; }
  .qi-stream:nth-child(2) { animation-delay: -2.5s; }
  .qi-stream:nth-child(3) { animation-delay: -5s; color: #f4dfa1; }
  .qi-halo { stroke: currentColor; stroke-width: 5; stroke-opacity: .22; stroke-dasharray: 22 106; }
  .qi-filament { stroke: currentColor; stroke-width: 1.65; stroke-dasharray: 0 5 17 106; }
  .qi-tip { stroke: #fffbe2; stroke-width: 1.45; stroke-dasharray: 0 18 4 106; }
}
@keyframes gather-qi {
  0% { stroke-dashoffset: 24; opacity: 0; }
  18%, 72% { opacity: .95; }
  100% { stroke-dashoffset: -100; opacity: 0; }
}
</style>
