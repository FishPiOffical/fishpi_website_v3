<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Town } from '@/api/v3-town'
import { remaining, stage } from '@/components/farm/farm'
import FarmArt from '@/components/farm/FarmArt.vue'
import TownFixture from './TownFixture.vue'

const props = defineProps<{ farm: NonNullable<Town['farm']>; now: number; selected?: number }>()
const beds = computed(() => props.farm.preview?.map((bed, i) => {
  const crop = props.farm.goods.find(g => g.id === bed?.crop)
  const marked = props.farm.trial?.plot === i + 1
  const label = '第 ' + (i + 1) + ' 块地，' + (marked ? '试验田，' : '') + (crop && bed ? crop.name + '，' + remaining(bed.readyAt - props.now) : '空地')
  return { id: i + 1, bed, marked, stage: stage(bed, props.now), label }
}))
</script>

<template>
  <nav class="town-beds" aria-label="农场前三块菜畦">
    <RouterLink v-for="cell in beds" :key="cell.id" :to="{ path: '/farm', query: { from: 'town', plot: cell.id } }"
      :title="cell.label" :aria-label="'照料' + cell.label" :aria-current="selected === cell.id ? 'true' : undefined" :class="[cell.stage, { marked: cell.marked }]">
      <TownFixture :name="cell.bed?.watered ? 'wet' : 'soil'" />
      <FarmArt v-if="cell.bed" :name="cell.bed.crop" :variant="!!cell.bed.strain && cell.bed.strain !== 'trial'" />
      <span aria-hidden="true">{{ cell.id }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.town-beds {
  display: flex; position: absolute; bottom: 35%; left: 6.5%; width: clamp(132px, 30cqw, 265px);
  filter: drop-shadow(0 4px 2px #32170166);
}
.town-beds a {
  position: relative; display: flex; align-items: end; width: calc(100% / 3); aspect-ratio: 1;
  border-radius: 10px; text-decoration: none;
}
.town-beds .marked::after {
  content: '试'; position: absolute; top: 27%; right: 0; background: #19674d; color: #fff6d3;
  font-size: clamp(10px,1.35cqw,13px); font-weight: 800; line-height: 1.4; padding: 0 .2em;
  border: 1px solid #ffdc90; border-radius: 4px; transform: rotate(7deg); box-shadow: 0 2px #945721;
}
.town-beds a:hover { filter: brightness(1.14); }
.town-beds a[aria-current] { translate: 0 -5%; filter: drop-shadow(0 0 3px #fff3ae) brightness(1.08); }
.town-beds a[aria-current] span:last-child { background: #165845; color: white; border-radius: 50%; width: 1.6em; text-align: center; outline: 2px solid #fff1bb; }
.town-fixture { position: absolute; bottom: -17%; }
.farm-art {
  position: absolute; left: 50%; bottom: 36%; width: 65%; translate: -50%;
  filter: drop-shadow(0 2px 2px #4b25067d);
}
.seed .farm-art { width: 30%; }
.sprout .farm-art { width: 42%; }
.growing .farm-art { width: 52%; }
.ripe .farm-art { filter: drop-shadow(0 0 4px #ffe57d); }
a span:last-child {
  position: absolute; bottom: 11%; left: 50%; translate: -50% 30%;
  color: #fff0cf; font-size: clamp(11px, 1.45cqw, 14px); font-weight: 800; text-shadow: 0 1px 2px #331307;
}
.ripe span:last-child {
  background: #ffe890; color: #6d3b13; border-radius: 50%; text-shadow: none;
  line-height: 1.45; width: 1.45em; text-align: center; box-shadow: 0 1px 3px #3c200699;
}
@media (max-width: 640px) {
  .town-beds { left: 3%; width: max(132px, 35cqw); bottom: 44%; }
}
</style>
