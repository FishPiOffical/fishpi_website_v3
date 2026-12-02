<script setup lang="ts">
import { computed, useId } from 'vue'
import type { CultivationFace, CultivationPortraitVariant } from '@/api/v3-cultivation'
import { wardrobeOutfits, type WardrobeOutfit } from './paperDoll'
import PortraitHead from './PortraitHead.vue'
import { portraitSkinMultipliers } from './portraitHeadArt'

const props = withDefaults(defineProps<{
  variant: CultivationPortraitVariant
  outfit: WardrobeOutfit
  face: CultivationFace
  dye?: string
  framing?: 'full' | 'face'
}>(), { framing: 'full' })

const bodies = import.meta.glob<string>('../../assets/cultivation-portraits/layers/*.webp', {
  eager: true, import: 'default', query: '?url',
})
const asset = computed(() => '../../assets/cultivation-portraits/layers/' + (props.variant === 'female' ? 'f-' : 'm-')
  + (props.outfit === 'bamboo-traveler' ? 'bamboo' : props.outfit))
const cloth = computed(() => bodies[asset.value + '.webp'])
const dyeMask = computed(() => bodies[asset.value + '-dye.webp'])
const skinMask = computed(() => bodies[asset.value + '-skin.webp'])
const skinFilter = useId() + '-skin'
const skin = computed(() => portraitSkinMultipliers[props.face.skin])
</script>

<template>
  <svg class="layered-portrait" xmlns="http://www.w3.org/2000/svg"
    :viewBox="framing === 'face' ? '240 0 323 315' : '0 0 768 1152'"
    preserveAspectRatio="xMidYMid meet" role="img"
    :aria-label="(variant === 'female' ? '女款' : '男款') + wardrobeOutfits[outfit].name">
    <defs v-if="skinMask">
      <filter :id="skinFilter" color-interpolation-filters="sRGB">
        <feComponentTransfer>
          <feFuncR type="linear" :slope="skin[0]" />
          <feFuncG type="linear" :slope="skin[1]" />
          <feFuncB type="linear" :slope="skin[2]" />
        </feComponentTransfer>
      </filter>
    </defs>
    <foreignObject width="768" height="1152">
      <div xmlns="http://www.w3.org/1999/xhtml" class="portrait-layers">
        <img class="portrait-cloth" :src="cloth" alt="" width="768" height="1152" draggable="false">
        <span v-if="dye && dyeMask" class="portrait-dye" :style="{ backgroundColor: dye, maskImage: 'url(' + dyeMask + ')' }"></span>
        <img v-if="skinMask && face.skin !== 'wheat'" class="portrait-skin" :src="cloth" alt="" width="768" height="1152" draggable="false"
          :style="{ maskImage: 'url(' + skinMask + ')', filter: 'url(#' + skinFilter + ')' }">
        <PortraitHead :variant="variant" :face="face" />
      </div>
    </foreignObject>
  </svg>
</template>

<style scoped>
.layered-portrait { display: block; width: 100%; height: 100%; overflow: hidden; }
.portrait-layers { position: relative; isolation: isolate; width: 768px; height: 1152px; pointer-events: none; }
.portrait-cloth, .portrait-skin, .portrait-dye { position: absolute; inset: 0; display: block; width: 100%; height: 100%; max-width: none; }
.portrait-skin, .portrait-dye { mask-size: 100% 100%; mask-repeat: no-repeat; }
.portrait-dye { mix-blend-mode: color; }
</style>
