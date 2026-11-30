<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed } from 'vue'

const props = defineProps<{
  kind: 'herb' | 'beast' | 'catalyst' | 'stones' | 'food' | 'legacy' | 'dew' | 'grit' | 'marrow'
  realm?: number
  grade?: number
}>()

const image = computed(() => {
  const { kind, realm, grade } = props
  if (kind === 'herb' || kind === 'beast') {
    return realm !== undefined && Number.isInteger(realm) && realm >= 0 && realm < 9 ? kind + '-' + realm : undefined
  }
  if (kind === 'catalyst') {
    return grade !== undefined && Number.isInteger(grade) && grade >= 0 && grade < 4 ? kind + '-' + grade : undefined
  }
  if (kind === 'stones' || kind === 'food' || kind === 'legacy' || kind === 'dew' || kind === 'grit' || kind === 'marrow') return kind
})
</script>
<template>
  <img v-if="image" class="material-icon" :src="cultivationImage('materials/' + image + '.webp')"
    width="40" height="40" loading="lazy" decoding="async" alt="">
</template>
<style scoped>
.material-icon { width: var(--material-size, 1.55rem); height: var(--material-size, 1.55rem); flex: none; object-fit: contain; vertical-align: middle; }
</style>
