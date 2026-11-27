<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchPostEffect } from 'vue'
import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import { defaultCultivationFace, faceDescription, paperDollDescription } from './paperDoll'
import { avatarColors, avatarParts, avatarSize, loadAvatarArt, paintAvatarRow, type AvatarDirection } from './qAvatar'

const props = withDefaults(defineProps<{
  look: CultivationPaperDoll
  direction?: AvatarDirection
  walking?: boolean
  dye?: string
  size?: 'small' | 'large' | 'portrait' | 'map'
}>(), { direction: 'se', size: 'small' })
const canvas = ref<HTMLCanvasElement | null>(null)
const mounted = ref(false)
const revision = ref(0)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const art = shallowRef<Awaited<ReturnType<typeof loadAvatarArt>> | null>(null)
const partsKey = computed(() => avatarParts(props.look).join('/'))
const face = computed(() => props.look.face ?? defaultCultivationFace)
const label = computed(() => props.size === 'portrait' ? faceDescription(face.value)
  : paperDollDescription(props.look) + '，' + faceDescription(face.value))
const walk = computed(() => props.walking && props.size !== 'portrait')
function retry() { if (state.value === 'error') revision.value++ }
watch([mounted, partsKey, revision], async ([active, key], _, onCleanup) => {
  if (!active) return
  let current = true
  onCleanup(() => { current = false })
  art.value = null
  state.value = 'loading'
  try {
    const selected = await loadAvatarArt(key.split('/'))
    if (current) art.value = selected
  } catch {
    if (current) state.value = 'error'
  }
}, { flush: 'sync' })
watchPostEffect(() => {
  const selected = art.value
  const element = canvas.value
  if (!selected || !element) return
  try {
    const ctx = element.getContext('2d')
    if (!ctx) throw new Error('无法绘制人物')
    const pixels = ctx.createImageData(avatarSize * (walk.value ? 9 : 1), avatarSize)
    const colors = avatarColors(selected.colors, face.value.skin, props.look.robe ? props.dye : undefined)
    paintAvatarRow(pixels, selected.layers, colors, props.direction)
    ctx.putImageData(pixels, 0, 0)
    state.value = 'ready'
  } catch {
    state.value = 'error'
  }
})
watch(() => props.direction, () => { if (props.size === 'map') retry() })
onMounted(() => { mounted.value = true; window.addEventListener('online', retry) })
onBeforeUnmount(() => window.removeEventListener('online', retry))
</script>
<template>
  <span class="cult-avatar" :class="'avatar-' + size" :data-state="state" :data-direction="direction"
    :data-walking="String(!!walk)">
    <span class="avatar-crop" role="img" :aria-label="label">
      <canvas ref="canvas" :width="avatarSize * (walk ? 9 : 1)" :height="avatarSize" aria-hidden="true"></canvas>
    </span>
    <span v-if="state !== 'ready' && size !== 'map'" class="avatar-status">
      <template v-if="state === 'loading'">正在绘制…</template>
      <button v-else type="button" @click="retry">重载形象</button>
    </span>
  </span>
</template>
<style scoped>
.cult-avatar { display: inline-block; position: relative; flex: none; width: 64px; height: 64px; vertical-align: middle; }
.avatar-map { width: 100%; height: 100%; }
.avatar-large { width: 256px; height: 256px; max-width: 100%; }
.avatar-portrait { width: 112px; height: 112px; }
.avatar-crop { display: block; position: relative; overflow: hidden; width: 100%; height: 100%; }
.cult-avatar canvas { display: block; position: absolute; inset: 0 auto auto 0; width: 100%; height: 100%; max-width: none; image-rendering: pixelated; }
.avatar-portrait canvas { width: 200%; height: 200%; left: -56.25%; top: -31.25%; }
.cult-avatar[data-walking=true] canvas { width: 900%; }
.cult-avatar:not([data-state=ready]) canvas { visibility: hidden; }
.avatar-status { position: absolute; inset: 0; display: grid; place-content: center; color: inherit; font-size: .8rem; }
@media (prefers-reduced-motion: no-preference) {
  .cult-avatar[data-state=ready][data-walking=true] canvas { animation: cult-stride .8s steps(8, end) infinite; }
}
@keyframes cult-stride { from { transform: translateX(-11.111111%); } to { transform: translateX(-100%); } }
@media (max-width: 520px) {
  .avatar-large { width: 192px; height: 192px; }
}
</style>
