<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { guestReady } from '@/api/v3-town-harvest'
import { townStops, type Town, type TownStop } from '@/api/v3-town'
import PetIcon from '@/components/pets/PetIcon.vue'
import PetAnimation from '@/components/pets/PetAnimation.vue'
import { parkingCarArt } from '@/utils/parkingPaint'
import { petPortrait } from '@/components/pets/animations'
import { dayNotes, petCanSearch } from '../town'
import TownArt from '../TownArt.vue'
import { buildingAt, landmark, places } from './guide'
import { doors, height, point, width, type Point } from './paths'
import { useWalk } from './useWalk'
import { useWalkCamera } from './useWalkCamera'
import WalkActor from './WalkActor.vue'

const props = defineProps<{ state: Town; now: number; stale: boolean; initial?: TownStop; night: boolean; picture: string }>()
const emit = defineEmits<{
  change: [stop: TownStop | undefined, walking: boolean, to: TownStop | undefined, location: string]
  enter: [stop: TownStop]
  light: []
}>()
const { position, direction, stride, moving, reduced, destination, route, follower, here,
  keydown, go, halt, steer, stick, rest } = useWalk(props.initial)
const { viewport, follow, focusMap, toggleZoom, visible, boardStyle, close, origin,
  down, pan, up, target } = useWalkCamera(position)
const ready = ref(false)
const failed = ref(false)
const imageKey = ref(0)
watch(() => props.picture, () => { ready.value = failed.value = false })
const spot = computed(() => landmark(position.value))
watch([here, moving, destination, spot], ([at, walking, stop, name]) => emit('change', at, walking, stop, name), { immediate: true })

// 直达地图时可以直接起步。站点搜索、聊天、对话框等持有焦点时不截取按键。
function firstKey(event: KeyboardEvent) {
  if (event.target !== document.body || event.defaultPrevented || document.querySelector('dialog[open]')) return
  const rect = viewport.value?.getBoundingClientRect()
  if (!rect || rect.bottom < 100 || rect.top >= window.innerHeight) return
  keydown(event)
  if (event.defaultPrevented) {
    focusMap()
    follow()
  }
}
onMounted(() => window.addEventListener('keydown', firstKey))
onBeforeUnmount(() => window.removeEventListener('keydown', firstKey))

const work = computed(() => {
  const pending = new Set<TownStop>()
  if (props.stale) return pending
  for (const item of dayNotes(props.state, props.now)) {
    if (item.ready) pending.add(item.panel === 'pet' ? 'home' : item.panel)
  }
  if (guestReady(props.state.harvest, props.now)) pending.add('market')
  const plot = props.state.mountain?.plot
  if (plot && plot.readyAt <= props.now) pending.add('valley')
  return pending
})
const car = computed(() => {
  const parking = props.state.parking
  if (!parking || props.stale || parking.parkedUntil || props.state.delivery?.car) return
  return parkingCarArt(parking.id, parking.paint)
})
const failedCar = ref('')

const companion = computed(() => {
  const pet = props.state.pet
  if (!pet || !petCanSearch(pet, props.now) || !petPortrait(pet.species) || props.stale) return
  return pet
})
const coords = (p: Point) => ({ left: p.x / width * 100 + '%', top: p.y / height * 100 + '%' })
const trail = computed(() => [position.value, ...route.value].map(p => p.x + ',' + p.y).join(' '))
const end = computed(() => route.value.at(-1))
function visit(stop: TownStop) {
  follow()
  focusMap()
  go(doors[stop], stop)
}

function click(event: MouseEvent) {
  const p = target(event)
  if (!p) return
  const sign = (event.target as Element).closest<HTMLElement>('[data-stop]')
  const stop = townStops.find(s => s === sign?.dataset.stop) ?? buildingAt(p)
  if (stop) return visit(stop)
  if (!ready.value) return
  follow()
  focusMap()
  go(p)
}

function keys(event: KeyboardEvent) {
  if (event.target === viewport.value && event.key === 'Enter' && !event.repeat && here.value) {
    event.preventDefault()
    emit('enter', here.value)
  } else {
    keydown(event)
    if (event.defaultPrevented || event.key === 'Escape') follow()
  }
}

let pointer: number | undefined
function aim(event: PointerEvent) {
  if (event.pointerId !== pointer) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const x = event.clientX - rect.left - rect.width / 2
  const y = event.clientY - rect.top - rect.height / 2
  const size = Math.max(Math.hypot(x, y), rect.width * .26)
  steer(Math.hypot(x, y) > 4 ? point(x / size, y / size) : point(0, 0))
}
function grab(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  pointer = event.pointerId
  ;(event.currentTarget as HTMLElement).setPointerCapture(pointer)
  follow()
  aim(event)
}
function release(event: PointerEvent) {
  if (event.pointerId !== pointer) return
  pointer = undefined
  rest()
}

function retry() {
  failed.value = false
  imageKey.value++
}

defineExpose({ visit, halt, focusMap })
</script>

<template>
  <div class="village" :class="{ night, close }">
    <div ref="viewport" class="viewport" tabindex="0" role="region" aria-label="小镇地图，点路牌前往，也可用方向键或 WASD 移动，回车进入"
      @keydown="keys" @pointerdown="down" @pointermove="pan" @pointerup="up" @pointercancel="up"
      @lostpointercapture="up" @click="click" @dragstart.prevent>
      <div class="world" :style="boardStyle">
        <img :key="picture + imageKey" class="landscape" :src="picture" :alt="night ? '灯火下的摸鱼小镇' : '溪流两岸的摸鱼小镇'" draggable="false"
          @load="ready = true" @error="failed = true">
        <div v-if="state.weather !== 'sun'" class="overcast" :class="{ rain: state.weather === 'rain' }" aria-hidden="true" />
        <TownArt v-if="state.pinwheel" name="pinwheel" class="windmill" />
        <svg v-if="end" class="trail" :viewBox="'0 0 ' + width + ' ' + height" fill="none" stroke-linecap="round" aria-hidden="true">
          <polyline :points="trail" stroke="#774017" stroke-width="9" stroke-opacity=".57" stroke-dasharray="1 18" />
          <polyline :points="trail" stroke="#fff7c1" stroke-width="5" stroke-dasharray="1 18" />
          <ellipse :cx="end.x" :cy="end.y" rx="23" ry="11" stroke="#fff8da" stroke-width="5" fill="#ffb132a8" />
        </svg>
        <button v-for="stop in townStops" :key="stop" :data-stop="stop" type="button"
          v-show="visible(places[stop])" :aria-label="'走到' + places[stop].name"
          :class="{ active: stop === here, chosen: stop === destination }"
          :style="coords(places[stop])" class="sign">
          <span>
            <img v-if="stop === 'delivery' && car && car !== failedCar" :key="car" class="station-car" :src="car" :alt="state.parking?.name"
              draggable="false" @error="failedCar = ($event.currentTarget as HTMLImageElement).src">
            {{ places[stop].name }}<i v-if="work.has(stop)" aria-hidden="true" />
          </span>
        </button>
        <div v-if="companion" class="walking-pet" :style="{ ...coords(follower), zIndex: follower.y > position.y ? 5 : 3 }">
          <PetAnimation :key="companion.id" :species="companion.species" :image="'/images/pets/' + companion.species + '.webp'"
            :alt="companion.name + '在身边'" :action="moving ? 'explore' : 'idle'" />
        </div>
        <div class="actor" :style="coords(position)" :data-direction="direction">
          <WalkActor :mountain="state.mountain" :direction="direction" :walking="moving && !reduced" :stride="stride" />
          <span v-if="!moving" class="you" aria-hidden="true" />
        </div>
        <div v-if="night && state.season !== '冬' && state.weather !== 'rain' && !reduced" class="fireflies" aria-hidden="true">
          <i v-for="i in 9" :key="i" :style="{ left: (i * 37 % 87 + 5) + '%', top: (i * 29 % 53 + 40) + '%', animationDelay: -i * .6 + 's' }" />
        </div>
      </div>
    </div>
    <div class="tools">
      <button type="button" :title="night ? '看白天' : '看夜景'" :aria-label="night ? '看白天' : '看夜景'" @click="emit('light')">
        <PetIcon :name="night ? 'wake' : 'rest'" /><span>{{ night ? '白天' : '夜景' }}</span>
      </button>
      <button type="button" :title="close ? '查看全景' : '跟随人物'" :aria-label="close ? '查看全景' : '跟随人物'" @click="toggleZoom">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6"/><path v-if="!close" d="M10 7v6"/>
        </svg>
        <span>{{ close ? '全景' : '跟随' }}</span>
      </button>
      <button type="button" v-if="close && origin" title="回到人物" aria-label="回到人物" @click="follow(); focusMap()">
        <PetIcon name="outing" />
      </button>
    </div>
    <div v-if="close" class="joystick" title="按住拖动行走" aria-hidden="true" @pointerdown.prevent="grab" @pointermove="aim"
      @pointercancel="release" @pointerup="release" @lostpointercapture="release">
      <span :style="{ transform: 'translate(' + 65 * stick.x + '%,' + 65 * stick.y + '%)' }" />
    </div>
    <button v-if="moving && end" type="button" class="stop-walk" @click="halt">
      <span aria-hidden="true" />停下
    </button>
    <div v-if="!ready" class="wait" role="status">
      <span v-if="!failed">正在铺开地图…</span>
      <button v-else type="button" @click="retry">图片没加载成功，点此重试</button>
    </div>
  </div>
</template>
<style scoped>
.village {
  position: relative; isolation: isolate; background: #788f4c; touch-action: manipulation;
  --gold: #ffd480; --wood: #693815; --paper: #fff8e4; color: #553314;
}
.village.night { background: #103041; }
.viewport { position: absolute; inset: 0; overflow: clip; cursor: crosshair; user-select: none; outline: none; }
.viewport:focus-visible::after {
  content: ''; position: absolute; inset: 0; border: 3px solid #ffe597; z-index: 10; pointer-events: none;
}
.close .viewport { touch-action: none; cursor: grab; }
.close .viewport:active { cursor: grabbing; }
.world { position: absolute; top: 0; left: 0; will-change: transform; touch-action: inherit; }
.landscape,.trail,.fireflies { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.world img { display: block; -webkit-user-drag: none; user-select: none; }
.station-car {
  position: absolute; top: 50%; left: -4px; height: 128%; aspect-ratio: 1; translate: -86% -50%; border-radius: 50%;
  box-shadow: 0 1px #723f23; border: 1px solid #704421; background: #fff3db;
}
.windmill { position: absolute; left: 12.6%; top: 68%; width: 4.8%; filter: drop-shadow(0 1px 2px #32251455); }
.overcast { position: absolute; inset: 0; background: #33475f21; pointer-events: none; overflow: hidden; }
.rain { background: #223f6061; }
.rain::after {
  content: ''; position: absolute; inset: -60px;
  background: linear-gradient(102deg, transparent 48%, #e7f6ff70 50%, transparent 52%) 0 0 / 42px 16px;
  mask-image: repeating-linear-gradient(0deg, #0002, #0008 9px, transparent 14px, transparent 47px);
  animation: shower .45s linear infinite;
}
@keyframes shower { to { transform: translate(-10px, 47px); } }
.sign {
  display: grid; place-items: center; position: absolute; z-index: 2; width: 18%; height: 14%; min-height: 44px;
  translate: -50% -50%; white-space: nowrap; border-radius: 10px; outline: none !important;
}
.sign span {
  display: inline-block; padding: 4px 12px; position: relative; white-space: nowrap;
  font: 900 clamp(13px, 1.2vw, 16px)/1.45 var(--town-title); letter-spacing: .045em;
  color: #4a2b10; background: linear-gradient(#fffcec, #ffedc9); border-radius: 6px; border: 1.5px solid var(--wood);
  box-shadow: 0 2px 0 #773f1e, 0 3px 9px #2e1d1254, inset 0 0 0 2px #fff6dd, inset 0 0 0 3px #e6c58b;
}
.sign.active span, .sign.chosen span {
  color: #fff9de; background: #195e4a; border-color: #133f30;
  box-shadow: 0 2px 0 #143628, 0 3px 9px #2e1d1254, inset 0 0 0 2px #195e4a, inset 0 0 0 3px #b8c591;
}
.sign.chosen span { background: #ab431e; box-shadow: 0 2px 0 #702910, inset 0 0 0 2px #fff5d2; border-color: #702910; }
.sign:focus-visible span { outline: 3px solid #ffdd66; outline-offset: 3px; }
.sign span i {
  position: absolute; top: -4px; right: -4px; border-radius: 50%; width: 11px; height: 11px;
  background: #e44d24; border: 2px solid #fffae7; box-shadow: 0 1px 3px #512a15a8;
}
.actor, .walking-pet { position: absolute; pointer-events: none; width: 7.8%; aspect-ratio: 1; translate: -50% -94%; z-index: 4; }
.actor canvas, .walking-pet .pet-animation { width: 100%; height: 100%; display: block; filter: drop-shadow(0 2px 1px #47241255); }
.actor::before, .walking-pet::before {
  content: ''; position: absolute; bottom: 0; left: 23%; width: 54%; height: 13%; border-radius: 50%;
  background: #562e143d; box-shadow: 0 0 4px #341b1024;
}
.actor::before { border: 2px solid #fffdc9; background-color: #e59f334d; }
.walking-pet { width: 4.4%; }
.you {
  position: absolute; left: 50%; top: -3%; translate: -50% -50%; width: 14%; aspect-ratio: 1;
  background: #ffc23f; rotate: 45deg; border: 1.5px solid #fffad6; border-radius: 3px;
  box-shadow: 0 1px 4px #653313a8;
}
.tools,.stop-walk {
  position: absolute; z-index: 8; right: 15px; display: flex; align-items: center; gap: 4px; padding: 3px;
  box-shadow: 0 2px 0 #804a21ad, 0 4px 10px #291b182b; border-radius: 24px;
  background: var(--paper); border: 1px solid #ba8248;
}
.tools { top: 15px; }
.tools span { display: none; }
.tools button { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%; }
.tools svg { width: 20px; height: 20px; }
.stop-walk { bottom: 14px; min-height: 42px; padding: 6px 16px; font-weight: 700; gap: 8px; }
.stop-walk span { display: block; width: 11px; height: 11px; border-radius: 2px; background: #ae411c; }
.joystick {
  position: absolute; z-index: 8; left: 6%; bottom: 6%; touch-action: none; cursor: grab;
  width: clamp(74px, 21%, 98px); aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center;
  border: 2px solid #fff7d5c9; background: #211e164c; box-shadow: inset 0 0 16px #291e1454, 0 2px 4px #291e1440;
}
.joystick:active { cursor: grabbing; }
.joystick span { width: 43%; aspect-ratio: 1; background: #fff6daf0; box-shadow: 0 3px 4px #362c1554; border-radius: 50%; }
.wait { position: absolute; inset: 0; background: var(--town-paper); color: var(--town-green); display: grid; place-items: center; z-index: 7; }
.wait button { text-decoration: underline; font-weight: 700; padding: 10px; }
.fireflies i {
  position: absolute; width: 3px; height: 3px; border-radius: 100%; box-shadow: 0 0 7px 2px #feef52;
  background-color: #fff9a7; animation: glint 5.3s ease-in-out infinite; opacity: 0;
}
@keyframes glint {
  0% { transform: translateY(12px); }
  50% { opacity: .92; transform: translate(5px, -2px); }
  100% { transform: translate(-5px, -20px); }
}
@media (hover: hover) {
  .tools button:hover { background: #efdeb8; }
  .sign:hover span { outline: 2px solid #fff1a6; outline-offset: 1px; }
}
@media (prefers-reduced-motion: no-preference) {
  .sign span { transition: transform .18s; }
  .sign:active span { transform: translateY(2px); }
}
@media (max-width: 1080px) {
  .tools { right: 8px; top: 100%; padding: 0; background: none; border: none; box-shadow: none; color: #fff7df; }
  .tools span { display: inline; }
  .tools button { width: auto; min-width: 34px; height: 43px; border-radius: 8px; display: flex; gap: 5px; padding: 0 8px; font-size: 13px; }
  .tools button:hover { background: #ffffff15; }
  .tools svg { height: 17px; width: 17px; }
}
@media (max-width: 940px), (max-width: 1080px) and (max-height: 500px) {
  .village:not(.close) .station-car { display: none; }
  .tools { right: 7px; gap: 1px; }
  .tools button { padding: 0 6px; }
  .village:not(.close) .sign span { padding: 4px 6px; font-size: 12px; line-height: 1.4; letter-spacing: 0; }
  .village:not(.close) .sign:is([data-stop="valley"],[data-stop="delivery"]) span { translate: 0 -6px; }
  .village:not(.close) .actor { width: 10%; }
  .village:not(.close) .walking-pet { width: 5.5%; }
  .village:not(.close) .stop-walk { bottom: 5px; right: 5px; min-height: 32px; font-size: 12px; }
}
@media (max-width: 360px), (max-width: 1080px) and (max-height: 500px) {
  .tools { right: 3px; }
  .tools button { padding: 0 5px; gap: 3px; font-size: 12px; }
}
</style>
