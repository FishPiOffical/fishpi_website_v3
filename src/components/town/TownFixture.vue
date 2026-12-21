<script setup lang="ts">
import type { LampColor } from '@/api/v3-town-pond'
defineProps<{ name: LampColor | 'soil' | 'wet' }>()
</script>

<template>
  <span class="town-fixture" :class="'fixture-' + name" aria-hidden="true"></span>
</template>

<style scoped>
.town-fixture {
  display: block; width: 100%; aspect-ratio: 1; pointer-events: none;
  background: url(/images/town/fixtures.webp) no-repeat 0 0 / 200% 200%;
}
.fixture-wet { background-position: 100% 0; }
.fixture-moon { background-position: 0 100%; filter: drop-shadow(0 1px 9px #9df5ff); }
.fixture-sun { background-position: 100% 100%; filter: drop-shadow(0 1px 9px #ffae33); }
</style>
