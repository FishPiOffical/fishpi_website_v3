<script setup lang="ts">
import type { Guest } from '@/api/v3-town-harvest'
defineProps<{ name: Guest }>()
</script>

<template>
  <span class="harvest-guest" :class="name" aria-hidden="true"></span>
</template>

<style scoped>
.harvest-guest {
  display: block; aspect-ratio: 1/2; width: 100%;
  background: url('/images/town/harvest/visitors.webp') 0 0 / 300% 100% no-repeat;
}
/* 邮差伸出的手与婆婆的菜篮在图集分隔线两侧交错。 */
.boat { clip-path: polygon(0 0,100% 0,100% 25%,94% 25%,94% 41%,100% 41%,100% 100%,0 100%); }
.post { background-position: 48% 0; clip-path: polygon(0 0,100% 0,100% 100%,3% 100%,3% 40%,0 40%); }
.herb { background-position: 100% 0; }
</style>
