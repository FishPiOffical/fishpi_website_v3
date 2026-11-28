<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationGearItem, CultivationState } from '@/api/v3-cultivation'
import CultivationLook from './CultivationLook.vue'
import { dyeColor, gearArt, outfitArtBase } from './itemArt'
import { outfitDye, playerLookFromGear, wearOutfit, wornOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; gear: CultivationState['gear']; item?: CultivationGearItem }>()
// The two battle robes borrow the wardrobe cut, with the silk colours of their item illustrations.
const robeSilks: Record<string, string | undefined> = { 'linen-robe': '#d6c9a8', 'rain-robe': '#36565a' }
const fitting = computed(() => {
  const { gear, item, catalog } = props
  let doll = gear.paperDoll ? playerLookFromGear(gear) : null
  let outfit = gear.equipped.outfit, dye = gear.equipped.dye
  let cloth: string | undefined
  let accessory: string | undefined
  let available = true
  if (item?.slot === 'outfit' || item?.slot === 'dye') {
    const required = item.slot === 'outfit' ? item.id : item.requires
    available = (!required || !!outfitArtBase(required)) && (item.slot !== 'dye' || !!dyeColor(catalog, item.id))
    if (available) {
      if (required) outfit = required
      if (doll && (required === 'fisher' || required === 'bamboo-traveler')) doll = wearOutfit(doll, required)
      // A map dye fits both long outfits. The training tunic has no dyeable cloth.
      if (doll && item.slot === 'dye' && wornOutfit(doll) === 'training') doll = wearOutfit(doll, 'robe')
      const style = doll ? wornOutfit(doll) : outfit === 'fisher' || outfit === 'bamboo-traveler' ? outfit : 'robe'
      dye = outfitDye(catalog, style, item.slot === 'dye' ? item.id : dye)
    }
  } else if (item?.slot === 'robe') {
    cloth = robeSilks[item.id]
    available = !!cloth
    if (available) {
      outfit = ''
      if (doll) doll = wearOutfit(doll, 'robe')
    }
  } else if (item) {
    accessory = gearArt(item)
    available = !!accessory
    if (available && doll && item.slot === 'weapon') {
      doll = { ...doll, sword: item.id === 'tide-sword' }
      if (doll.sword) accessory = undefined // This blade already follows the illustrated hand.
    }
  }
  const hasFigure = !!(doll || outfitArtBase(outfit))
  return { doll, outfit, dye, cloth, accessory, hasFigure, available: available && hasFigure }
})
</script>

<template>
  <figure class="gear-mirror" :data-preview="item?.id">
    <figcaption role="status">
      <template v-if="item">{{ fitting.available ? '试穿' : '暂无试穿图' }} · {{ item.name }}</template>
      <template v-else>当前装扮</template>
    </figcaption>
    <div v-if="fitting.hasFigure" class="gear-figure" :class="{ 'fixed-art': !fitting.doll, 'short-sleeve': fitting.doll && wornOutfit(fitting.doll) !== 'robe' }">
      <CultivationLook large :catalog="catalog" :outfit="fitting.outfit" :dye="fitting.dye"
        :paper-doll="fitting.doll" :preview-cloth="fitting.cloth" />
      <img v-if="fitting.accessory" class="fitted-accessory" :class="'fitted-' + item?.slot"
        :src="fitting.accessory" alt="" width="120" height="120">
    </div>
    <span v-else class="missing-figure">当前装扮暂无立绘</span>
  </figure>
</template>

<style scoped>
.gear-mirror {
  isolation: isolate; position: relative; display: grid; place-items: end center; overflow: hidden;
  margin: 0; height: clamp(13rem, 38dvh, 22rem); border: 1px solid var(--cult-line); border-radius: .45rem;
  background: #dfe6d4 url('/images/cultivation/wardrobe-pavilion.webp') center / cover;
}
.gear-mirror figcaption {
  position: absolute; z-index: 1; top: .55rem; left: .6rem; max-width: calc(100% - 1.2rem);
  padding: .16rem .5rem; border: 1px solid #c4bea5; border-radius: .2rem;
  color: #304b3f; background: #faf6e7f0; font-size: .8rem; line-height: 1.4; overflow-wrap: anywhere;
}
.missing-figure { align-self: center; padding: .3rem .5rem; background: #faf6e7; color: #304b3f; }
.gear-figure { position: relative; height: 85%; max-width: 100%; aspect-ratio: 1; margin-bottom: 2.5%; }
.gear-figure :deep(.dress), .gear-figure :deep(.dress-art), .gear-figure :deep(.cult-avatar) {
  display: block; width: 100%; height: 100%; max-width: none; box-sizing: border-box;
}
.gear-figure :deep(.dress-art img) { object-fit: contain; }
.gear-figure :deep(.dress-dye) { mask-size: contain; -webkit-mask-size: contain; }
.gear-figure :deep(.dress-name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.gear-mirror[data-preview="linen-robe"] :deep(.dress-dye),
.gear-mirror[data-preview="rain-robe"] :deep(.dress-dye) {
  background-image: url('/images/cultivation/outfit-robe.webp');
  background-position: center; background-size: contain; background-repeat: no-repeat;
  background-blend-mode: luminosity; mix-blend-mode: normal;
}
.gear-mirror[data-preview="linen-robe"] :deep(.dress-dye) { filter: brightness(1.45); }
.fitted-accessory { position: absolute; pointer-events: none; height: auto; object-fit: contain; }
.fitted-weapon { width: 34%; left: 8%; top: 65%; }
.short-sleeve .fitted-weapon { left: 10%; top: 60%; }
.fixed-art .fitted-weapon { left: 52%; top: 45%; width: 37%; transform: scaleX(-1); }
.fitted-relic { width: 21%; right: 12%; top: 55%; filter: drop-shadow(0 .12em .3em #e8f1c6); }
.fixed-art .fitted-relic { right: 15%; top: 40%; }
</style>
