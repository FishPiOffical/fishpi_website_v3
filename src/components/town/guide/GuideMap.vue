<script setup lang="ts">
import { computed } from 'vue'
import { townStops, type TownStop } from '@/api/v3-town'
import { places } from '../walk/guide'
import { landscape } from '../walk/landscape'
import { doors, height, square, width } from '../walk/paths'
import { names, trace } from './itinerary'

const props = defineProps<{ stops: readonly TownStop[]; night: boolean; locked?: boolean; viewOnly?: boolean }>()
defineEmits<{ select: [stop: TownStop] }>()
const line = computed(() => trace(props.stops).map(({ x, y }) => x + ',' + y).join(' '))
const order = (stop: TownStop) => props.stops.indexOf(stop) + 1
function position(stop: TownStop) {
  return { left: places[stop].x * 100 / width + '%', top: 'clamp(23px, ' + places[stop].y * 100 / height + '%, 100% - 24px)' }
}
</script>

<template>
  <div class="guide-map" :class="{ night }" role="group" :aria-label="viewOnly ? '三站足迹' : '在地图上选三个不同的路牌'">
    <img :src="landscape('夏', night)" :width="width" :height="height" alt="夏日的摸鱼小镇" draggable="false">
    <svg :viewBox="'0 0 ' + width + ' ' + height" aria-hidden="true">
      <g v-if="stops.length" fill="none" stroke-linejoin="round" stroke-linecap="round">
        <polyline :points="line" stroke="#502913" stroke-opacity=".7" stroke-width="17" />
        <polyline :points="line" stroke="#ffdf91" stroke-width="10" />
        <polyline :points="line" stroke="#a44312" stroke-width="6" stroke-dasharray="7 19" />
      </g>
      <circle :cx="square.x" :cy="square.y" r="11" fill="#176452" stroke="#fffaeb" stroke-width="5" />
      <circle v-for="stop in stops" :key="stop" :cx="doors[stop].x" :cy="doors[stop].y" r="13" fill="#be4719" stroke="#fffaeb" stroke-width="6" />
    </svg>
    <template v-for="stop in townStops" :key="stop">
      <button v-if="!viewOnly" type="button" class="guide-pin" :style="position(stop)"
        :aria-label="places[stop].name + (order(stop) ? '，第' + order(stop) + '站，点击移除' : '，添加到路线')"
        :aria-pressed="!!order(stop)" :disabled="locked || (stops.length === 3 && !order(stop))" @click="$emit('select', stop)">
        <span><b v-if="order(stop)">{{ order(stop) }}</b>{{ names[stop] }}</span>
      </button>
      <span v-else-if="order(stop)" class="guide-pin" :style="position(stop)">
        <span><b>{{ order(stop) }}</b>{{ names[stop] }}</span>
      </span>
    </template>
  </div>
</template>

<style scoped>
.guide-map {
  position: relative; width: 100%; aspect-ratio: 3/2; isolation: isolate; background: #7da462;
  overflow: hidden; container-type: inline-size;
}
.guide-map.night { background: #184650; }
.guide-map > img, .guide-map > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.guide-map > svg { filter: drop-shadow(0 2px 2px #4f280433); }
.guide-pin {
  position: absolute; display: grid; place-items: center; min-height: 44px; min-width: 44px;
  translate: -50% -50%; border-radius: 10px; touch-action: manipulation;
}
.guide-pin > span {
  position: relative; display: flex; align-items: center; gap: .4em; padding: .44em .83em; border-radius: 8px;
  color: #563617; font-size: clamp(12px, 2.2cqw, 18px); line-height: 1.3; font-weight: 800; white-space: nowrap;
  background: linear-gradient(#fffef4, #ffedc3); border: 1px solid #9b622c;
  box-shadow: inset 0 0 0 2px #fffcf2, 0 2px #9a5b27, 0 5px 10px #40291065;
}
.guide-pin > span::after {
  content: ''; position: absolute; top: 100%; left: 50%; transform: translateX(-50%);
  border: 6px solid transparent; border-top: 8px solid #945325;
}
.guide-pin b {
  display: grid; place-items: center; width: 1.43em; aspect-ratio: 1; border-radius: 50%; color: #703315;
  background: #ffe2a0; line-height: 1;
}
.guide-pin[aria-pressed="true"] span, span.guide-pin > span {
  color: #fffced; border-color: #174837; background: #14614d; padding-inline: .48em .7em;
  box-shadow: inset 0 0 0 1px #f9da97, 0 2px #073626, 0 5px 10px #16302866;
}
.guide-pin[aria-pressed="true"] span::after, span.guide-pin span::after { border-top-color: #073626; }
.guide-pin[aria-pressed="false"]:disabled { opacity: .64; }
.guide-pin:focus-visible > span { outline: 3px solid #fff; outline-offset: 2px; }
@media (hover: hover) {
  button.guide-pin:hover:not(:disabled) span { transform: translateY(-2px); box-shadow: 0 0 0 2px #fbd487, 0 5px 10px #40291088; }
}
@container (width < 430px) {
  .guide-pin > span { padding: .36em .65em; gap: .2em; }
  .guide-pin[aria-pressed="true"] span, span.guide-pin > span { padding-inline: .25em .38em; }
}
</style>
