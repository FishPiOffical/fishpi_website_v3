<script setup lang="ts">
import { cultivationImage, cultivationImageCss } from '@/utils/cultivationImages'
import { computed } from 'vue'
import type { CultivationCatalog, CultivationPaperDoll } from '@/api/v3-cultivation'
import { dyeColor, outfitArtBase } from './itemArt'
import CultivationRelic from './CultivationRelic.vue'
import CultivationAvatar from './CultivationAvatar.vue'
import { outfitDye, paperDollDescription, wearOutfit, wornOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; outfit: string; dye: string; large?: boolean; marker?: boolean; paperDoll?: CultivationPaperDoll | null; relic?: string }>()
const name = (id: string) => props.catalog.gear.items.find(item => item.id === id)?.name
const base = computed(() => outfitArtBase(props.outfit))
const dressed = computed(() => props.paperDoll ? wearOutfit(props.paperDoll, wornOutfit(props.paperDoll, props.outfit)) : null)
const visibleDye = computed(() => dressed.value ? outfitDye(props.catalog, wornOutfit(dressed.value), props.dye) : props.dye)
const shade = computed(() => dyeColor(props.catalog, visibleDye.value))
</script>
<template>
  <span class="cult-look dress" :class="{ 'dress--large': large, 'dress--marker': marker }">
    <CultivationAvatar v-if="dressed" :look="dressed" :relic="relic" :dye="shade" :size="marker ? 'map' : large ? 'large' : 'small'" />
    <span v-else-if="base" class="dress-art">
      <img class="outfit-image" :src="cultivationImage(base + '.webp')" alt="" width="168" height="224" loading="lazy" decoding="async">
      <span v-if="shade" class="dress-dye" :style="{ '--dye': shade, '--cloth': cultivationImageCss(base + '-mask.webp') }"></span>
      <CultivationRelic :relic="relic" />
    </span>
    <span v-if="!marker" class="dress-name"><span>{{ dressed ? paperDollDescription(dressed) : name(outfit) || outfit || '素色道袍' }}</span><template v-if="!dressed || dressed.robe"> · <span class="dye-name"><i v-if="shade" aria-hidden="true" :style="{ backgroundColor: shade }"></i>{{ name(visibleDye) || visibleDye || '原色' }}</span></template></span>
  </span>
</template>
<style scoped>
.dress { vertical-align: middle; max-inline-size: 100%; }
.dress-art { isolation: isolate; position: relative; display: inline-block; inline-size: 4rem; aspect-ratio: 3 / 4; flex: none; }
.outfit-image, .dress-dye { display: block; inline-size: 100%; block-size: 100%; object-fit: cover; }
.dress-dye { display: none; }
.dress--large { flex-direction: column; align-items: center; inline-size: 100%; text-align: center; }
.dress--large .dress-art { inline-size: min(100%, clamp(8rem, 24vw, 12rem)); }
.cult-look.dress--marker { display: block; width: 100%; height: 100%; pointer-events: none; }
.dress--marker .dress-art { display: block; width: 100%; height: 100%; filter: drop-shadow(0 1px 1px #eff4df); }
.dress--marker .outfit-image { object-fit: contain; }
.dress--marker .dress-dye { mask-size: contain; -webkit-mask-size: contain; }
.dress-name { font-weight: 600; }
.dye-name { display: inline-block; }
.dress-name i { display: inline-block; vertical-align: -.1em; margin-inline-end: .35em; }
@supports (mask-image: url("")) or (-webkit-mask-image: url("")) {
  .dress-dye {
    display: block;
    position: absolute;
    inset: 0;
    background: var(--dye);
    -webkit-mask: var(--cloth) center / cover no-repeat;
    mask: var(--cloth) center / cover no-repeat;
    mix-blend-mode: color;
  }
}
</style>
