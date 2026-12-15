<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { LimitedProductId } from '@/api/v3-limited-shop'
import { useWorkModeStore } from '@/stores/workMode'

const props = defineProps<{ productId: LimitedProductId; animated?: boolean; small?: boolean }>()
const assets = {
  'night-voyage': { still: 'a-night-voyage.webp', light: 'a-spark.svg', small: 'a-small.webp' },
  aquarium: { still: 'b-aquarium.webp', video: 'b-aquarium.mp4' },
  moonrise: { still: 'c-moonrise.webp', light: 'c-light.svg', small: 'c-small.webp' },
  lighthouse: { still: 'd-lighthouse.webp', video: 'd-lighthouse.mp4' },
} as const
const base = '/images/limited/'
const asset = computed(() => assets[props.productId])
const still = computed(() => base + (props.small && 'small' in asset.value ? asset.value.small : asset.value.still))
const work = useWorkModeStore()
const host = ref<HTMLElement>()
const video = ref<HTMLVideoElement>()
const visible = ref(false)
const allowed = ref(false)
const playing = ref(false)
const loaded = ref(false)
const failed = ref(false)
const motionFailed = ref(false)
const motionAllowed = computed(() => visible.value && allowed.value && !work.active && !props.small && !failed.value && !motionFailed.value)
const animate = computed(() => motionAllowed.value && props.animated)
defineExpose({ motionAllowed })
const wide = computed(() => 'video' in asset.value)
type Network = EventTarget & { saveData?: boolean; effectiveType?: string }
let observer: IntersectionObserver | undefined
let motion: MediaQueryList | undefined
let connection: Network | undefined

function sync() {
  allowed.value = !document.hidden && !motion?.matches && !connection?.saveData
    && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
}

onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  connection = (navigator as Navigator & { connection?: Network }).connection
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  connection?.addEventListener?.('change', sync)
  sync()
  if (typeof IntersectionObserver !== 'undefined' && host.value) {
    observer = new IntersectionObserver(entries => { visible.value = entries.some(item => item.isIntersecting) })
    observer.observe(host.value)
  }
})

watch(still, () => {
  loaded.value = playing.value = failed.value = motionFailed.value = false
}, { flush: 'sync' })

// 首次可见时才请求动效。移出视口只暂停，回来继续用原视频节点。
watch([animate, video, asset], ([active, player, item]) => {
  if (!player || !('video' in item)) return
  if (!active) {
    player.pause()
    return
  }
  if (!player.hasAttribute('src')) player.src = base + item.video
  player.muted = true
  void player.play().catch(() => {
    if (video.value === player && animate.value && player.paused) motionFailed.value = true
  })
}, { flush: 'post' })

onBeforeUnmount(() => {
  observer?.disconnect()
  document.removeEventListener('visibilitychange', sync)
  motion?.removeEventListener('change', sync)
  connection?.removeEventListener?.('change', sync)
  video.value?.pause()
})
</script>

<template>
  <span ref="host" class="limited-art" :class="{ wide, frame: productId === 'night-voyage' }">
    <img :key="still" class="art-still" :src="still" alt="" loading="lazy" decoding="async"
      @load="loaded = true" @error="failed = true" :hidden="failed" />
    <video v-if="wide" :key="productId" ref="video" :class="{ playing: playing && animate }"
      loop muted playsinline preload="none" aria-hidden="true" @playing="playing = true" @error="motionFailed = true" />
    <img v-else-if="animate && loaded && 'light' in asset" class="art-light" :src="base + asset.light" alt="" @error="motionFailed = true" />
    <span v-if="$slots.default" class="art-slot"><slot /></span>
    <span v-if="failed && !small" class="unavailable">暂时无法显示外观</span>
  </span>
</template>

<style scoped>
.limited-art { display:block; position:relative; isolation:isolate; width:100%; aspect-ratio:1; }
.wide { aspect-ratio:600/264; background:#0b2037; overflow:hidden; }
.art-still, .art-light, video, .art-slot { width:100%; height:100%; position:absolute; inset:0; object-fit:contain; }
.art-still, .art-light, video { pointer-events:none; }
.frame .art-slot { inset:15.1%; width:auto; height:auto; overflow:hidden; border-radius:50%; z-index:-1; }
.frame .art-slot :slotted(img) { width:100%; height:100%; display:block; object-fit:cover; }
video { opacity:0; }
video.playing { opacity:1; }
.unavailable { position:absolute; right:6%; bottom:6%; background:#071425db; color:#fff; padding:3px 6px; border-radius:4px; font-size:12px; }
</style>
