<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationGearItem, CultivationState } from '@/api/v3-cultivation'
import CultivationLook from './CultivationLook.vue'
import { dyeColor, outfitArtBase } from './itemArt'
import { outfitDye, playerLookFromGear, wearOutfit, wornOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; gear: CultivationState['gear']; item?: CultivationGearItem }>()
const fitting = computed(() => {
  const { gear, item, catalog } = props
  let doll = gear.paperDoll ? playerLookFromGear(gear) : null
  let outfit = gear.equipped.outfit, dye = gear.equipped.dye
  const cosmetic = item?.slot === 'outfit' || item?.slot === 'dye'
  let available = true
  if (cosmetic && item) {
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
  }
  const hasFigure = !!(doll || outfitArtBase(outfit))
  return { doll, outfit, dye, cosmetic, hasFigure, available: available && hasFigure }
})
</script>

<template>
  <figure class="gear-mirror" :data-preview="item?.id">
    <figcaption role="status">
      <template v-if="item && fitting.cosmetic">{{ fitting.available ? '试穿' : '暂无试穿图' }} · {{ item.name }}</template>
      <template v-else>当前装扮</template>
    </figcaption>
    <div v-if="fitting.hasFigure" class="gear-figure">
      <CultivationLook large :catalog="catalog" :outfit="fitting.outfit" :dye="fitting.dye"
        :paper-doll="fitting.doll" :relic="gear.equipped.relic" />
    </div>
    <span v-else class="missing-figure">当前装扮暂无立绘</span>
  </figure>
</template>

<style scoped>
.gear-mirror {
  isolation: isolate; position: relative; display: grid; place-items: end center; overflow: hidden;
  margin: 0; height: clamp(13rem, 38dvh, 22rem); border: 1px solid var(--cult-line); border-radius: .45rem;
  background: #dfe6d4 url('https://file.fishpi.cn/yui/files/2026/11/30/275243.webp') center / cover;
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
</style>
