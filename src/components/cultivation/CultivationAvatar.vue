<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationPaperDoll, CultivationPortraitVariant } from '@/api/v3-cultivation'
import { defaultCultivationFace, faceDescription, paperDollDescription, wornOutfit, type AvatarDirection, type AvatarPose, type AvatarSize } from './paperDoll'
import CultivationRelic from './CultivationRelic.vue'
import LayeredCultivationPortrait from './LayeredCultivationPortrait.vue'

const props = withDefaults(defineProps<{
  look: CultivationPaperDoll
  variant?: CultivationPortraitVariant
  direction?: AvatarDirection
  pose?: AvatarPose
  walking?: boolean
  showDirection?: boolean
  relic?: string
  dye?: string
  size?: AvatarSize
}>(), { variant: 'male', direction: 'se', size: 'small', pose: 'standing' })

const face = computed(() => props.look.face ?? defaultCultivationFace)
const outfit = computed(() => wornOutfit(props.look))
const closeup = computed(() => props.size === 'portrait' || props.size === 'swatch')
const walking = computed(() => !!props.walking && props.pose === 'standing' && !closeup.value)
const label = computed(() => [props.variant === 'female' ? '女款' : '男款', paperDollDescription(props.look),
  props.pose === 'meditate' ? '盘腿打坐' : '', faceDescription(face.value)].filter(Boolean).join('，'))
const bearing: Record<AvatarDirection, number> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }
</script>

<template>
  <span class="cult-avatar" :class="'avatar-' + size" :data-pose="pose" :data-direction="direction"
    :data-walking="String(walking)" role="img" :aria-label="label">
    <span class="figure-motion">
      <span class="figure-facing">
        <LayeredCultivationPortrait :variant="variant" :outfit="outfit" :face="face" :dye="dye" :pose="pose"
          :framing="closeup ? 'face' : 'full'" :compact="size === 'map' || size === 'small' || size === 'swatch'" aria-hidden="true" />
      </span>
    </span>
    <span v-if="showDirection && pose === 'standing'" class="figure-bearing"
      :style="{ rotate: bearing[direction] + 'deg' }" aria-hidden="true"></span>
    <CultivationRelic v-if="!closeup" :relic="relic" />
  </span>
</template>

<style scoped>
.cult-avatar { position: relative; display: inline-block; vertical-align: middle; flex: none; width: 64px; height: 64px; }
.avatar-large { width: 256px; height: 256px; max-width: 100%; }
.avatar-map { width: 100%; height: 100%; }
.avatar-portrait { width: 192px; height: 192px; }
.avatar-swatch { width: 52px; height: 52px; }
.figure-motion, .figure-facing { position: absolute; display: block; inset: 0; transform-origin: 50% 97%; }
.cult-avatar:is([data-direction=w], [data-direction=nw], [data-direction=sw])[data-pose=standing] .figure-facing { transform: scaleX(-1); }
.cult-avatar[data-pose=meditate] { --relic-y: 58%; --relic-x: 75%; }
.figure-bearing { position: absolute; right: 4%; bottom: 6%; width: clamp(8px, 17%, 16px); aspect-ratio: 1; border: 1px solid #d9c494;
  border-radius: 50%; background: #254739; box-shadow: 0 1px 2px #16271d70; }
.figure-bearing::after { content: ''; position: absolute; inset: 15% 23% 20%; background: #ffebaf; clip-path: polygon(50% 0, 100% 100%, 50% 77%, 0 100%); }
@media (prefers-reduced-motion: no-preference) {
  .cult-avatar[data-walking=true] .figure-motion { animation: portrait-step .48s ease-in-out infinite; }
}
@keyframes portrait-step {
  0%, 50%, 100% { transform: translateY(0); }
  25% { transform: translateY(-2%) rotate(-1deg); }
  75% { transform: translateY(-2%) rotate(1deg); }
}
@media (max-width: 520px) { .avatar-large { width: 208px; height: 208px; } }
</style>
