<script setup lang="ts">
import { computed } from 'vue'
import { guestIds } from '@/api/v3-town-harvest'
import type { HostGroup, HostPage } from '@/api/v3-town-host'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import { guests } from '../harvest/menu'
import HostDish from './HostDish.vue'
import { invitations } from './banquet'

const props = defineProps<{ group: HostGroup; page?: HostPage }>()
const guest = computed(() => props.page?.guest ?? (props.group === 'street' ? undefined : props.group))
</script>

<template>
  <div class="host-backdrop">
    <div class="host-stall" :class="{ evening: page }" aria-hidden="true">
      <div class="inscription">
        <span>{{ page ? '归' : '请' }}</span>{{ invitations[group].name }}
      </div>
      <HostDish :name="page?.dish ?? 'cake'" class="display-dish" />
      <div v-if="!guest" class="company">
        <HarvestGuest v-for="person in guestIds" :key="person" :name="person" />
      </div>
      <HarvestGuest v-else :key="guest" class="solo" :name="guest" />
    </div>
    <div class="host-caption">
      <span v-if="page">{{ guests[page.guest].name }}的回访</span>
      <span v-else>{{ invitations[group].host }}的请帖</span>
      <small>{{ page ? page.day : '第三年 · 秋' }}</small>
    </div>
  </div>
</template>

<style scoped>
.host-stall {
  position: relative; isolation: isolate; container-type: inline-size; width: 100%; aspect-ratio: 3/2;
  overflow: hidden; background: #bb6436 url('/images/town/harvest/dusk.webp') center / cover no-repeat;
}
.host-stall.evening { background-image: url('/images/town/harvest/night.webp'); background-color: #172d3d; }
.inscription {
  position: absolute; left: 6%; top: 5%; padding: .27em .72em .27em .34em; display: flex; gap: .4em;
  align-items: center; color: #ffedb1; font: 900 clamp(14px, 3.1cqw, 27px)/1.3 var(--town-title);
  letter-spacing: .07em; background: #442419; border: 1px solid #ffc276; border-radius: 6px;
  box-shadow: inset 0 0 0 2px #56351f, inset 0 0 0 3px #d29447, 0 3px 5px #46240555;
}
.inscription span { color: #fff8e5; font-size: .76em; padding: .09em .23em; background: #b33c25; border-radius: 3px; }
.host-stall .display-dish {
  width: 14%; position: absolute; left: 29%; bottom: 40%; filter: drop-shadow(0 4px 3px #64301170);
}
.host-stall .solo, .company .harvest-guest {
  position: absolute; width: 22%; bottom: 10%; right: 12%; filter: drop-shadow(1px 4px 2px #4223116b);
}
.company .harvest-guest { width: 17%; }
.company .herb { right: 16%; bottom: 22%; }
.company .post { right: 2%; bottom: 11%; }
.company .boat { right: 28%; bottom: 7%; }
@media (prefers-reduced-motion: no-preference) {
  .host-stall .solo { animation: host-arrival .28s ease-out; }
  @keyframes host-arrival { from { transform: translateX(14px); opacity: .5; } }
}
</style>
