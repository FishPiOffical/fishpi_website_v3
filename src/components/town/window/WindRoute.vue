<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { windStops, type WindSound, type WindStop, type WindWalk } from '@/api/v3-town-window'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { places } from '../walk/guide'
import { landscape } from '../walk/landscape'
import { doors, height, pathTo, width } from '../walk/paths'
import { ribbons } from './gallery'

const clues = {
  wheel: ['溪水淋上木板，吱呀一圈，又一圈。', '左上角的菜畦旁，有架大水车。'],
  leaves: ['风掠过细长的叶子，空心的竹节轻轻相碰。', '越过北边的山门，就走进了竹林。'],
  hooves: ['蹄子敲着石板路，驮着一袋袋信跑远了。', '往右上方找，送信的马在那儿歇脚。'],
  oar: ['咚，木桨碰上了船舷。又一桨，水面漾开了。', '小船停在下游，顺着河水往下看。'],
  wok: ['哧啦，新菜落进热油，铁铲刮过锅底。', '河的右岸有一排挂着红灯的摊子。'],
}
const props = defineProps<{ walk: WindWalk; paused: boolean }>()
const game = useTownStore()
const selected = ref<WindSound>(props.walk.miss || props.walk.sounds[0]!)
const clue = computed(() => clues[selected.value]!)
const last = computed(() => props.walk.steps.at(-1) ?? 'home')
const path = computed(() => {
  let here = doors.home
  const points = [here]
  for (const step of props.walk.steps) {
    points.push(...pathTo(here, doors[step]))
    here = doors[step]
  }
  return points.map(p => p.x + ',' + p.y).join(' ')
})
const ringing = ref(false)
const failed = ref(false)
let clip: HTMLAudioElement | undefined
function stop() {
  if (!clip) return
  const audio = clip
  clip = undefined
  audio.onended = audio.onerror = null
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
  ringing.value = false
}
function hidden() {
  if (document.hidden) stop()
}
async function listen() {
  if (clip) return stop()
  if (props.paused || document.hidden) return
  if (typeof Audio === 'undefined') { failed.value = true; return }
  const audio = new Audio('/sounds/town/' + selected.value + '.mp3')
  clip = audio
  ringing.value = true
  failed.value = false
  const fail = () => {
    if (clip !== audio) return
    stop()
    failed.value = true
  }
  audio.onended = () => { if (clip === audio) stop() }
  audio.onerror = fail
  try { await audio.play() } catch { fail() }
}
function go(place: WindStop) {
  if (game.blocked || props.paused || props.walk.steps.includes(place)) return
  stop()
  void game.submit('window-step', { sound: selected.value, stop: place })
}
watch(selected, () => { stop(); failed.value = false })
watch(() => props.walk, walk => { selected.value = walk.miss || walk.sounds[0]! })
watch(() => props.paused, value => { if (value) stop() })
onMounted(() => document.addEventListener('visibilitychange', hidden))
onBeforeUnmount(() => {
  stop()
  document.removeEventListener('visibilitychange', hidden)
})
</script>

<template>
  <div class="window-scene wind-map" role="group" aria-label="雪夜地图，选择下一站">
    <img :src="landscape('冬', true)" width="1536" height="1024" alt="">
    <svg v-if="walk.steps.length" viewBox="0 0 1536 1024" aria-hidden="true">
      <polyline :points="path" stroke="#643513" stroke-width="16" />
      <polyline :points="path" stroke="#fff3a4" stroke-width="10" stroke-dasharray="9 22" />
    </svg>
    <span class="you" aria-hidden="true" :style="{ left: doors[last].x / width * 100 + '%', top: doors[last].y / height * 100 + '%' }"></span>
    <button v-for="id in windStops" :key="id" type="button" class="sign"
      :style="{ left: places[id].x / width * 100 + '%', top: id === 'pond' ? 'min(89%, 100% - 24px)' : places[id].y / height * 100 + '%' }"
      :aria-disabled="game.blocked || walk.steps.includes(id)" :class="{ reached: walk.steps.includes(id) }"
      :aria-label="places[id].name + (walk.steps.includes(id) ? '，已到过' : '')" @click="go(id)">
      <span><PetIcon v-if="walk.steps.includes(id)" name="check" />{{ places[id].name }}</span>
    </button>
  </div>
  <section class="window-sheet directions">
    <div class="window-title" aria-live="polite" aria-atomic="true">
      <small>听风辨路　·　第 {{ walk.steps.length + 1 }} 站 / 3</small>
      <h1>{{ ['风从哪儿来？', '岔路上有两股风', '谁在等你的画？'][walk.steps.length] }}</h1>
      <p>{{ [ribbons[walk.ribbon].line, '选一股风跟过去，遇见的街坊也会不同。', '循着最后一声，去找收画的人。'][walk.steps.length] }}</p>
    </div>
    <div class="listen-panel">
      <div v-if="walk.sounds.length > 1" class="wind-choice" role="group" aria-label="选择风向">
        <button v-for="(sound, i) in walk.sounds" :key="sound" type="button"
          :aria-pressed="selected === sound" @click="selected = sound">{{ i ? '右边的风' : '左边的风' }}</button>
      </div>
      <button type="button" class="play-clue" @click="listen">
        <svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-linecap="round" stroke-width="1.9" fill="none" aria-hidden="true">
          <path d="M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4"/>
        </svg>
        {{ ringing ? '停止播放' : '听一听' }}
      </button>
      <p class="clue" aria-live="polite">{{ clue[0] }}</p>
      <p v-if="failed" role="status" class="tip">暂时播放不了，可以按文字找路。</p>
    </div>
    <p v-if="walk.miss === selected" class="tip" role="status">再找找，{{ clue[1] }}</p>
    <p v-else class="map-help">点地图上的地名，找出这段声音的来处。</p>
    <ol class="footprints" aria-label="已经走过的路">
      <li v-for="i in 3" :key="i" :class="{ reached: i <= walk.steps.length }">
        {{ walk.steps[i-1] ? places[walk.steps[i-1]!].name : '第' + i + '站' }}
      </li>
    </ol>
  </section>
</template>

<style scoped>
.wind-map { container-type: inline-size; }
.wind-map > svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
.sign {
  position: absolute; translate: -50% -50%; display: grid; place-items: center;
  min-height: 44px; font-weight: 800; font-size: clamp(12px, 3.5cqw, 17px); white-space: nowrap;
}
.sign span {
  border-radius: 6px; color: #4e3017; background: linear-gradient(#fff9df, #f4d9a3);
  border: 1px solid #834c23; box-shadow: 0 2px #673515, 0 4px 6px #15233788, inset 0 0 0 2px #fff1cf;
  padding: clamp(5px, 1.2cqw, 8px) clamp(7px, 2.2cqw, 16px); display: flex; align-items: center;
}
.sign[aria-disabled="false"]:is(:hover,:focus-visible) span { background: #fff7bd; transform: translateY(-2px); }
.sign.reached span { background: #23594d; color: white; border-color: #f9c472; box-shadow: 0 2px #112b27; }
.sign.reached svg { width: 1em; }
.sign[aria-disabled="true"] { cursor: default; }
.you { position: absolute; translate: -50% -50%; width: clamp(12px, 2.4cqw, 21px); aspect-ratio: 1; border: 3px solid white;
  border-radius: 50%; background: #d44929; box-shadow: 0 0 0 5px #ffd05194, 0 0 24px 6px #ffb642; }
.listen-panel { display: grid; justify-items: center; gap: 12px; padding-block: 16px; border-block: 1px dashed var(--thread); }
.wind-choice { display: flex; gap: 8px; width: 100%; }
.wind-choice button { flex: 1; border: 1px solid var(--thread); min-height: 44px; border-radius: 8px; font-weight: bold; }
.wind-choice [aria-pressed="true"] { border-color: var(--deep); background: #e0ebe8; color: var(--deep); }
.play-clue { min-height: 45px; min-width: 128px; padding: 0 22px; border-radius: 40px; display: flex; align-items: center; justify-content: center;
  gap: 6px; font-weight: 800; color: white; background: var(--deep); }
.play-clue:hover { background: #1f4554; }
.clue { text-align: center; font: 700 clamp(17px, 2vw, 21px)/1.7 var(--town-title); text-wrap: balance; }
.map-help, .tip { text-align: center; color: var(--ink-soft); }
.tip { color: var(--vermillion); }
.footprints { display: flex; align-items: center; padding: 0; list-style: none; margin: 0; font-size: 13px; color: var(--ink-soft); }
.footprints li { display: flex; align-items: center; flex: 1; gap: 8px; }
.footprints li:not(:last-child)::after { content: ""; flex: 1; margin-right: 8px; border-top: 1px solid var(--thread); }
.footprints li:last-child { flex: none; }
.footprints .reached { color: var(--deep); font-weight: bold; }
@media (max-width: 860px) {
  .directions .window-title p, .footprints { display: none; }
  .listen-panel { padding-block: 10px; gap: 9px; }
}
</style>
