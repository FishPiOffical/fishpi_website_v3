<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

const props = defineProps<{ route: 'foot' | 'pet' | 'cart' }>()
const page = useRoute()
const destination = computed(() => {
  const { region, route: requested } = page.query ?? {}
  const trip = requested === 'foot' || requested === 'pet' || requested === 'cart' ? requested : props.route
  return { path: '/cultivation', query: {
    tab: 'station', route: trip,
    ...(typeof region === 'string' && /^[0-8]$/.test(region) ? { region } : {}),
  } }
})
</script>
<template>
  <RouterLink :to="destination"><slot /></RouterLink>
</template>
