<script setup lang="ts">
import { cultivationImageCss } from '@/utils/cultivationImages'
import { computed } from 'vue'
import type { CultivationCatalog, CultivationGearItem, CultivationPortraitVariant, CultivationState } from '@/api/v3-cultivation'
import { dyeColor, gearArt, isOutfitProduct } from './itemArt'
import LayeredCultivationPortrait from './LayeredCultivationPortrait.vue'
import { defaultCultivationFace, outfitDye } from './paperDoll'
const props = defineProps<{
  catalog: CultivationCatalog; item: CultivationGearItem; grade?: number
  gear?: CultivationState['gear']; variant?: CultivationPortraitVariant; large?: boolean
}>()
const outfit = computed(() => props.item.slot === 'outfit' && isOutfitProduct(props.item.id) ? props.item.id : undefined)
const face = computed(() => props.gear?.paperDoll?.face ?? props.gear?.face ?? defaultCultivationFace)
const outfitColor = computed(() => outfit.value && props.gear
  ? dyeColor(props.catalog, outfitDye(props.catalog, outfit.value, props.gear.equipped.dye)) : undefined)
const src = computed(() => gearArt(props.item))
const swatch = computed(() => props.item.slot === 'dye' ? dyeColor(props.catalog, props.item.id) : undefined)
const quality = computed(() => [0, 1, 2, 3, 4].includes(props.grade ?? -1) ? props.grade : undefined)
const frameUrl = computed(() => {
  if (quality.value === undefined) return undefined
  const frameGrade = quality.value === 4 ? 3 : quality.value
  return cultivationImageCss(`grade-${frameGrade}.webp`)
})
</script>
<template>
  <span v-if="outfit || src || swatch" aria-hidden="true" class="gear-icon" :data-grade="quality"
    :style="frameUrl ? { '--grade-frame': frameUrl } : undefined">
    <LayeredCultivationPortrait v-if="outfit" :outfit="outfit" :variant="variant ?? 'male'" :face="face" :dye="outfitColor" :compact="!large" />
    <img v-else-if="src" :src="src" alt="" width="120" height="100" loading="lazy" decoding="async">
    <span v-else class="fabric" :style="{ backgroundColor: swatch }"></span>
  </span>
</template>
<style scoped>
.gear-icon {
  position: relative;
  flex: none;
  display: inline-grid;
  place-items: center;
  inline-size: var(--gear-width, 4rem);
  aspect-ratio: 6 / 5;
  vertical-align: middle;
}
.gear-icon img { position: relative; z-index: 1; inline-size: 100%; block-size: 100%; object-fit: contain; }
.gear-icon[data-grade] { aspect-ratio: 1; }
.gear-icon[data-grade] :is(img, .layered-portrait) { inline-size: 74%; block-size: 74%; filter: drop-shadow(0 2px 3px rgba(24, 48, 41, .18)); }
.gear-icon[data-grade="0"] { --glow: #92a6ba; }
.gear-icon[data-grade="1"] { --glow: #27af83; }
.gear-icon[data-grade="2"] { --glow: #ad72e5; }
.gear-icon[data-grade="3"] { --glow: #ecab30; }
.gear-icon[data-grade="4"] { --glow: #d94d48; }
.gear-icon[data-grade]::before {
  content: '';
  position: absolute;
  inset: 6%;
  border-radius: .35rem;
  pointer-events: none;
  background: radial-gradient(circle closest-side, color-mix(in srgb, var(--glow) 28%, transparent) 15%, transparent 92%);
}
.gear-icon[data-grade]::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: var(--grade-frame) center / 100% 100% no-repeat;
}
.fabric {
  display: block;
  inline-size: 48%;
  block-size: 54%;
  transform: skew(-8deg) rotate(-8deg);
  border: .1rem solid #0003;
  border-inline-end: .35rem double #fffc;
  border-block-end: .25rem double #fffc;
}
</style>
