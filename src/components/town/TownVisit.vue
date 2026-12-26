<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import { computed, ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { cultivationImage } from '@/utils/cultivationImages'
import { gameScene } from '@/utils/parkGameArt'
import { petPortrait } from '@/components/pets/animations'
import PetIcon from '@/components/pets/PetIcon.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import TownSection from './TownSection.vue'
import { destinations, type Destination } from './useTownVisits'

defineProps<{ room: Destination; backLabel: string; standalone: RouteLocationRaw }>()
const emit = defineEmits<{ enter: [room: Destination]; back: []; follow: [event: MouseEvent] }>()
const rooms = {
  farm: () => import('@/views/FarmView.vue'),
  pets: () => import('@/views/PetsView.vue'),
  cultivation: () => import('@/views/CultivationView.vue'),
  parking: () => import('@/views/ParkingView.vue'),
  partners: () => import('@/views/PartnersView.vue'),
  garden: () => import('@/views/GardenView.vue'),
}
const pictures = {
  pets: petPortrait('hexiaotun'), cultivation: cultivationImage('flower-0.webp'),
  parking: townImage('town/car.webp'), partners: gameScene('clear-cup'),
  garden: cultivationImage('materials/catalyst-1.webp'),
}
const page = ref<{ canRecoverOffline?: boolean }>()
defineExpose({ canRecoverOffline: computed(() => !!page.value?.canRecoverOffline) })
</script>

<template>
  <nav class="town-play visit-nav" aria-label="小镇玩法切换">
    <button type="button" class="visit-back" :aria-label="backLabel" @click="emit('back')">
      <PetIcon name="chevron" /><span>{{ backLabel }}</span>
    </button>
    <div class="destinations">
      <button v-for="(label, key) in destinations" :key="key" type="button" :aria-pressed="room === key"
        @click="room !== key && emit('enter', key)">
        <FarmArt v-if="key === 'farm'" name="harvest" />
        <img v-else :src="pictures[key]" width="28" height="28" alt="" />
        {{ label }}
      </button>
    </div>
    <RouterLink :to="standalone" target="_blank" rel="noopener" class="visit-pop"
      :title="'独立打开' + destinations[room]" :aria-label="'独立打开' + destinations[room]">
      <span>独立打开</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 4h6v6m-9 3 9-9m-11 1H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4"/>
      </svg>
    </RouterLink>
  </nav>
  <div :key="room" class="visit-body" :style="{ '--art-pet-yard': 'url(' + gameScene('yard') + ')' }" @click.capture="emit('follow', $event)">
    <TownSection :load="rooms[room]" :label="destinations[room]" v-slot="{ content }">
      <component :is="content" ref="page" in-town />
    </TownSection>
  </div>
</template>

<style src="@/components/cultivation/paper.css"></style>
<style src="./visit.css"></style>
<style scoped>
.visit-nav {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin-bottom: 12px; padding: 5px 9px;
  border: 1px solid var(--town-line); border-radius: 16px; background: var(--town-paper);
  box-shadow: 0 2px 5px #5642190a;
}
.visit-nav :is(a,button) {
  display: flex; align-items: center; justify-content: center; flex: none; gap: 5px;
  min-height: 40px; padding: 0 10px; border-radius: 11px;
  font-weight: 700; line-height: 1.2; white-space: nowrap; text-decoration: none;
}
.visit-nav :is(a,button):hover { color: var(--town-green); background: var(--town-tint); }
.visit-nav :is(.visit-back,.visit-pop) { color: var(--town-green); }
.visit-nav .visit-pop { font-size: 13px; color: var(--town-muted); }
.visit-nav svg { width: 17px; height: 17px; }
.visit-back svg { rotate: 180deg; }
.destinations { display: flex; gap: clamp(3px, 1vw, 14px); }
.destinations button[aria-pressed="true"] { background: var(--town-green); color: var(--town-plain); }
.destinations :is(img,.farm-art) { width: 28px; height: 28px; object-fit: contain; flex: none; }
@media (min-height: 540px) {
  .visit-nav { position: sticky; top: calc(var(--fp-nav-h, 64px) + 4px); z-index: 12; }
  /* 游戏内的锚点一直以站点导航高度为基准，给切换栏也留出位置。 */
  .visit-body { --fp-nav-h: var(--town-nav-offset); }
  .visit-body :deep(:focus-visible) { scroll-margin-top: calc(var(--fp-nav-h) + 8px); }
}
@media (max-width: 960px) {
  .visit-nav { padding-inline: 4px; gap: 3px; }
  .visit-nav :is(a,button) { gap: 4px; padding-inline: 7px; }
  .visit-nav .visit-pop { min-width: 40px; }
  .visit-nav .visit-pop span { display: none; }
  .destinations { gap: 3px; }
}
@media (max-width: 740px) {
  .visit-nav { padding: 3px; border-radius: 14px; margin-bottom: 8px; }
  .visit-nav :is(a,button) { min-width: 0; padding: 0; min-height: 46px; }
  .visit-nav :is(.visit-back,.visit-pop) { width: 10%; min-width: 35px; max-width: 44px; }
  .visit-back span { display: none; }
  .destinations { flex: 1; gap: 1px; }
  .destinations button { flex: 1; flex-direction: column; font-size: 12px; gap: 1px; border-radius: 9px; }
  .destinations :is(img,.farm-art) { width: 23px; height: 23px; }
}
</style>
