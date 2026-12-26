<script setup lang="ts">
import { guestIds, type Guest } from '@/api/v3-town-harvest'
import type { HostDish as Meal } from '@/api/v3-town-host'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import { guests } from '../harvest/menu'
import HostDish from './HostDish.vue'
import { dishName } from './banquet'

export type Seat = { guest: Guest; dish?: Meal; position: number; hint: string }
defineProps<{
  mode: 'cook' | 'order' | 'return'; seats: Seat[]; selected?: Guest; disabled: boolean
}>()
defineEmits<{ choose: [guest: Guest] }>()
const titles = { cook: '点客人换菜', order: '依次点客人上菜', return: '点出回访的客人' }
function label(seat: Seat) {
  const place = seat.position ? '第' + seat.position + '位，' : ''
  return place + guests[seat.guest].name + '，' + seat.hint + (seat.dish ? '，' + dishName(seat.dish) : '')
}
</script>

<template>
  <div class="host-backdrop">
    <div class="host-guests" role="group" :aria-label="titles[mode]">
      <button v-for="seat in seats" :key="seat.guest" type="button" :data-guest="seat.guest"
        :disabled="disabled" :aria-pressed="mode === 'order' ? !!seat.position : selected === seat.guest"
        :aria-label="label(seat)" @click="$emit('choose', seat.guest)">
        <span class="guest-face"><HarvestGuest :name="seat.guest" /></span>
        <span class="guest-name">
          <b v-if="seat.position">{{ seat.position }}</b>{{ guests[seat.guest].short }}
        </span>
        <span v-if="seat.dish" class="plated">
          <HostDish :key="seat.dish" :name="seat.dish" />
        </span>
        <span v-else class="empty-plate"></span>
        <span class="tastes">{{ seat.dish ? dishName(seat.dish) : seat.hint }}</span>
      </button>
    </div>
    <div class="host-caption">
      <span>{{ titles[mode] }}</span>
      <small v-if="mode === 'cook'">已点 {{ seats.filter(s => s.dish).length }} / {{ guestIds.length }} 道</small>
      <small v-else-if="mode === 'order'">再点一次可撤回</small>
      <small v-else>留意出餐次序</small>
    </div>
  </div>
</template>

<style scoped>
.host-guests {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); container-type: inline-size;
  width: 100%; aspect-ratio: 3/2; padding-inline: 6%; gap: 1.5%; overflow: hidden;
  background: #7c3b1d url('/images/town/shift.webp') center / cover no-repeat;
}
.host-guests button {
  position: relative; min-width: 0; color: #572e10; touch-action: manipulation; user-select: none;
  font-size: clamp(11px, 2.4cqw, 18px);
}
.host-guests button:focus-visible { outline: 3px solid #ffefab; outline-offset: -4px; }
.guest-face {
  position: absolute; inset: 7% 0 42%; display: flex; justify-content: center;
  overflow: hidden; filter: drop-shadow(0 4px 3px #3e130766); pointer-events: none;
}
.guest-face :deep(.harvest-guest) { width: 89%; align-self: flex-start; }
.guest-name, .tastes {
  display: flex; align-items: center; justify-content: center; gap: .3em; position: absolute;
  left: 50%; transform: translateX(-50%); line-height: 1.3; font-weight: 800; white-space: nowrap;
}
.guest-name {
  bottom: 39%; padding: .36em .85em; min-width: 55%; border-radius: 8px;
  box-shadow: inset 0 0 0 2px #fffcf0, 0 2px #934719, 0 5px 7px #52281555;
  background: linear-gradient(#fffdf5, #ffeabb); border: 1px solid #975326;
}
.guest-name b {
  display: grid; place-items: center; width: 1.45em; aspect-ratio: 1; border-radius: 50%;
  color: #602e0b; background: #ffce75; line-height: 1; font-size: .94em;
}
.host-guests [aria-pressed=true] .guest-name {
  color: #fffbe8; background: #135e4b; border-color: #093e32;
  box-shadow: inset 0 0 0 1px #ffd98a, 0 2px #0f382b, 0 5px 7px #52281566;
}
.plated {
  position: absolute; top: 61%; bottom: 10%; left: 0; right: 0;
  display: flex; justify-content: center; filter: drop-shadow(0 4px 3px #50260f77);
}
.plated .host-dish { height: 100%; max-width: 100%; }
.empty-plate {
  position: absolute; bottom: 16%; left: 19%; width: 62%; aspect-ratio: 2.45;
  border-radius: 50%; border: 2px dashed #fff1bd; background: #66301044; box-shadow: 0 2px #713f1566;
}
[aria-pressed=true] .empty-plate { background: #fff5cb66; border-style: solid; }
.tastes {
  bottom: 3%; color: #fff6db; background: #603015ed; padding: .24em .7em; border-radius: 6px;
  box-shadow: inset 0 0 0 1px #f9b851; font-size: .94em;
}
@media (hover: hover) {
  .host-guests button:enabled:hover .guest-name { outline: 2px solid #fff1bb; }
}
@media (prefers-reduced-motion: no-preference) {
  .plated .host-dish { animation: host-plate .2s ease-out; }
  @keyframes host-plate { from { transform: translateY(-9px) scale(.9); opacity: .6; } }
  .guest-face :deep(.harvest-guest) { transition: transform .2s; transform-origin: 50% 100%; }
  [aria-pressed=true] .guest-face :deep(.harvest-guest) { transform: translateY(-2%); }
}
@container (max-width: 405px) {
  .guest-name { padding: .27em .65em; border-radius: 6px; }
  .tastes { padding: .25em .48em; font-size: 11px; }
  .plated { bottom: 13%; }
}
</style>
