<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { pondChapter } from './pond/pond'
import { townStop } from '@/api/v3-town'
import { panelName, townTrail, type TownPanel } from './town'

const props = defineProps<{ page?: TownPanel }>()
const route = useRoute()
const back = computed(() => route.query.from === 'town')
const target = computed(() => {
  if (!back.value) return '/town'
  const page = panelName(route.query.back ?? props.page)
  if (page === 'pond') return { path: '/town', query: { page, tab: pondChapter(route.query.pondTab) } }
  if (page === 'harvest' && route.query.harvestTab === 'tables') return { path: '/town', query: { page, tab: 'tables' } }
  if (page === 'walk') return { path: '/town', query: { page, stop: townStop(route.query.stop) } }
  if (page === 'home') return '/town'
  return { path: '/town', query: { page, trail: townTrail(route.query.trail) } }
})
</script>

<template>
  <RouterLink :to="target"><slot />{{ back ? '回小镇' : '摸鱼小镇' }}</RouterLink>
</template>
