<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { drawScene, type Scene } from './illustrations'
const props = defineProps<{ scene: Scene; detail?: number; decorative?: boolean }>()
const canvas = ref<HTMLCanvasElement>()
const playing = ref(false),
  reduced = ref(false)
let raf = 0,
  progress = 0,
  started = 0,
  observer: ResizeObserver | undefined,
  media: MediaQueryList | undefined
const duration = 1480
function paint() {
  if (canvas.value) drawScene(canvas.value, props.scene, progress, props.detail ?? 0)
}
function stop() {
  cancelAnimationFrame(raf)
  playing.value = false
}
function frame(now: number) {
  progress = Math.max(0, Math.min(1, (now - started) / duration))
  paint()
  if (progress < 1) raf = requestAnimationFrame(frame)
  else stop()
}
function toggle() {
  if (playing.value) {
    stop()
    return
  }
  if (progress === 1) progress = 0
  started = performance.now() - duration * progress
  playing.value = true
  raf = requestAnimationFrame(frame)
}
function restart() {
  stop()
  reduced.value = !!media?.matches
  progress = reduced.value || document.hidden ? 1 : 0
  paint()
  if (progress === 0) toggle()
}
function visibility() {
  if (document.hidden) {
    stop()
    progress = 1
    paint()
  }
}
watch(() => [props.scene, props.detail], restart, { flush: 'post' })
onMounted(() => {
  media = matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener('change', restart)
  document.addEventListener('visibilitychange', visibility)
  observer = new ResizeObserver(paint)
  observer.observe(canvas.value!)
  restart()
})
onBeforeUnmount(() => {
  stop()
  media?.removeEventListener('change', restart)
  document.removeEventListener('visibilitychange', visibility)
  observer?.disconnect()
})
</script>
<template>
  <canvas ref="canvas" aria-hidden="true"></canvas>
  <button
    v-if="!reduced && !decorative"
    type="button"
    class="motion"
    :aria-label="playing ? '暂停动画' : '播放动画'"
    @click="toggle"
  >
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path v-if="playing" d="M8 5v14m8-14v14" />
      <path v-else d="M4 11a8 8 0 1 1 2 6M4 5v6h6" />
    </svg>
  </button>
</template>
<style scoped>
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.motion {
  position: absolute;
  z-index: 1;
  right: 18px;
  top: 16px;
  display: grid;
  place-items: center;
  background: #ffffff65;
  border-radius: 50%;
  border: 1px solid currentColor;
  width: 32px;
  height: 32px;
  color: inherit;
  cursor: pointer;
}
.motion:hover {
  background: #ffffff36;
}
</style>
