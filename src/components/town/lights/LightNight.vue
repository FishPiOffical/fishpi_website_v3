<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watchEffect } from 'vue'
import type { LightColor, LightPattern } from '@/api/v3-pond-lights'
import type { Pond } from '@/api/v3-town-pond'
import { wharf } from '../pond/pond'
import { colors, patterns } from './lights'
import { loadNight, paintNight, skyLimit } from './night'

const props = defineProps<{ ferry: Pond['ferry']; color?: LightColor; pattern?: LightPattern; playing?: boolean }>()
const canvas = ref<HTMLCanvasElement>()
const palette = shallowRef<Awaited<ReturnType<typeof loadNight>>>()
const failed = ref(false)
const description = computed(() => '冬夜渡口，' + wharf[props.ferry.stage]
  + (!props.playing && props.ferry.thisWeek ? '，空中有' + Math.min(props.ferry.thisWeek, skyLimit) + '盏天灯' : '')
  + (props.color ? '，' + colors[props.color] + (props.pattern ? patterns[props.pattern] + '灯阵' : '灯船') : ''))
async function prepare() {
  failed.value = false
  try {
    palette.value = await loadNight()
  } catch {
    failed.value = true
  }
}
onMounted(prepare)
watchEffect(() => {
  if (!canvas.value || !palette.value) return
  paintNight(canvas.value, palette.value, props.ferry, props.color, props.pattern, props.playing)
})
</script>

<template>
  <div class="lights-night">
    <canvas ref="canvas" width="1536" height="1024" role="img" :aria-label="description" />
    <div v-if="failed" class="night-issue" role="alert">灯景没加载好。<button type="button" @click="prepare">重试</button></div>
    <slot />
  </div>
</template>

<style scoped>
.lights-night {
  position: relative; min-width: 0; display: grid; isolation: isolate; background: #102e52;
  color: #fff5d8; overflow: hidden; container-type: inline-size;
}
.lights-night::before { content: ''; display: block; width: 100%; aspect-ratio: 3 / 2; }
.lights-night canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -1; }
.night-issue { position: absolute; bottom: 0; width: 100%; text-align: center; background: #102e52e0; z-index: 3; }
.night-issue button { min-height: 40px; text-decoration: underline; }
</style>
