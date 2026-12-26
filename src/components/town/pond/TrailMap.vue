<script setup lang="ts">
import { computed } from 'vue'
import { trailSpots, trailStories, type Trail, type TrailPage, type TrailSpot, type TrailStory } from '@/api/v3-town-trail'
import PetIcon from '@/components/pets/PetIcon.vue'
import { landscape } from '../walk/landscape'
import { places, scenes } from './trail'
import TrailArt from './TrailArt.vue'
import TrailCompanion from './TrailCompanion.vue'

const props = defineProps<{
  trail: Trail; story: TrailStory; memory?: TrailPage; blocked: boolean; paused: boolean
}>()
const emit = defineEmits<{ choose: [story: TrailStory]; step: [spot: TrailSpot] }>()
const run = computed(() => props.trail.active)
const steps = computed(() => run.value?.steps ?? props.memory?.steps ?? [])
const line = computed(() => steps.value.map(s => places[s].x + ',' + places[s].y).join(' '))
const pet = computed(() => run.value?.petId && run.value.clue ? props.trail.pet : null)
const missed = computed(() => run.value?.miss && places[run.value.miss].name)
const found = computed(() => new Set(props.trail.pages.map(p => p.story)))

function pin(place: { x: number; y: number }) {
  return { left: place.x + '%', top: place.y + '%' }
}

function mark(spot: TrailSpot) {
  if (steps.value.includes(spot)) return '第 ' + (steps.value.indexOf(spot) + 1) + ' 站，' + places[spot].name
  return places[spot].name + (run.value?.miss === spot ? '，这里没找到' : '')
}

// 用左右键在可选地点间循环，保留 Tab 离开地图。当前焦点可能刚变成「已走过」。
function move(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || props.blocked) return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  const map = event.currentTarget as HTMLElement
  const buttons = [...map.querySelectorAll('button')]
  const index = buttons.findIndex(button => button === event.target)
  if (index < 0) return
  event.preventDefault()
  const step = event.key === 'ArrowLeft' ? -1 : 1
  for (let i = 1; i <= buttons.length; i++) {
    const next = buttons[(index + step * i + buttons.length) % buttons.length]!
    if (!next.disabled && next.getAttribute('aria-disabled') !== 'true') {
      next.focus()
      break
    }
  }
}

function canVisit(spot: TrailSpot) {
  return run.value?.clue && !props.blocked && !steps.value.includes(spot) && run.value.miss !== spot
}
</script>

<template>
  <div class="trail-map" :class="{ rain: story === 'rain' }" @keydown="move">
    <span v-if="!memory" class="key-help" aria-hidden="true">← → 切换{{ run ? '地点' : '故事' }}</span>
    <img class="trail-picture" :src="landscape('夏', story === 'letter')" width="1536" height="1024" alt="" draggable="false">
    <template v-if="run || memory">
      <svg v-if="line" class="trail-line" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline class="shadow" :points="line" vector-effect="non-scaling-stroke" />
        <polyline :points="line" vector-effect="non-scaling-stroke" />
      </svg>
      <template v-for="spot in trailSpots" :key="spot">
        <button v-if="run" type="button" class="spot" :class="{ visited: steps.includes(spot), missed: run.miss === spot }"
          :style="pin(places[spot])" :aria-label="mark(spot)" :aria-disabled="!canVisit(spot)"
          @click="canVisit(spot) && emit('step', spot)">
          <span>
            <b v-if="steps.includes(spot)">{{ steps.indexOf(spot) + 1 }}</b>
            <PetIcon v-else-if="run.miss === spot" name="close" />
            {{ places[spot].name }}
          </span>
        </button>
        <div v-else-if="steps.includes(spot)" class="spot visited" :style="pin(places[spot])" aria-hidden="true">
          <span><b>{{ steps.indexOf(spot) + 1 }}</b>{{ places[spot].name }}</span>
        </div>
      </template>
    </template>
    <template v-else>
      <svg class="trail-line" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M24 54 Q31 22 53 32 T75 66" vector-effect="non-scaling-stroke" />
      </svg>
      <button v-for="(key, index) in trailStories" :key="key" type="button" class="episode"
        :style="pin(scenes[key])" :aria-pressed="key === story"
        :disabled="blocked || (index > 0 && !found.has(trailStories[index - 1]!))"
        @click="emit('choose', key)">
        <TrailArt :story="key" class="object" />
        <span>
          <PetIcon v-if="index > 0 && !found.has(trailStories[index - 1]!)" name="lock" />
          <PetIcon v-else-if="found.has(key)" name="check" />
          {{ scenes[key].title }}
        </span>
      </button>
    </template>
  </div>
  <div class="trail-caption" :class="{ walking: run }" role="status" aria-atomic="true">
    <TrailCompanion v-if="pet && run" class="speaker" :pet="pet" :active="!paused"
      :action="run.route === 'track' ? 'explore' : 'study'" :step="steps.length" />
    <TrailArt v-else :story="story" class="speaker" />
    <div>
      <strong v-if="run">{{ run.clue ? '第 ' + (steps.length + 1) + ' 站 · 点地图找线索' : '伙伴暂时不能同行' }}</strong>
      <strong v-else>{{ memory ? '船工的回话' : '船工' }}</strong>
      <p v-if="run">{{ run.clue || '可以等原来的伙伴空闲再刷新，也可以改为步行，脚印会保留。' }}</p>
      <p v-else-if="memory">{{ memory.petName ? '“下次再来，我给小家伙留个靠水的位置。”' : '“你看，走过的地方都连起来了。下回换条路试试？”' }}</p>
      <p v-else>{{ scenes[story].voice }}</p>
      <p v-if="run?.hint" class="hint">{{ missed }}没找到。{{ run.hint }}</p>
    </div>
  </div>
</template>

<style scoped>
.trail-map {
  position: relative; isolation: isolate; min-height: 0; container-type: inline-size;
  background: #407662; color: #402b18;
}
.key-help { display: none; }
.trail-map:has(button:focus-visible) .key-help {
  position: absolute; top: 8px; right: 8px; display: block; pointer-events: none;
  font-size: 12px; font-weight: 600; color: #fff9e6; background: #133f3aeb;
  border-radius: 8px; padding: 4px 8px;
}
.trail-picture, .trail-line, .trail-map::after {
  position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;
}
.trail-picture { z-index: -2; }
.trail-map::after {
  content: ""; z-index: -1;
  background: linear-gradient(#17321a24, transparent 28%, transparent 75%, #05271438);
}
.rain .trail-picture { filter: saturate(.8) brightness(.89); }
.rain::after {
  background: repeating-linear-gradient(108deg, transparent 0 30px, #b5def339 31px, transparent 32px 52px),
    linear-gradient(#497c9a78, #39697c26 55%, #05243d35);
}
.trail-line { fill: none; stroke: #fff6c1; stroke-width: 4; stroke-dasharray: 4 9; stroke-linecap: round; filter: drop-shadow(0 1px 2px #39220c); }
.trail-line .shadow { stroke: #553c2290; stroke-width: 6; stroke-dasharray: none; }
.episode, .spot {
  position: absolute; translate: -50% -50%; display: grid; justify-items: center; align-content: center;
  width: max-content; min-width: 44px; border-radius: 20px; min-height: 44px;
}
.trail-map button:focus-visible { outline: 3px solid white; box-shadow: 0 0 0 6px #174d39; }
.episode .object {
  height: auto; width: clamp(56px, 13cqw, 124px); aspect-ratio: 1; object-fit: contain;
  filter: drop-shadow(0 5px 3px #4020017a); transition: transform .2s;
}
.episode:disabled .object { filter: brightness(.84) saturate(.62) drop-shadow(0 4px 3px #4020019c); }
.episode > span:last-child, .spot > span {
  display: inline-flex; justify-content: center; align-items: center; gap: 5px; padding: 5px 13px;
  background: #fff4d8; color: #4e341a; border-radius: 24px; border: 2px solid #bc8146;
  box-shadow: inset 0 0 0 1px #fff8dd, 0 2px 0 #78482e, 0 4px 8px #48271357;
  font-size: clamp(13px, 1.95cqw, 16px); font-weight: 750;
}
.episode > span:last-child { z-index: 1; margin-top: -4px; }
.episode:disabled > span:last-child { color: #ffefd5; background: #34322de8; border-color: #d3c2a2; box-shadow: 0 3px 6px #3f2a1a69; }
.episode svg, .spot svg { width: 1em; height: 1em; }
.episode[aria-pressed=true] .object { filter: drop-shadow(0 0 10px #ffef8c) drop-shadow(0 4px 1px #735024ad); }
.episode[aria-pressed=true] > span:last-child, .spot.visited span {
  border-color: #ffda80; color: #fff5d8; background: #155c4a; box-shadow: 0 2px 0 #103f37, 0 4px 8px #001e1a69;
}
.spot[aria-disabled=true] { cursor: default; }
.spot.missed > span { color: white; background: #8b472f; border-color: #ffcd91; box-shadow: 0 2px 0 #653321; }
.spot b { display: grid; place-content: center; width: 1.4em; height: 1.4em; border-radius: 50%; background: #ffeeba; color: #165646; }
@media (hover: hover) {
  .episode:hover:enabled .object { transform: translateY(-4px); }
  .spot[aria-disabled=false]:hover span { background: #ffe295; }
}
@media (prefers-reduced-motion: reduce) {
  .episode .object { transition: none; }
  .episode:hover:enabled .object { transform: none; }
}
.trail-caption {
  background: #143e39; color: #fff9e6; display: flex; align-items: center; gap: clamp(12px, 1.5vw, 22px);
  padding: clamp(14px, 1.4vw, 22px) clamp(16px, 2.2vw, 32px); line-height: 1.7; overflow-wrap: anywhere;
}
.trail-caption .speaker {
  height: auto; width: clamp(52px, 6vw, 80px); flex: none; object-fit: contain; filter: drop-shadow(0 3px 6px #061e19a6);
}
.trail-caption strong { color: #ffd98d; font-size: 13px; }
.trail-caption p { font-size: clamp(15px, 1.12vw, 17px); }
.trail-caption .hint { font-size: 14px; color: #b6f7d6; }
@media (min-width: 941px) {
  /* 给找错时的第二行提示留出位置，地图上的地点不会跟着提示上下跳。 */
  .trail-caption.walking { min-height: calc(78px + clamp(28px, 2.8vw, 44px)); }
}
@media (max-width: 940px) {
  .trail-map { aspect-ratio: 1.5; }
  .trail-caption { padding: 12px 16px; }
}
@container (max-width: 465px) {
  .episode > span:last-child, .spot > span { padding: 4px 8px; gap: 3px; }
  .episode .object { width: 16cqw; }
}
@media (max-width: 465px) {
  .trail-map { aspect-ratio: 1.27; }
  .trail-caption { padding: 10px 12px; gap: 10px; }
  .trail-caption p { font-size: 14px; }
  .trail-caption .speaker { width: 42px; }
}
@container (max-width: 343px) {
  .episode > span:last-child, .spot > span { font-size: 12px; padding: 4px 6px; }
}
</style>
