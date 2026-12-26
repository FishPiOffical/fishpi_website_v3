<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import type { TrailStory } from '@/api/v3-town-trail'
import FarmArt from '@/components/farm/FarmArt.vue'
import PondArt from './PondArt.vue'

defineProps<{ story: TrailStory }>()
</script>

<template>
  <FarmArt v-if="story === 'basket'" name="harvest" />
  <PondArt v-else-if="story === 'letter'" name="letter" />
  <img v-else :src="townImage('pets/weapons/leaf.png')" width="128" height="128" alt="" draggable="false">
</template>
