<script setup lang="ts">
import { computed, ref } from 'vue'
import { tableGuests, type TableSeat, type TableStory } from '@/api/v3-harvest-tables'
import HarvestGuest from './HarvestGuest.vue'
import HarvestPlate from './HarvestPlate.vue'
import { guests, specialty } from './menu'
import FarmArt from '@/components/farm/FarmArt.vue'
import { courses, dishAt, stories } from './tables'

const props = defineProps<{
  story: TableStory; seat?: TableSeat | null; selected: number[]; choices: number[]; blocked: boolean
}>()
const emit = defineEmits<{ pick: [plot: number, keyboard: boolean] }>()
const counter = ref<HTMLElement>()
function focusChoice(preventScroll = false) {
  const button = counter.value?.querySelector<HTMLButtonElement>('button.lit:enabled')
  button?.focus({ preventScroll })
  return !!button
}
defineExpose({ focusChoice })
const visitors = computed(() => props.seat?.orders.length ? props.seat.orders.map(o => o.guest) : tableGuests[props.story])
const served = computed(() => props.seat?.orders.flatMap(o => o.served) ?? [])
const playing = computed(() => !!props.seat?.orders.length && served.value.length < 6)
const dishes = computed(() => Array.from({ length: 6 }, (_, i) => {
  const plot = props.seat?.harvest[i]?.plot
  if (!plot || !props.seat) return
  const meal = dishAt(props.seat, plot)
  const chosen = props.selected.indexOf(plot)
  const used = served.value.indexOf(plot)
  const mark = used >= 0 ? guests[visitors.value[Math.floor(used / 3)]!].short : courses[chosen]
  const crop = 'seasonal' in meal ? props.seat.harvest[i]!.name : meal.crop && specialty[meal.crop][0]
  return { plot, meal, crop, chosen, mark, used, enabled: playing.value && props.choices.includes(plot) }
}))
</script>

<template>
  <section class="banquet" :class="{ night: seat?.orders.length, full: !seat, playing }" aria-label="湖边餐桌">
    <div class="lakeside">
      <h1 class="town-badge"><small>秋 · {{ stories[story].no }}</small>{{ stories[story].title }}</h1>
      <div class="visitors" aria-hidden="true">
        <div v-for="(guest, i) in visitors" :key="guest" class="visitor">
          <HarvestGuest :name="guest" />
          <span :class="{ dining: playing && served.length === i * 3 }">{{ guests[guest].name }}</span>
        </div>
      </div>
      <p v-if="!seat" class="prologue">{{ stories[story].line }}</p>
    </div>
    <div v-if="seat" ref="counter" class="counter" :role="playing ? 'group' : undefined" :aria-label="playing ? '选择本席菜品' : undefined">
      <template v-for="(dish, i) in dishes" :key="i">
        <component :is="playing ? 'button' : 'div'" v-if="dish" :type="playing ? 'button' : undefined" class="portion"
          :class="{ lit: dish.enabled, served: dish.used >= 0, chosen: dish.chosen >= 0 }"
          :aria-label="playing ? [dish.mark, dish.plot + ' 号田', dish.crop, dish.meal.name].filter(Boolean).join(' ') : undefined"
          :aria-pressed="playing ? dish.chosen >= 0 : undefined"
          :disabled="playing ? blocked || (!dish.enabled && dish.chosen < 0) : undefined"
          @click="playing && emit('pick', dish.plot, $event.detail === 0)">
          <span class="mat">
            <FarmArt v-if="'seasonal' in dish.meal" class="seasonal" :name="dish.meal.seasonal" />
            <HarvestPlate v-else :meal="dish.meal" />
            <b v-if="dish.mark">{{ dish.mark }}</b>
          </span>
          <span class="tag"><strong>{{ dish.plot }} 号田</strong>
            <span class="meal">{{ dish.meal.name }}</span><span class="crop" aria-hidden="true">{{ dish.crop }}</span>
          </span>
        </component>
        <div v-else class="portion waiting"><span class="mat"></span><span class="tag">待收获</span></div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.mat .seasonal { width: 88%; border-radius: 50%; background-color: #fff9d9; box-shadow: 0 2px 0 #cca26a; }
.banquet {
  container-type: inline-size; display: flex; flex-direction: column; min-width: 0; color: #482408;
  background: #784221; isolation: isolate;
}
.lakeside { flex: 1; position: relative; min-height: clamp(270px, 44cqw, 442px); isolation: isolate; overflow: hidden; }
.lakeside::before {
  content: ""; position: absolute; inset: 0; z-index: -1; background: url('/images/town/harvest/dusk.webp') center 36% / cover;
}
.full .lakeside { min-height: min(70cqw, 600px); }
.night .lakeside::before { background-image: url('/images/town/harvest/night.webp'); }
h1 { position: absolute; inset: 5% auto auto 3%; gap: 10px; font-size: clamp(18px, 3.1cqw, 28px); z-index: 1; }
h1 small { padding: 3px 6px; color: #fff7dd; background: #a0391e; font: 700 .6em/1.45 var(--town-title); border-radius: 5px; }
.visitors {
  container-type: size; position: absolute; inset: 8% 2% 5% auto; width: 53%;
  display: flex; align-items: flex-end; justify-content: center;
}
.visitor { display: flex; flex-direction: column; align-items: center; width: min(50cqw,46cqh); }
.visitor :deep(.harvest-guest) { filter: drop-shadow(1px 3px 3px #2a180555); }
.visitor span:last-child {
  position: relative; margin-top: -8px; background: #381603e6; color: #fff5d6; line-height: 1.6; font-weight: 700;
  border: 1px solid #e7ba75; border-radius: 20px; font-size: clamp(11px, 4cqw, 15px); padding: 1px .8em; white-space: nowrap;
}
.visitor span.dining { color: #50270a; background: #ffdf92; }
.prologue {
  position: absolute; bottom: 10%; left: 4%; width: 40%; padding: .8em 1em; border-radius: 4px;
  color: #fff8e8; background: #4b220ade; border: 1px solid #eabf77; box-shadow: 0 3px 8px #42230a66;
  font: 700 clamp(14px,2.3cqw,22px)/1.65 var(--town-title); text-wrap: pretty;
}
.counter {
  display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); align-items: stretch; padding: 3.2cqw 2.5cqw 2.5cqw;
  gap: 1cqw; background: url('/images/farm/puzzle-desk.webp') center bottom / 100% 165%;
  border-top: 5px solid #995125; box-shadow: inset 0 2px 0 #ffdf99, 0 -3px 10px #35100442; z-index: 1;
}
.portion { display: flex; align-items: center; flex-direction: column; justify-content: center; gap: 6px; border-radius: 12px; }
.portion:focus-visible { outline: 3px solid #153f39; outline-offset: 0; }
.mat {
  width: 94%; aspect-ratio: 1; display: grid; place-items: center; position: relative; border-radius: 50%;
  box-shadow: inset 0 0 0 2px #6a350f91, inset 0 0 0 5px #ffdfa86b, 0 1px 2px #fff3ba; background: #85481569;
}
.mat :deep(.harvest-plate) { width: 99%; filter: drop-shadow(0 4px 3px #4c240a6b); }
.tag { display: grid; font-size: clamp(12px,1.8cqw,16px); font-weight: 700; line-height: 1.45; text-align: center; }
.tag strong { font-size: .86em; }
.waiting .mat { background: radial-gradient(circle at 45% 38%, #fff9e7 32%,#ddd0ad 55%,#fff8df 56%,#e8d6aa 64%,#bc884d 66%); }
.lit .mat { box-shadow: 0 0 0 3px #fff3bc,0 0 0 6px #95411b,0 4px 14px #863911; }
.mat b { position: absolute; inset: -7px auto auto 50%; translate: -50%; background: #693311; color: white; font-size: 12px;
  padding: 1px .6em; border-radius: 14px; white-space: nowrap; }
.chosen .mat b { background: #135f4f; }
button.served .mat :deep(.harvest-plate),button:disabled:not(.lit,.chosen) .mat :deep(.harvest-plate) { filter: saturate(.43) brightness(.75); }
@media (hover: hover) {
  button.portion:not(:disabled):hover .mat { background: #ffdc8f; box-shadow: 0 0 0 3px #155b46; }
}
@media (max-width: 869px) and (min-height: 501px) {
  .lakeside { min-height: min(40cqw, 230px); }
  .full .lakeside { min-height: min(60cqw, 330px); }
}
@container (max-width: 600px) {
  .lakeside { min-height: clamp(146px, 42cqw, 215px); }
  .full .lakeside { min-height: min(64cqw, 316px); }
  .visitors { width: 51%; inset: 5% 1% 4% auto; }
  h1 { font-size: clamp(15px,4.6cqw,20px); padding: 5px 7px; gap: 5px; }
  .prologue { font-size: clamp(12px,3.6cqw,16px); padding: 6px; left: 3%; width: 42%; }
  .counter { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 9px 2px; padding: 11px 6px 9px; border-width: 3px; }
  .portion { flex-direction: row; gap: 4px; min-height: 46px; }
  .mat { width: min(13cqw,66px); flex: none; }
  .mat b { font-size: 10px; padding: 0 4px; }
  .tag { font-size: clamp(11px,3.1cqw,14px); }
  .tag strong { font-size: 11px; }
  .lit .mat { box-shadow: 0 0 0 2px #fff3bc, 0 0 0 4px #95411b; }
}
.tag .crop { display: none; }
@container (max-width: 388px) {
  .tag .meal { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .tag .crop { display: inline; }
}
@container (max-width: 340px) {
  .tag { font-size: 10px; }
  .counter { padding-inline: 3px; }
  .portion { gap: 2px; }
}
@media (max-width: 549px) {
  .counter { padding-left: 20px; }
  h1 { left: 6%; }
}
@media (max-width: 549px) and (max-height: 760px) {
  .playing .lakeside { min-height: clamp(80px, 100svh - 515px, 140px); }
  .playing .visitors { inset-block: 3%; }
  .playing .visitor span:last-child { display: none; }
  .counter { padding-block: 8px 5px; gap: 7px 2px; }
}
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  /* 小镇导航在横屏时占用左列顶部，保留独立的纸色背景。 */
  .banquet { margin-top: 36px; }
  .lakeside, .full .lakeside { min-height: 0; }
  .playing { min-height: clamp(180px, 100svh - var(--fp-nav-h, 88px) - 48px, 360px); }
  h1 { inset: 6px auto auto 20px; font-size: 14px; padding: 4px 6px; }
  .prologue { left: 7%; width: 40%; }
  .counter { padding: 7px 4px 5px 18px; gap: 6px 2px; }
  .mat { width: min(12cqw,46px); }
  .portion { min-height: 44px; }
  .visitors { inset-block: 3%; }
  .visitor span:last-child { display: none; }
  .tag { font-size: 11px; }
  @container (max-width: 307px) {
    .tag .crop { display: none; }
    .tag strong { font-size: 10px; }
    .mat { width: 34px; }
  }
}
</style>
