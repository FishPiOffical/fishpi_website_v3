<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Ribbon, WindowPiece } from '@/api/v3-town-window'
import { caption, ribbons } from './gallery'
import { painting } from './print'

const props = defineProps<{ piece: WindowPiece; ribbon: Ribbon }>()
const description = computed(() => caption(props.piece))
const holder = ref<HTMLElement>()
const failed = ref(false)
watch([holder, () => props.piece.id, () => props.ribbon], async ([root], _, clean) => {
  if (!root) return
  let current = true
  clean(() => { current = false })
  root.replaceChildren()
  failed.value = false
  try {
    const canvas = await painting(props.piece, props.ribbon)
    if (current) root.replaceChildren(canvas)
  } catch {
    if (current) failed.value = true
  }
}, { flush: 'post' })
</script>

<template>
  <span class="window-frame" role="img" :aria-label="description.title + '，' + description.detail + '，' + ribbons[ribbon].name + '丝带'">
    <span ref="holder"></span>
    <span v-if="failed" class="fallback">{{ description.title }}</span>
  </span>
</template>

<style scoped>
.window-frame {
  position: relative; display: block; aspect-ratio: 720 / 568; background: #f7e6bb;
  box-shadow: 0 1px 1px #522510, 0 4px 7px #42180566, 0 12px 20px #782c005c;
}
.window-frame :deep(canvas) { width: 100%; height: 100%; display: block; }
.fallback { position: absolute; inset: 0; display: grid; place-items: center; color: #603313; font-weight: bold; }
</style>
