<script setup lang="ts">
import { gameScene } from '@/utils/parkGameArt'
import { computed } from 'vue'
import type { TownDish } from '@/api/v3-town'
import type { Guest } from '@/api/v3-town-harvest'
import type { ActiveShift } from '@/api/v3-town-shift'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import HarvestPlate from '../harvest/HarvestPlate.vue'
import { plate } from '../harvest/menu'
import { mains, patrons, serving, type Piece } from './counter'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{
  shift?: ActiveShift
  slots?: string
  pick?: Guest | TownDish
  selected?: number
  disabled: boolean
  available?: TownDish[]
}>()
const emit = defineEmits<{ choose: [id: Guest | TownDish]; swap: [column: number] }>()
const rows = ['upper', 'lower'] as const
type Band = typeof rows[number]
const scene = computed(() => props.shift && props.slots ? serving(props.shift, props.slots)
  : { upper: patrons, lower: mains, fixed: undefined, ready: [] as Piece[] })

function movable(row: Band, piece: Piece) {
  if (props.shift) return row !== scene.value.fixed
  return !piece.dish || !props.available || props.available.includes(piece.dish)
}
function choice(row: Band, i: number) {
  const piece = scene.value[row][i]!
  if (!movable(row, piece)) return undefined
  return props.shift ? props.selected === i : props.pick === (piece.guest ?? piece.dish)
}
function select(row: Band, i: number) {
  const piece = scene.value[row][i]!
  if (props.disabled || !movable(row, piece)) return
  if (props.shift) emit('swap', i)
  else if (piece.guest || piece.dish) emit('choose', (piece.guest ?? piece.dish)!)
}
function label(piece: Piece, i: number) {
  if (!props.shift) return (piece.guest ? '听听' : '先选') + piece.name
  const anchor = scene.value[scene.value.fixed!][i]!.name
  const done = scene.value.ready[i]?.name
  return '交换第' + (i + 1) + '位的' + piece.name + '，对应' + anchor + (done ? '和' + done : '')
}
</script>

<template>
  <div class="shift-counter" role="group" :aria-label="shift ? '换班餐台' : '点客人或主菜开局'">
    <div v-for="band in rows" :key="band" class="tray" :class="band">
      <component v-for="(item, i) in scene[band]" :is="movable(band, item) ? 'button' : 'div'" :key="i"
        :type="movable(band, item) ? 'button' : undefined" class="station"
        :class="{ portrait: item.guest, hanging: band === 'upper' && item.side,
          unavailable: !shift && !movable(band, item), fixed: band === scene.fixed }"
        :aria-label="movable(band, item) ? label(item, i) : undefined" :aria-pressed="choice(band, i)"
        :aria-disabled="disabled && movable(band, item) ? 'true' : undefined" @click="select(band, i)">
        <span v-if="item.guest" class="visitor"><HarvestGuest :name="item.guest" /></span>
        <span v-else class="meal">
          <img v-if="item.dish" :src="gameScene(item.dish)" alt="" width="180" height="140" />
          <HarvestPlate v-else-if="item.side" :meal="plate(item.side)" />
        </span>
        <span class="plaque">
          <PetIcon v-if="choice(band, i)" name="check" />
          <span>{{ item.name }}<small v-if="band === scene.fixed && scene.ready[i]">{{ scene.ready[i].name }}</small></span>
        </span>
      </component>
    </div>
  </div>
</template>

<style scoped>
.shift-counter {
  isolation: isolate; overflow: clip; container-type: inline-size; position: relative; min-width: 0; width: 100%; aspect-ratio: 3/2;
  align-self: stretch; background: #9b542d var(--art-town-shift) 50% 58% / cover no-repeat;
}
.tray {
  position: absolute; left: 6%; right: 6%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5%; justify-items: center;
}
.upper { top: 8%; bottom: 42%; }
.lower { top: 61%; bottom: 2%; }
.station {
  min-width: 0; position: relative; width: 100%; color: #56300e; display: grid; place-items: center;
  border-radius: 14px; outline-offset: -3px; touch-action: manipulation;
}
.station:focus-visible { outline: 3px solid #fff6b8; outline-offset: -2px; }
.station > :is(.meal, .visitor) { position: absolute; inset: 0; display: grid; justify-items: center; }
.station > .visitor {
  overflow: hidden; align-items: start; filter: drop-shadow(0 3px 3px #30170755);
  container-type: size; inset-inline: -4%; pointer-events: none;
}
.station .visitor :deep(.harvest-guest) { width: min(100cqw, 73cqh); margin-top: 4%; }
.meal { align-items: center; padding-bottom: 14%; }
.meal img, .meal :deep(.harvest-plate) {
  position: absolute; width: 92%; height: 83%; top: 0; object-fit: contain;
  filter: drop-shadow(0 5px 3px #521a095e);
}
.meal :deep(.harvest-plate) { height: 88%; width: auto; }
.plaque {
  position: absolute; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 3px;
  padding: .35em .7em; text-align: center; line-height: 1.22; min-width: 57%; font-size: clamp(11px, 2.2cqw, 18px);
  font-weight: 800; white-space: nowrap; background: linear-gradient(#fffcec, #ffe6b8);
  border: 1px solid #985120; border-radius: 8px; box-shadow: 0 2px #813d1a, 0 4px 5px #50220866;
}
.upper .plaque { bottom: -5%; }
.plaque small { display: block; margin-top: .1em; font-size: .85em; }
.plaque svg { width: 1em; height: 1em; }
.station.fixed .plaque, .station.unavailable .plaque {
  color: #fff5df; background: #55311eeb; border-color: #edc18c; box-shadow: 0 3px 5px #38170840;
}
.station.unavailable .meal { filter: saturate(.4); }
.hanging .meal {
  align-self: center; justify-self: center; width: 78%; max-height: 93%; aspect-ratio: 1;
  background: #fff0cd; border-radius: 12px; border: 3px double #945023; box-shadow: 0 4px 0 #733818, 0 9px 15px #39190a50;
}
.hanging .meal::before {
  content: ""; position: absolute; bottom: 100%; height: 20cqw; width: 67%;
  border-inline: 3px solid #965222; box-shadow: inset 1px 0 #ffda84, -1px 0 #ffda84;
}
.hanging .meal :deep(.harvest-plate) { top: 6%; height: 82%; }
.station[aria-pressed=true] .plaque {
  background: #115b49; color: #fff8d0; border-color: #ffefab; box-shadow: 0 0 0 2px #136353, 0 4px 8px #331a0870;
}
.station[aria-pressed=true] :is(.meal, .visitor) { filter: drop-shadow(0 0 5px #fff9a8); }
.station[aria-disabled=true] { cursor: wait; }
@media (hover: hover) {
  button.station:not([aria-disabled]):hover .plaque { outline: 2px solid #ffe995; outline-offset: 1px; }
}
@media (prefers-reduced-motion: no-preference) {
  .plaque, .meal, .visitor :deep(.harvest-guest) { transition: transform .18s ease-out; }
  button.station:not([aria-disabled]):hover .plaque { transform: translateY(-3px); }
  .station[aria-pressed=true] .meal, .station[aria-pressed=true] .visitor :deep(.harvest-guest) { transform: translateY(-3%); }
}
@container (max-width: 490px) {
  .tray { left: 4%; right: 4%; gap: 2%; }
  .plaque { font-size: clamp(11px, 3.1cqw, 14px); padding: 4px 6px; border-radius: 6px; }
  .upper .plaque { bottom: -7%; }
  .lower .meal img, .lower .meal :deep(.harvest-plate) { height: 77%; }
  .lower .fixed .meal img { height: 65%; }
}
@media (min-width: 550px) and (max-width: 880px) and (max-height: 500px) {
  .shift-counter { position: sticky; top: calc(var(--fp-nav-h, 64px) + 3px); align-self: start; }
}
</style>
