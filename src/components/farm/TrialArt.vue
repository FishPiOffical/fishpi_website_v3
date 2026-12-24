<script setup lang="ts">
import { computed } from 'vue'
import { rotationIds, type TrialId } from '@/api/v3-farm-trial'

const props = defineProps<{ recipe: TrialId; kind: 'crop' | 'dish' | 'guest' | 'visitor' }>()
const position = computed(() => {
  const index = rotationIds.findIndex(id => id === props.recipe)
  if (index < 0) return
  const col = index % 4, row = Math.floor(index / 4)
  // 头像取同一位常客全身像的上半身，使手记与摊前共用一张图。
  if (props.kind === 'guest') return { backgroundPosition: (col * 31.25 + 3.125) + '% ' + (row * 187.5 / 6.5) + '%' }
  return { backgroundPosition: (col * 100 / 3) + '% ' + (row * 100 / 3) + '%' }
})
</script>

<template>
  <span aria-hidden="true" class="trial-art" :class="[kind, position ? 'rotation-art' : recipe]" :style="position" />
</template>

<style scoped>
.trial-art {
  display: inline-block; aspect-ratio: 1; flex: none; background-repeat: no-repeat;
  background-image: url('/images/farm/heirlooms.webp'); background-size: 300% 200%;
}
.dish { background-position-x: 50%; }
.guest { background-position-x: 100%; }
.tomato { background-position-y: 100%; }
.visitor { aspect-ratio: 1/2; background-image: url('/images/town/harvest/regulars.webp'); background-size: 200% 100%; }
.visitor.tomato { background-position: 100% 0; }
.rotation-art { background-size: 400% 400%; }
.rotation-art.crop { background-image: url('/images/farm/rotation-crops.webp'); }
.rotation-art.dish { background-image: url('/images/town/harvest/rotation-dishes.webp'); }
.rotation-art:is(.visitor, .guest) { background-image: url('/images/town/harvest/rotation-visitors.webp'); }
.rotation-art.visitor { aspect-ratio: 2/3; }
.rotation-art.guest { background-size: 500% 750%; border-radius: 0 0 50% 50% / 0 0 22% 22%; }
</style>
