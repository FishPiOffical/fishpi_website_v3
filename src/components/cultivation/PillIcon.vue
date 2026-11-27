<script setup lang="ts">
import { computed } from 'vue'
import { pillArt } from './itemArt'
const props = defineProps<{ pill: string; grade: number }>()
const src = computed(() => pillArt(props.pill))
</script>
<template>
  <span v-if="src" aria-hidden="true" class="pill-icon" :data-grade="grade">
    <img :src="src" alt="" width="56" height="56" loading="lazy" decoding="async">
  </span>
</template>
<style scoped>
.pill-icon {
  --rim: #82958b;
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  box-sizing: border-box;
  inline-size: var(--pill-size, 2.5rem);
  aspect-ratio: 1;
  border: 1px solid var(--rim);
  border-radius: 30% 12% 30% 12%;
  background: radial-gradient(ellipse at center, #fffae9 0%, #e5e7d9 100%);
}
.pill-icon img { inline-size: 86%; block-size: 86%; object-fit: contain; }
.pill-icon[data-grade="1"] { --rim: #448d7d; box-shadow: inset 0 0 0 2px #bdd6c3; }
.pill-icon[data-grade="2"] { --rim: #8a709d; border: 3px double var(--rim); }
.pill-icon[data-grade="3"] { --rim: #9d752e; border: 3px double var(--rim); box-shadow: inset 0 0 0 1px #e9cc89; background: radial-gradient(ellipse at center, #fff9e3, #ead4a0); }
/* 中心留给药丸，九切片只绘制边角。底层边线在图片加载前也能区分品质。 */
.pill-icon::after {
  content: '';
  position: absolute;
  pointer-events: none;
  inset: -1px;
  border: 5px solid transparent;
  border-image: var(--grade-art) 18% / 5px / 0 stretch;
}
.pill-icon[data-grade="0"] { --grade-art: url('/images/cultivation/grade-0.webp'); }
.pill-icon[data-grade="1"] { --grade-art: url('/images/cultivation/grade-1.webp'); }
.pill-icon[data-grade="2"] { --grade-art: url('/images/cultivation/grade-2.webp'); }
.pill-icon[data-grade="3"] { --grade-art: url('/images/cultivation/grade-3.webp'); }
</style>
