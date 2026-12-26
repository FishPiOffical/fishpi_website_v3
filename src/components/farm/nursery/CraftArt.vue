<script setup lang="ts">
import type { Material } from '@/api/v3-farm-nursery'
import FarmArt from '../FarmArt.vue'
import { crafts } from './nursery'
defineProps<{ crop: Material }>()
</script>

<template>
  <span class="craft-art" :class="crop" role="img" :aria-label="crafts[crop]">
    <svg viewBox="0 0 80 80" aria-hidden="true" stroke-width="2" stroke-linejoin="round">
      <g v-if="crop === 'berry'" stroke="#a65243">
        <ellipse cx="40" cy="61" rx="33" ry="10" fill="#91cbb0" />
        <path d="M14 34H66V57Q40 71 14 57Z" fill="#e5ad6f" />
        <path d="M14 42Q40 53 66 42V51Q40 61 14 51Z" fill="#ffd7d8" />
        <path d="M14 32C14 19 66 19 66 32V44Q60 51 56 42Q47 48 40 43Q30 52 25 43Q14 48 14 40Z" fill="#fff9db" />
      </g>
      <g v-else-if="crop === 'lettuce'" stroke="#994f1a">
        <path d="M15 47C15 0 65 0 65 47" fill="none" stroke-width="6" />
        <path d="M8 38H72L62 66Q40 74 18 66Z" fill="#d88a3a" />
        <path d="M11 46H69M15 54H65M19 62H61M23 44L28 64M40 44V66M57 44L52 64" stroke="#ffe894" />
        <rect x="6" y="36" width="68" height="9" rx="4" fill="#ffc359" />
      </g>
      <g v-else stroke="#4c6b2d">
        <circle cx="40" cy="40" r="27" stroke-width="8" fill="none" />
        <path v-for="n in 12" :key="n" d="M40 13Q45 25 56 18Q51 8 40 13Z" :transform="'rotate('+ n * 30 +' 40 40)'" fill="#a4cd4d" />
        <path d="M39 61Q30 50 23 56L26 70L39 64L53 70L57 56Q48 50 39 61Z" fill="#e57b49" stroke="#96412e" />
      </g>
    </svg>
    <FarmArt :name="crop" variant />
  </span>
</template>

<style scoped>
.craft-art { position: relative; display: inline-block; width: 60px; aspect-ratio: 1; flex: none; filter: drop-shadow(0 2px 1px #42231055); }
.craft-art svg { display: block; width: 100%; height: 100%; }
.craft-art .farm-art { width: 50%; position: absolute; top: 2%; left: 25%; }
.berry .farm-art { width: 42%; left: 29%; }
.sunflower .farm-art { width: 62%; top: 18%; left: 19%; }
</style>
