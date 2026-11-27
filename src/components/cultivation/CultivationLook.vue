<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
const props = defineProps<{ catalog: CultivationCatalog; outfit: string; dye: string }>()
const name = (id: string) => props.catalog.gear.items.find(item => item.id === id)?.name
const palette: Record<string,string> = { 'leaf-dye': '#588260', 'rose-dye': '#aa5156', 'mist-dye': '#87a9a2', 'ember-dye': '#bb873e' }
const hue = computed(() => palette[props.dye] ?? (props.outfit === 'fisher' ? '#8a7759' : '#6c8295'))
</script>
<template>
  <span class="cult-look"><i aria-hidden="true" :style="{ backgroundColor: hue }"></i>
    {{ name(outfit) || '素色道袍' }} · {{ name(dye) || '原色' }}
  </span>
</template>
