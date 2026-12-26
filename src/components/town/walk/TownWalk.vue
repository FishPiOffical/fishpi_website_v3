<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { townStops, type Town, type TownStop } from '@/api/v3-town'
import { useTownStore } from '@/stores/town'
import { weatherNames } from '@/components/farm/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import type { TownPanel } from '../town'
import type { PondTab } from '../pond/pond'
import { nearbyNote, places, walkLink } from './guide'
import { landscape } from './landscape'
import WalkMap from './WalkMap.vue'
import WalkPostcard from './WalkPostcard.vue'

const props = defineProps<{ state: Town; now: number; initial?: TownStop; paused?: boolean; fromWindow?: boolean; fromExhibit?: boolean }>()
const emit = defineEmits<{
  open: [page: TownPanel, initial?: PondTab]
  remember: [stop: TownStop]
  farm: []
}>()
const game = useTownStore()
const map = ref<InstanceType<typeof WalkMap>>()
watch(() => props.paused, paused => { if (paused) map.value?.halt() })
const scene = ref<HTMLElement>()
const album = ref<HTMLElement>()
const here = ref<TownStop | undefined>(props.initial)
const to = ref<TownStop>()
const moving = ref(false)
const spot = ref('桥头广场')
const postcard = ref(false)
const clock = computed(() => new Date(props.now + 8 * 3600000).toISOString().slice(11, 16))
const light = ref<boolean>()
const night = computed(() => light.value ?? (clock.value >= '18:00' || clock.value < '06:00'))
const picture = computed(() => landscape(props.state.season, night.value))
const stamps = computed(() => props.state.stamps)
const count = computed(() => stamps.value?.length)
const complete = computed(() => count.value === townStops.length)
const stamp = (stop: TownStop) => stamps.value?.find(s => s.stop === stop)
const next = computed(() => townStops.find(s => !stamp(s)) ?? 'home')
const location = computed(() => here.value ? places[here.value].name : to.value ? '去' + places[to.value].name
  : moving.value ? '沿溪散步' : spot.value)
const note = computed(() => {
  const stop = here.value ?? to.value
  if (!stop) return ''
  return game.stale ? '进度待刷新' : nearbyNote(stop, props.state, props.now)
})
const text = computed(() => here.value ? places[here.value].line
  : moving.value ? '沿途也能停下。点其他路牌，就会换一条路。'
    : complete.value ? '两岸都走遍了，挑一张喜欢的风景寄给自己吧。'
      : stamps.value ? '走到路牌下，盖一枚纪念章。集齐六枚，就能做一张小镇明信片。' : '点一块路牌，走到门前就可以进去看看。')
const stampStyle = (stop: TownStop) => {
  const i = townStops.indexOf(stop)
  return { backgroundPosition: (i % 3 * 50) + '% ' + (i >= 3 ? '100%' : '0%') }
}
function change(stop: TownStop | undefined, walking: boolean, target: TownStop | undefined, name: string) {
  here.value = stop
  moving.value = walking
  to.value = target
  spot.value = name
  if (stop) emit('remember', stop)
}
function visit(stop: TownStop) {
  if (postcard.value) return
  map.value?.visit(stop)
  if (matchMedia('(max-width: 1080px)').matches && (scene.value?.getBoundingClientRect().top ?? 0) < 88)
    scene.value?.scrollIntoView({ block: 'start' })
}
function enter(stop: TownStop) {
  if (stop !== here.value || moving.value || game.confirming) return
  if (stop === 'farm') emit('farm')
  else emit('open', stop)
}
function collect() {
  const stop = here.value
  if (!stop || moving.value || !stamps.value || stamp(stop) || game.blocked) return
  void game.submit('stamp', { stop })
}
function showCard() {
  if (!complete.value) return
  map.value?.halt()
  postcard.value = true
}
</script>

<template>
  <section ref="scene" class="walk-board" :aria-busy="game.loading || game.busy" aria-label="小镇漫游">
    <div class="walk-picture">
      <WalkMap ref="map" :state="state" :stale="game.stale" :now="now" :initial="initial" :night="night" :picture="picture"
        @light="light = !night" @enter="enter" @change="change" />
      <div class="walk-caption">
        <span class="desk"><PetIcon name="move" />点地面或路牌 · 方向键 / WASD 行走 · 回车进入</span>
        <button type="button" @click="album?.scrollIntoView({ block: 'nearest' })">
          <PetIcon name="course" />{{ count == null ? '地点' : '集章册 ' + count + '/6' }}
        </button>
      </div>
    </div>
    <aside class="walk-book" aria-label="漫游手记">
      <div class="walk-visit">
        <div class="book-head">
          <strong><PetIcon name="outing" />小镇漫游</strong>
          <span>{{ state.season }} · {{ weatherNames[state.weather] }} <time>{{ clock }}</time></span>
        </div>
        <GameStatus v-if="game.error || (game.pending && !game.busy)" :game="game" />
        <section class="stop-info">
          <div class="stop-head" aria-live="polite" aria-atomic="true">
            <h1>{{ location }}</h1>
            <span v-if="note">{{ note }}</span>
          </div>
          <p>{{ text }}</p>
          <div class="interact">
            <template v-if="here">
              <button v-if="fromExhibit && stamp(here)" type="button" class="main-action" @click="emit('open', 'exhibit')">带章回三年小展<PetIcon name="chevron" /></button>
              <button v-else-if="fromWindow && stamp(here)" type="button" class="main-action" @click="emit('open', 'window')">带章回小展<PetIcon name="chevron" /></button>
              <button v-else type="button" class="main-action" @click="enter(here)">{{ places[here].enter }}<PetIcon name="chevron" /></button>
              <button v-if="stamps" type="button" class="collect" :class="{ done: !!stamp(here) }"
                :aria-disabled="!!stamp(here) || game.blocked" :aria-busy="game.busy && game.pending?.action === 'stamp'" @click="collect">
                <PetIcon v-if="stamp(here)" name="check" />
                <svg v-else viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 21h16M3 17h18v-2a3 3 0 0 0-3-3h-4V9a4 4 0 1 0-4 0v3H6a3 3 0 0 0-3 3Z" />
                </svg>
                {{ stamp(here) ? '已盖章' : game.busy && game.pending?.input.stop === here ? '盖章中' : '盖章' }}
              </button>
            </template>
            <button v-else-if="moving" type="button" class="main-action" @click="map?.halt()">在这里停下</button>
            <button v-else-if="complete" type="button" class="main-action" @click="showCard">制作明信片<PetIcon name="chevron" /></button>
            <button v-else type="button" class="main-action" @click="visit(next)">去{{ places[next].name }}<PetIcon name="chevron" /></button>
          </div>
          <div class="also">
            <template v-if="here">
              <button v-if="here === 'pond'" type="button" @click="emit('open', 'pond', 'ferry')">{{ places.pond.extra }}</button>
              <RouterLink v-else-if="here !== 'farm' || state.farm" :to="walkLink(here, here === 'farm')">{{ places[here].extra }}</RouterLink>
              <button v-if="here === 'market' && state.harvest" type="button" @click="emit('open', 'harvest')">丰收夜市</button>
            </template>
            <button v-if="here && stamp(here) && !complete" type="button" @click="visit(next)">下一站 · {{ places[next].name }}<PetIcon name="chevron" /></button>
            <button v-else-if="here && complete" class="quick-card" type="button" @click="showCard">制作明信片<PetIcon name="chevron" /></button>
          </div>
        </section>
      </div>
      <section ref="album" class="album" aria-label="地点与纪念章">
        <div class="album-head">
          <h2>{{ stamps ? '小镇集章册' : '小镇路牌' }}</h2>
          <button v-if="state.guide" type="button" class="to-guide" @click="emit('open', 'guide')">
            {{ state.guide.active ? '接着带路' : '小镇导游' }}<PetIcon name="chevron" />
          </button>
          <strong v-if="stamps" role="status" aria-atomic="true"><b>{{ count }}</b> / 6</strong>
        </div>
        <div class="seals">
          <button v-for="stop in townStops" :key="stop" type="button" :data-visit="stop"
            :class="{ inked: !!stamp(stop), selected: here === stop || to === stop }" @click="visit(stop)"
            :aria-label="'前往' + places[stop].name + (stamp(stop) ? '，' + stamp(stop)?.day + ' 已盖章' : stamps ? '，还没盖章' : '')"
            :title="stamp(stop)?.day">
            <span class="print" aria-hidden="true"><i :style="stampStyle(stop)" /></span>
            <span>{{ places[stop].name }}</span>
          </button>
        </div>
        <button v-if="complete" type="button" class="card-action" @click="showCard"><PetIcon name="gift" />打开小镇明信片</button>
        <p v-else>{{ stamps ? '点图章前往，盖过的章会留在手记里。' : '点一个地点，就能走过去。' }}</p>
      </section>
    </aside>
    <WalkPostcard v-if="postcard && complete && stamps" :stamps="stamps" :season="state.season" :night="night" @close="postcard = false" />
  </section>
</template>
<style scoped>
.walk-board {
  display: grid; grid-template-columns: minmax(0, 1fr) clamp(328px, 28%, 372px); overflow: hidden;
  border: 1px solid var(--town-line); border-radius: 22px; background: var(--town-paper);
  box-shadow: 0 12px 38px #53381212; isolation: isolate; scroll-margin-top: calc(var(--fp-nav-h, 64px) + 6px);
}
.walk-picture { min-width: 0; display: flex; flex-direction: column; justify-content: center; background: #1c4136; }
.walk-picture :deep(.village) { width: 100%; aspect-ratio: 3 / 2; }
.walk-caption,.walk-caption > *, .book-head,.book-head strong,.stop-head,.interact,.interact button,.album-head,.also,.also > *,.card-action {
  display: flex; align-items: center;
}
.walk-caption { color: #fff7df; justify-content: center; min-height: 43px; font-size: 13px; letter-spacing: .025em; }
.walk-caption > * { gap: 8px; }
.walk-caption svg { width: 16px; height: 16px; }
.walk-caption button { display: none; }
.walk-visit { display: contents; }
.walk-book {
  padding: clamp(18px, 1.8vw, 26px); min-width: 0; display: flex; flex-direction: column; justify-content: space-evenly;
  background: radial-gradient(#ab732a10 .85px, transparent .95px) 0 0 / 5px 5px;
}
.book-head,.album-head,.stop-head { justify-content: space-between; gap: 6px; }
.book-head { font-size: 13px; color: var(--town-muted); border-bottom: 1px solid var(--town-line); padding-bottom: 14px; }
.book-head strong { gap: 7px; font-size: 15px; color: var(--town-green); letter-spacing: .08em; }
.book-head time { margin-left: 6px; font-variant-numeric: tabular-nums; }
.stop-info { padding-top: clamp(15px, 2.2vw, 28px); }
.stop-head h1 { font-size: clamp(23px, 1.95vw, 29px); flex: none; letter-spacing: .04em; }
.stop-head span { font-size: 13px; color: var(--town-green); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stop-info p { margin: 10px 0 16px; font-size: 15px; color: var(--town-ink); line-height: 1.8; min-height: 3.6em; }
.interact { gap: 10px; }
.interact button,.card-action {
  gap: 6px; font-size: 15px; font-weight: 700; min-height: 44px; justify-content: center;
  border-radius: 11px; border: 1px solid #144737; padding: 8px 12px;
}
.interact .main-action { flex: 1; background: #19604c; color: #fffce9; box-shadow: 0 3px #103d32; }
.interact svg { width: 17px; height: 17px; }
.interact .collect, .card-action { color: var(--town-danger); border-color: currentColor; background: var(--town-plain); min-width: 34%; }
.interact .collect:not([aria-disabled="true"]) { box-shadow: 0 2px #a44229; }
.interact .collect[aria-disabled="true"] { cursor: default; opacity: .68; }
.interact .collect.done { color: var(--town-green); border-color: transparent; opacity: 1; background: var(--town-tint); }
.also { min-height: 45px; gap: 4px; color: var(--town-green); font-weight: 650; font-size: 13px; }
.also > * { min-height: 42px; text-decoration: none; }
.also svg { width: 14px; height: 14px; }
.also > :nth-child(2) { margin-left: auto; }
.also:has(> :nth-child(3)) { justify-content: space-between; flex-wrap: wrap; }
.also:has(> :nth-child(3)) > :nth-child(2) { margin-left: 0; }
.also .quick-card { display: none; }
.album { border-top: 1px dashed var(--town-line); padding-top: 16px; }
.album-head h2 { font-size: 19px; }
.album-head { flex-wrap: wrap; }
.to-guide {
  order: 2; display: inline-flex; align-items: center; min-height: 44px; font-size: 14px; font-weight: 700;
  color: var(--town-green);
}
.to-guide svg { width: 15px; }
.to-guide:hover { text-decoration: underline; }
.album-head strong { font-size: 14px; color: var(--town-muted); }
.album-head b { font-size: 18px; color: var(--town-danger); }
.seals { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(10px, 1vw, 17px) 2px; margin: 14px -5px; }
.seals button {
  display: grid; justify-items: center; gap: 3px; min-height: 44px;
  font-size: 13px; color: var(--town-muted); font-weight: 600; border-radius: 6px;
}
.print {
  width: clamp(60px, 5vw, 76px); aspect-ratio: 1; position: relative; border-radius: 50%;
  background: color-mix(in srgb, var(--town-line) 14%, transparent); border: 1px dashed var(--town-line);
}
.print i { position: absolute; inset: 6%; opacity: .35; background: var(--art-town-walk-seals) 0 0 / 300% 200%; filter: grayscale(1) sepia(.75); }
html[data-theme="classic-dark"] .seals button:not(.inked) .print i { filter: grayscale(1) invert(1) sepia(.5); opacity: .55; }
.inked .print { background: #fff5da; border-color: transparent; }
.inked .print i { opacity: .94; inset: -1px; filter: none; }
.seals .inked { color: var(--town-ink); }
.seals button:nth-child(odd) .print i { rotate: -7deg; }
.seals button:nth-child(even) .print i { rotate: 5deg; }
.seals .selected { color: var(--town-green); }
.selected .print { outline: 2px solid var(--town-green); outline-offset: 1px; }
.album p { font-size: 13px; color: var(--town-muted); text-align: center; margin-top: 18px; }
.card-action { width: 100%; }
@media (hover: hover) {
  .seals button:hover { color: var(--town-green); }
  .seals button:hover .print { border-color: var(--town-green); }
  .interact button:not([aria-disabled="true"]):hover,.card-action:hover { filter: brightness(1.09); }
  .also > *:hover { text-decoration: underline; }
}
@media (prefers-reduced-motion: no-preference) {
  .inked .print i { animation: impression .28s ease-out; }
  @keyframes impression { from { transform: scale(1.24); opacity: .3; } 64% { transform: scale(.92); } }
  .interact button:not([aria-disabled="true"]):active,.card-action:active { transform: translateY(2px); box-shadow: none; }
}
@media (min-width: 1081px) and (max-width: 1220px) {
  .walk-book { padding: 14px 20px; }
  .stop-info { padding-top: 12px; }
  .stop-info p { font-size: 14px; margin: 6px 0 10px; }
  .also { min-height: 33px; }
  .also > * { min-height: 33px; }
  .album { padding-top: 9px; }
  .seals { margin: 8px 0; gap: 7px; }
  .print { width: 55px; }
  .album p { margin-top: 7px; }
}
@media (max-width: 1080px) {
  .walk-board { border-radius: 16px; }
  .also .quick-card { display: flex; }
  .walk-caption { justify-content: space-between; padding: 0 16px; }
  .walk-caption .desk { display: none; }
  .walk-caption button { display: flex; min-height: 42px; font-weight: 700; }
}
@media (660px < width <= 1080px), (550px <= width <= 660px) and (max-height: 500px) {
  .walk-board { grid-template-columns: minmax(0, 1fr) clamp(244px, 31vw, 308px); }
  .walk-book { display: contents; }
  .walk-visit { display: flex; flex-direction: column; justify-content: center; min-width: 0; padding: clamp(12px, 1.7vw, 18px); }
  .book-head { font-size: 12px; padding-bottom: 10px; }
  .book-head strong { font-size: 14px; gap: 4px; }
  .stop-info { padding-top: 12px; }
  .stop-head h1 { font-size: clamp(20px, 2.4vw, 24px); }
  .stop-info p { font-size: 14px; line-height: 1.7; min-height: 3.4em; margin: 6px 0 12px; }
  .interact { gap: 6px; }
  .interact button { padding: 7px; font-size: 14px; gap: 4px; }
  .also { font-size: 12px; }
  .album {
    grid-column: 1 / -1; display: grid; grid-template-columns: auto minmax(0, 1fr);
    align-items: center; gap: 14px; padding: 12px 17px;
  }
  .album-head { display: grid; justify-items: center; }
  .album-head h2 { font-size: 16px; }
  .seals { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2px; margin: 0; }
  .print { width: clamp(48px, 6.8vw, 68px); }
  .album p { display: none; }
  .card-action { grid-column: 1 / -1; width: auto; justify-self: center; }
}
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .walk-board { grid-template-columns: var(--walk-width, 54%) minmax(0, 1fr); }
  .walk-visit { padding: 45px 12px 4px; }
  .book-head { display: none; }
  .stop-info { padding-top: 6px; }
  .stop-info p { margin: 3px 0 9px; }
  .also { min-height: 37px; }
  .also > * { min-height: 37px; }
  .walk-caption { padding-left: 20px; font-size: 12px; }
  .album { padding: 10px 12px; gap: 8px; }
  .album-head h2 { font-size: 15px; }
}
@media (width < 550px), (max-width: 660px) and (height > 500px) {
  .walk-board { grid-template-columns: minmax(0, 1fr); }
  .walk-picture :deep(.village.close) { aspect-ratio: auto; height: clamp(264px, min(104vw, 45svh), 400px); }
  .walk-book { display: flex; padding: 15px 16px 15px 20px; }
  .walk-caption { padding: 0 12px 0 21px; letter-spacing: 0; }
  .walk-caption > * { gap: 4px; }
  .walk-caption button { min-height: 43px; }
  .book-head { display: none; }
  .stop-info { padding-top: 0; }
  .stop-head h1 { font-size: 22px; }
  .stop-info p { font-size: 14px; margin: 5px 0 11px; min-height: 3.4em; line-height: 1.7; }
  .also { min-height: 16px; }
  .album { border-top: 1px dashed var(--town-line); padding: 12px 0 0; }
  .seals { margin: 12px 0; gap: 11px 0; }
  .print { width: clamp(56px, 16vw, 78px); }
}
@media (max-width: 360px) {
  .walk-caption { font-size: 12px; }
  .walk-book { padding: 13px 12px 13px 19px; }
  .interact button { padding: 7px 10px; font-size: 14px; }
  .also { font-size: 12px; }
}
</style>
