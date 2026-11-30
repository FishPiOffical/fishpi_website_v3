<script setup lang="ts">
import { cultivationImageCss } from '@/utils/cultivationImages'
import { computed } from 'vue'
import { pillArt } from './itemArt'
const props = defineProps<{ pill: string; grade?: number }>()
const src = computed(() => pillArt(props.pill))
const quality = computed(() => [0, 1, 2, 3, 4].includes(props.grade ?? -1) ? props.grade : undefined)
const frameUrl = computed(() => {
  if (quality.value === undefined) return undefined
  const frameGrade = quality.value === 4 ? 3 : quality.value
  return cultivationImageCss(`grade-${frameGrade}.webp`)
})
</script>
<template>
  <span v-if="src" aria-hidden="true" class="pill-icon" :data-grade="quality"
    :style="frameUrl ? { '--grade-frame': frameUrl } : undefined">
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
.pill-icon img { display: block; position: relative; z-index: 1; inline-size: 100%; block-size: 100%; object-fit: contain; }
.pill-icon[data-grade] img { inline-size: 72%; block-size: 72%; filter: drop-shadow(0 2px 3px rgba(24, 48, 41, .16)); }
.pill-icon[data-grade="0"] { --glow: #92a6ba; }
.pill-icon[data-grade="1"] { --glow: #27af83; }
.pill-icon[data-grade="2"] { --glow: #ad72e5; }
.pill-icon[data-grade="3"] { --glow: #ecab30; }
.pill-icon[data-grade="4"] { --glow: #d94d48; }
.pill-icon[data-grade]::before {
  content: '';
  position: absolute;
  inset: 6%;
  border-radius: .35rem;
  pointer-events: none;
  background: radial-gradient(circle closest-side, color-mix(in srgb, var(--glow) 34%, transparent) 18%, color-mix(in srgb, var(--glow) 18%, transparent) 64%, transparent 100%);
}
.pill-icon[data-grade]::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: var(--grade-frame) center / 100% 100% no-repeat;
}
.pill-icon[data-grade="4"]::before {
  inset: 4%;
  box-shadow: inset 0 0 0 1px #e26d5c;
  background: radial-gradient(circle closest-side, rgba(217, 77, 72, .38) 20%, rgba(236, 171, 48, .22) 70%, transparent 100%);
}
</style>
