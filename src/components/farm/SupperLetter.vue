<script setup lang="ts">
import type { SupperMenu, SupperRoute } from '@/api/v3-farm-mix'
import { reply, stalls } from './supper'
import SupperArt from './SupperArt.vue'

defineProps<{ route: SupperRoute; menu: SupperMenu }>()
</script>

<template>
  <section class="supper-letter" aria-label="老客人的回信">
    <SupperArt :route="route" />
    <span class="town-kicker">{{ stalls[route].guest }}的回信</span>
    <h3>{{ stalls[route].name }}</h3>
    <p>{{ reply(route, menu) }}</p>
    <slot />
  </section>
</template>

<style scoped>
.supper-letter {
  background: var(--town-plain); border: 1px solid var(--town-line); padding: 14px; border-radius: 6px;
  box-shadow: 0 3px 0 var(--town-line);
}
.supper-letter h3 { margin-block: 2px 9px; }
.supper-letter p { line-height: 1.85; margin-bottom: 8px; }
.supper-letter .supper-art { width: min(37%, 100px); float: right; margin: -4px -4px 0 7px; }
</style>
