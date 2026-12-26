<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GuideMark } from '@/api/v3-town-guide'
import type { ValleyRoute } from '@/api/v3-town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { cultivationImage } from '@/utils/cultivationImages'
import { routes } from '../town'
import { details } from './itinerary'

const props = defineProps<{ page: ValleyRoute; mark?: GuideMark; unavailable?: string }>()
const file = computed(() => 'page-0-' + props.page + '.webp')
const local = computed(() => '/images/cultivation/' + file.value)
const url = computed(() => cultivationImage(file.value))
const crop = computed(() => props.mark == null ? undefined : details[props.page][props.mark])
const focus = computed(() => crop.value && crop.value.x + '% ' + crop.value.y + '%')
const attempt = ref(0)
const ready = ref(false)
const description = computed(() => attempt.value === 2 && props.unavailable
  ? props.unavailable : crop.value?.name ?? routes[props.page].name + '画页')
watch(file, () => { attempt.value = 0; ready.value = false })
function fallback() {
  ready.value = false
  attempt.value = attempt.value || url.value === local.value ? 2 : 1
}
</script>

<template>
  <span class="guide-picture" role="img" :aria-label="description">
    <template v-if="attempt < 2">
      <img :key="file + attempt" :src="attempt ? local : url" alt="" width="840" height="456"
        :style="focus && { transformOrigin: focus, objectPosition: focus, transform: 'scale(3.5)' }"
        @load="ready = true" @error="fallback">
      <slot v-if="ready" />
    </template>
    <span v-else class="guide-no-art"><PetIcon name="course" />{{ unavailable }}</span>
  </span>
</template>

<style scoped>
.guide-picture {
  position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 840 / 456;
  background: var(--town-tint); color: var(--town-green);
}
.guide-picture img { display: block; width: 100%; height: 100%; }
.guide-no-art {
  position: absolute; inset: 0; display: flex; flex-direction: column; gap: 6px;
  align-items: center; justify-content: center; text-align: center; font-size: 13px;
}
.guide-no-art svg { width: 20px; height: 20px; }
</style>
