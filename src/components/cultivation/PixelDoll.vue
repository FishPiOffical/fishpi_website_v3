<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import { defaultCultivationFace, faceDescription, paperDollDescription } from './paperDoll'

const props = defineProps<{ look: CultivationPaperDoll; dye?: string; size?: 'large' | 'small' | 'portrait' }>()
const face = computed(() => props.look.face ?? defaultCultivationFace)
const art = (layer: string) => '/images/cultivation/paperdoll/' + layer + '.png'
const body = computed(() => (props.look.robe ? 'robe' : 'traveler') + (face.value.skin === 'wheat' ? '' : '-' + face.value.skin))
const label = computed(() => props.size === 'portrait' ? faceDescription(face.value)
  : paperDollDescription(props.look) + '，' + faceDescription(face.value))
</script>
<template>
  <span class="pixel-doll" :class="'pixel-doll--' + (size ?? 'small')" role="img" :aria-label="label">
    <span class="pixel-doll-art">
      <img v-if="look.basket" :src="art('basket')" alt="" width="64" height="96">
      <img :src="art(body)" alt="" width="64" height="96">
      <span v-if="look.robe && dye" class="pixel-doll-dye" :style="{ backgroundColor: dye }"></span>
      <img :src="art('face-' + face.shape + '-' + face.skin)" alt="" width="64" height="96">
      <img :src="art('eyes-' + face.eyes)" alt="" width="64" height="96">
      <img :src="art('hair-' + face.hair)" alt="" width="64" height="96">
      <img v-if="look.sword" :src="art('sword')" alt="" width="64" height="96">
      <img v-if="look.hat" :src="art('hat')" alt="" width="64" height="96">
    </span>
  </span>
</template>
<style scoped>
.pixel-doll {
  position: relative;
  isolation: isolate;
  display: inline-block;
  flex: none;
  inline-size: 64px;
  block-size: 96px;
  vertical-align: middle;
  overflow: hidden;
}
.pixel-doll--large { inline-size: 192px; block-size: 288px; }
.pixel-doll-art, .pixel-doll img, .pixel-doll-dye {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  image-rendering: pixelated;
  pointer-events: none;
}
.pixel-doll--portrait { inline-size: 104px; block-size: 104px; }
.pixel-doll--portrait .pixel-doll-art { width: 256px; height: 384px; left: -80px; top: -28px; }
.pixel-doll-dye { display: none; }
@supports (mask-image: url("")) or (-webkit-mask-image: url("")) {
  .pixel-doll-dye {
    display: block;
    -webkit-mask: url('/images/cultivation/paperdoll/robe-dye.png') center / 100% 100% no-repeat;
    mask: url('/images/cultivation/paperdoll/robe-dye.png') center / 100% 100% no-repeat;
    mix-blend-mode: color;
  }
}
@media (max-width: 520px) {
  .pixel-doll--large { inline-size: 128px; block-size: 192px; }
}
</style>
