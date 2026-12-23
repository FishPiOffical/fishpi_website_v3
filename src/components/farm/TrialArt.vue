<script setup lang="ts">
import type { TrialCrop } from '@/api/v3-farm-trial'

defineProps<{ crop: TrialCrop; kind: 'crop' | 'dish' | 'guest' }>()
</script>

<template>
  <span aria-hidden="true" class="trial-art" :class="[crop, kind]" />
</template>

<style scoped>
.trial-art {
  display: inline-block; aspect-ratio: 1; flex: none;
  background: url('/images/farm/heirlooms.webp') no-repeat 0 0 / 300% 200%;
}
.dish { background-position-x: 50%; }
.guest { background-position-x: 100%; }
.tomato { background-position-y: 100%; }
</style>
