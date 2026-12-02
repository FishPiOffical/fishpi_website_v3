<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationFace, CultivationPaperDoll, CultivationPortraitVariant } from '@/api/v3-cultivation'
import { dyeColor, hasFixedOutfit } from './itemArt'
import CultivationAvatar from './CultivationAvatar.vue'
import { lookFromAppearance, outfitDye, paperDollDescription, wornOutfit } from './paperDoll'

const props = defineProps<{
  catalog: CultivationCatalog; outfit: string; dye: string; large?: boolean; marker?: boolean
  paperDoll?: CultivationPaperDoll | null; face?: CultivationFace; variant?: CultivationPortraitVariant; relic?: string
}>()
const name = (id: string) => props.catalog.gear.items.find(item => item.id === id)?.name
const dressed = computed(() => props.paperDoll || hasFixedOutfit(props.outfit)
  ? lookFromAppearance(props.paperDoll, props.outfit, props.face) : null)
const visibleDye = computed(() => dressed.value ? outfitDye(props.catalog, wornOutfit(dressed.value), props.dye) : props.dye)
const shade = computed(() => dyeColor(props.catalog, visibleDye.value))
</script>
<template>
  <span class="cult-look dress" :class="{ 'dress--large': large, 'dress--marker': marker }">
    <CultivationAvatar v-if="dressed" :look="dressed" :variant="variant ?? 'male'" :relic="relic" :dye="shade" :size="marker ? 'map' : large ? 'large' : 'small'" />
    <span v-if="!marker" class="dress-name"><span>{{ dressed ? paperDollDescription(dressed) : name(outfit) || outfit || '素色道袍' }}</span> · <span class="dye-name"><i v-if="shade" aria-hidden="true" :style="{ backgroundColor: shade }"></i>{{ name(visibleDye) || visibleDye || '原色' }}</span></span>
  </span>
</template>
<style scoped>
.dress { vertical-align: middle; max-inline-size: 100%; }
.dress--large { flex-direction: column; align-items: center; inline-size: 100%; text-align: center; }
.cult-look.dress--marker { display: block; width: 100%; height: 100%; pointer-events: none; }
.dress-name { font-weight: 600; }
.dye-name { display: inline-block; }
.dress-name i { display: inline-block; vertical-align: -.1em; margin-inline-end: .35em; }
</style>
