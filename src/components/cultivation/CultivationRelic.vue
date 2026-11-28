<script setup lang="ts">
import { computed } from 'vue'
import { relicArt } from './itemArt'

const props = defineProps<{ relic?: string }>()
const art = computed(() => relicArt(props.relic))
</script>
<template>
  <img v-if="art" class="cult-relic" :src="art.src" :alt="'本命法宝 · ' + art.name" :data-relic="relic"
    width="80" height="80" decoding="async" draggable="false">
</template>
<style scoped>
.cult-relic { position: absolute; inset-block-start: var(--relic-y, 50%); inset-inline-start: var(--relic-x, 66%);
  width: var(--relic-size, 21%); height: auto; aspect-ratio: 1; object-fit: contain; pointer-events: none;
  filter: drop-shadow(0 1px 1px #41534266); }
</style>
