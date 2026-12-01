<script setup lang="ts">
import { computed, onMounted, ref, watchPostEffect } from 'vue'
import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import { defaultCultivationFace, faceDescription, paperDollDescription } from './paperDoll'
import CultivationRelic from './CultivationRelic.vue'
import { paintAvatar, walkFrames, type AvatarDirection, type AvatarPixelGrid, type AvatarPose, type AvatarSize, type SwatchFocus } from './qAvatar'

const props = withDefaults(defineProps<{
  look: CultivationPaperDoll
  direction?: AvatarDirection
  pose?: AvatarPose
  walking?: boolean
  relic?: string
  dye?: string
  size?: AvatarSize
  swatchFocus?: SwatchFocus
  pixelGrid?: AvatarPixelGrid
}>(), { direction: 'se', size: 'small', pose: 'standing' })

const canvas = ref<HTMLCanvasElement | null>(null)
const mounted = ref(false)
const revision = ref(0)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const face = computed(() => props.look.face ?? defaultCultivationFace)
const portrait = computed(() => props.size === 'portrait' || props.size === 'swatch')
const meditating = computed(() => props.pose === 'meditate' && !portrait.value)
const facing = computed(() => meditating.value ? 's' : props.direction)
const label = computed(() => props.size === 'swatch' ? faceDescription(face.value)
  : (meditating.value ? '盘腿打坐，' : '') + paperDollDescription(props.look) + '，' + faceDescription(face.value))
const walk = computed(() => !!props.walking && !portrait.value && !meditating.value)

onMounted(() => { mounted.value = true })
watchPostEffect(() => {
  if (!mounted.value || !canvas.value) return
  void revision.value
  try {
    paintAvatar(canvas.value, props.look, props.dye, facing.value, props.size, walk.value, window.devicePixelRatio || 1, props.pose, props.swatchFocus, props.pixelGrid)
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
})
</script>
<template>
  <span class="cult-avatar" :class="'avatar-' + size" :data-state="state" :data-direction="facing" :data-pose="pose" :data-swatch-focus="swatchFocus"
    :data-walking="String(walk)" :data-pixel-grid="pixelGrid" :style="{ '--steps': walkFrames / 2, '--columns': walkFrames / 2 + 1 }">
    <span class="avatar-crop" role="img" :aria-label="label">
      <canvas :key="pixelGrid ? 'sprite' : 'illustration'" ref="canvas" aria-hidden="true"></canvas>
    </span>
    <CultivationRelic v-if="state === 'ready' && !portrait" :relic="relic" />
    <span v-if="state !== 'ready' && size !== 'map' && size !== 'swatch'" class="avatar-status">
      <template v-if="state === 'loading'">正在绘制…</template>
      <button v-else type="button" @click="revision++">重载形象</button>
    </span>
  </span>
</template>
<style scoped>
.cult-avatar { display: inline-block; position: relative; flex: none; width: 64px; height: 64px; vertical-align: middle; }
.avatar-map { width: 100%; height: 100%; filter: drop-shadow(0 1px 1px #eee9d8); }
.cult-avatar:is([data-direction=e], [data-direction=se], [data-direction=ne]) { --relic-x: 11%; }
.cult-avatar[data-pose=meditate] { --relic-y: 57%; --relic-x: 67%; }
.avatar-large { width: 256px; height: 256px; max-width: 100%; }
.avatar-portrait { width: 192px; height: 192px; }
.avatar-swatch { width: 52px; height: 52px; }
.avatar-swatch[data-swatch-focus=eyes] { aspect-ratio: 2; height: auto; margin-block: auto; border-radius: .35rem; overflow: hidden; }
.avatar-crop { display: block; position: relative; overflow: hidden; width: 100%; height: 100%; }
.cult-avatar canvas { display: block; position: absolute; inset: 0 auto auto 0; width: 100%; height: 100%; max-width: none; }
.cult-avatar[data-pixel-grid] canvas { image-rendering: pixelated; }
.cult-avatar[data-walking=true] canvas { width: calc(100% * var(--columns)); height: 200%; }
.cult-avatar:not([data-state=ready]) canvas { visibility: hidden; }
.avatar-status { position: absolute; inset: 0; display: grid; place-content: center; color: inherit; font-size: .8rem; }
@media (prefers-reduced-motion: no-preference) {
  .cult-avatar[data-state=ready][data-walking=true] canvas {
    animation: cult-stride .4s steps(var(--steps), end) infinite, cult-stride-row .8s step-end infinite;
  }
}
@keyframes cult-stride { from { transform: translateX(calc(-100% / var(--columns))); } to { transform: translateX(-100%); } }
@keyframes cult-stride-row { 0% { translate: 0 0; } 50% { translate: 0 -50%; } }
@media (max-width: 520px) {
  .avatar-large { width: 208px; height: 208px; }
}
</style>
