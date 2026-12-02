<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import type { CultivationFace } from '@/api/v3-cultivation'
import { preparePortraitHead, type PortraitHeadVariant } from './portraitHeadArt'

const props = defineProps<{ variant: PortraitHeadVariant; face: CultivationFace; compact?: boolean }>()
const collar = ref<HTMLCanvasElement>()
const canvas = ref<HTMLCanvasElement>()
const state = ref<'loading' | 'ready' | 'error'>('loading')
const retry = ref(0)
let stop: (() => void) | undefined
const retryFailed = () => { if (state.value === 'error') retry.value++ }

onMounted(() => {
  window.addEventListener('online', retryFailed)
  stop = watch(() => [props.variant, { ...props.face }, retry.value, props.compact] as const, async ([variant, face], _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    state.value = 'loading'
    try {
      const render = await preparePortraitHead(variant, face)
      const c = canvas.value?.getContext('2d')
      const neck = collar.value?.getContext('2d')
      if (!current || !c || !neck) return
      render(c, neck)
      state.value = 'ready'
    } catch {
      if (current) state.value = 'error'
    }
  }, { immediate: true, flush: 'post' })
})
onBeforeUnmount(() => {
  stop?.()
  if (typeof window !== 'undefined') window.removeEventListener('online', retryFailed)
})
</script>

<template>
  <canvas ref="collar" class="portrait-head portrait-neck" :width="compact ? 157 : 627" :height="compact ? 42 : 168" aria-hidden="true" :data-state="state" />
  <canvas ref="canvas" class="portrait-head" :width="compact ? 230 : 920" :height="compact ? 225 : 900" aria-hidden="true" :data-state="state" />
  <span v-if="state === 'error'" class="portrait-head-error" role="status">脸部图片未加载</span>
</template>

<style scoped>
.portrait-head {
  position: absolute;
  left: 31.96875%;
  top: .2387%;
  width: 32.34375%;
  height: 21.09375%;
  pointer-events: none;
}
.portrait-neck { z-index: -1; left: 40.83333%; top: 14.44184%; width: 22.04297%; height: 3.9375%; }
.portrait-head-error {
  position: absolute; top: 5%; left: 50%; transform: translateX(-50%); white-space: nowrap;
  padding: .2em .45em; color: var(--cult-ink); background: var(--cult-paper); font-size: 24px;
}
.portrait-head:not([data-state='ready']) { visibility: hidden; }
</style>
