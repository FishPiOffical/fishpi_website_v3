<script setup lang="ts">
import { computed } from 'vue'
import { pillArt } from './itemArt'
const props = defineProps<{ pill: string; grade?: number }>()
const src = computed(() => pillArt(props.pill))
const quality = computed(() => [0, 1, 2, 3, 4].includes(props.grade ?? -1) ? props.grade : undefined)
</script>
<template>
  <span v-if="src" aria-hidden="true" class="pill-icon" :data-grade="quality">
    <img :src="src" alt="" width="56" height="56" loading="lazy" decoding="async">
  </span>
</template>
<style scoped>
.pill-icon {
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  box-sizing: border-box;
  inline-size: var(--pill-size, 2.5rem);
  aspect-ratio: 1;
}
.pill-icon img { display: block; position: relative; inline-size: 100%; block-size: 100%; object-fit: contain; }
.pill-icon[data-grade] img { inline-size: 74%; block-size: 74%; }
.pill-icon[data-grade="0"] { --glow: #92a6ba; }
.pill-icon[data-grade="1"] { --glow: #27af83; }
.pill-icon[data-grade="2"] { --glow: #ad72e5; }
.pill-icon[data-grade="3"] { --glow: #ecab30; }
.pill-icon[data-grade="4"] { --glow: #d94d48; }
.pill-icon[data-grade="4"]::after { content: ''; position: absolute; inset: 9%; border: 1px solid #f2c674; border-radius: 50%; pointer-events: none; }
.pill-icon[data-grade]::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle closest-side, transparent 53%, var(--glow) 72%, transparent 100%);
}
</style>
