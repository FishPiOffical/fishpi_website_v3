<script setup lang="ts">
import { computed, ref } from 'vue'
import bamboo from '@/assets/cultivation-portraits/bamboo.webp'
import fisher from '@/assets/cultivation-portraits/fisher.webp'
import { wardrobeOutfits } from '@/components/cultivation/paperDoll'
import { cultivationImageCss } from '@/utils/cultivationImages'

const emit = defineEmits<{ compare: [] }>()
const outfits = [
  { key: 'bamboo-traveler', image: bamboo, detail: '青竹纹披风、交领行袍' },
  { key: 'fisher', image: fisher, detail: '竹编斗笠、烟波蓑衣' },
] as const
const views = { full: '全身立绘', face: '面容特写', map: '地图小像' } as const
const selected = ref<(typeof outfits)[number]['key']>('bamboo-traveler')
const framing = ref<keyof typeof views>('full')
const stops = [{ x: 1, y: 3 }, { x: 2, y: 2 }, { x: 3, y: 1 }]
const position = ref(1)
function tilePosition(index: number) {
  const stop = stops[index]!
  return { left: (stop.x + .5) * 20 + '%', top: (stop.y + .5) * 20 + '%' }
}
const outfit = computed(() => outfits.find(row => row.key === selected.value)!)
const name = computed(() => wardrobeOutfits[outfit.value.key].name)
const backdrops = {
  '--pavilion': cultivationImageCss('wardrobe-pavilion.webp'),
  '--valley': cultivationImageCss('map-0.webp'),
}
const compare = ref<HTMLButtonElement>()
defineExpose({ focusCompare: () => compare.value?.focus() })
</script>

<template>
  <article class="cultivation fp-page portrait-study">
    <header class="portrait-header">
      <div><p class="place">洞府衣橱 · 本地样板</p><h1>人物立绘</h1></div>
      <button ref="compare" type="button" class="compare" @click="emit('compare')">看看上一版 <span aria-hidden="true">↗</span></button>
    </header>

    <div class="gallery" :style="backdrops">
      <figure class="portrait-stage" :data-view="framing">
        <img v-if="framing === 'full'" class="full-art" :src="outfit.image" :alt="name + '全身立绘'">
        <img v-else-if="framing === 'face'" class="face-art crop" :src="outfit.image" :alt="name + '面容特写'">
        <template v-else>
          <span class="map-name">青竹谷 <small>点选落点移动</small></span>
          <button v-for="(stop, index) in stops" :key="index" type="button" class="map-stop"
            :aria-pressed="position === index" :aria-label="`移至第 ${stop.x + 1} 列第 ${stop.y + 1} 行`"
            :style="tilePosition(index)" @click="position = index"></button>
          <span class="map-pin" :style="tilePosition(position)"><span class="pin-frame">
            <img class="crop" :src="outfit.image" :alt="name + '地图头像'">
          </span></span>
        </template>
      </figure>

      <aside class="portrait-desk" aria-label="立绘试穿">
        <div class="outfit-heading" aria-live="polite">
          <h2>{{ name }}</h2>
          <p>{{ outfit.detail }}</p>
        </div>
        <fieldset class="outfit-list">
          <legend>整套衣装</legend>
          <label v-for="row in outfits" :key="row.key" :class="{ chosen: selected === row.key }">
            <span class="sample"><img class="crop" :src="row.image" alt=""></span>
            <span>{{ wardrobeOutfits[row.key].name }}</span>
            <input v-model="selected" type="radio" name="portrait-outfit" :value="row.key" :aria-label="wardrobeOutfits[row.key].name">
          </label>
        </fieldset>
        <fieldset class="view-list">
          <legend>取景</legend>
          <label v-for="(title, key) in views" :key="key" :class="{ chosen: framing === key }">
            <input v-model="framing" type="radio" name="portrait-framing" :value="key">{{ title }}
          </label>
        </fieldset>
      </aside>
    </div>
  </article>
</template>

<style scoped>
.portrait-study.fp-page { max-width: 66rem; padding: clamp(1rem, 2.5vw, 2rem); }
.portrait-header, .outfit-list label, .view-list label { display: flex; align-items: center; }
.portrait-header { justify-content: space-between; gap: .8rem; margin: 0 0 1.15rem; }
.portrait-header .place { margin: 0 0 .23rem; font-size: .8rem; letter-spacing: .14em; color: var(--cult-jade); }
.portrait-header h1 { margin: 0; font: 600 clamp(1.8rem, 3.5vw, 2.7rem)/1.16 var(--cult-display); }
.portrait-header .compare { padding: .45rem 0 .45rem .5rem; border: 0; background: transparent; color: var(--cult-jade); }
.compare span { margin-left: .18rem; }
.gallery { display: grid; grid-template-columns: minmax(0, 1fr) minmax(13rem, 17rem); gap: clamp(1rem, 2.5vw, 2rem); }
.portrait-stage { position: relative; isolation: isolate; margin: 0; min-width: 0; height: clamp(24rem, 66vh, 40rem); overflow: hidden;
  border: 1px solid var(--cult-line); border-radius: .35rem;
  background: linear-gradient(125deg, #f9f2dae0, #fbf6e6b3 52%, #dce3ccd9), var(--pavilion) center / cover, #eeebde; }
.portrait-stage[data-view=full] { display: grid; place-items: center; }
.full-art { display: block; width: 100%; height: 100%; min-height: 0; padding: .55rem; box-sizing: border-box; object-fit: contain; }
.crop { position: absolute; top: 44%; left: 50%; height: auto; max-width: none;
  transform: translate(-52.5%, -8.8%); }
.face-art { width: min(220%, 65rem); top: 32%; }
.portrait-stage[data-view=map] { background: var(--valley) center / cover, #cbd3b6; }
.map-name { position: absolute; inset: .8rem auto auto .8rem; padding: .3rem .65rem; border: 1px solid #c5b584;
  color: #233f33; background: #f8f2daeb; font: 600 1.1rem var(--cult-display); }
.map-name small { display: inline; margin-inline-start: .35rem; color: #435549; font: 400 .8rem sans-serif; }
.portrait-stage button.map-stop { position: absolute; transform: translate(-50%, -50%); display: grid; place-items: center;
  width: 2.5rem; height: 2.5rem; padding: 0; border-radius: 50%; background: #f8f2dad6; border: 1px solid #746642; }
.map-stop::after { content: ''; width: .45rem; aspect-ratio: 1; border: 1px solid #355b4a; transform: rotate(45deg); }
.portrait-stage .map-stop[aria-pressed=true] { background: #d4e4ceeb; border-color: #315d47; }
.map-pin { position: absolute; pointer-events: none; transform: translate(-50%, -100%); filter: drop-shadow(0 2px 3px #24372e88); }
@media (prefers-reduced-motion: no-preference) { .map-pin { transition: left .26s ease-out, top .26s ease-out; } }
.map-pin::before { content: ''; position: absolute; left: calc(50% - .4rem); bottom: -.22rem; width: .8rem; aspect-ratio: 1; background: #ba9f64; transform: rotate(45deg); }
.pin-frame { position: relative; display: block; width: 3.35rem; aspect-ratio: 1; overflow: hidden; border: 2px solid #c8ad71; border-radius: 50%; background: #f5edda; }
.pin-frame img { width: 440%; }
.portrait-desk { min-width: 0; align-self: center; }
.outfit-heading { padding-bottom: 1.1rem; }
.outfit-heading h2 { margin: 0; font: 600 clamp(1.65rem, 3vw, 2.3rem)/1.3 var(--cult-display); }
.outfit-heading p { margin: .35rem 0 0; font-size: .9rem; color: var(--cult-reading); }
.portrait-desk fieldset { min-width: 0; margin: 0; padding: .95rem 0; border: 0; border-top: 1px solid var(--cult-line); }
.portrait-desk legend { float: left; width: 100%; padding: 0 0 .65rem; margin: 0; font-weight: 600; color: var(--cult-reading); }
.portrait-desk legend + * { clear: both; }
.outfit-list label { gap: .6rem; margin: 0 0 .45rem; padding: .25rem .6rem .25rem .25rem; border: 1px solid var(--cult-line); border-radius: .25rem; cursor: pointer; }
.outfit-list label:last-child { margin-bottom: 0; }
.outfit-list label.chosen { border-color: var(--cult-jade); background: var(--fp-primary-soft); }
.sample { position: relative; display: block; width: 3rem; height: 3.2rem; overflow: hidden; background: #eae6d4; border-radius: .12rem; }
.sample img { width: 400%; top: 40%; }
.portrait-desk input[type=radio] { appearance: auto; width: 1rem; height: 1rem; padding: 0; accent-color: var(--cult-jade); }
.outfit-list input { margin: 0 0 0 auto; }
.portrait-desk .view-list { padding-bottom: 0; }
.view-list label { display: inline-flex; gap: .25rem; margin: .2rem .4rem .35rem 0; font-size: .88rem; cursor: pointer; }
.view-list input { margin: 0; }
.view-list label.chosen { color: var(--cult-jade); }
@media (max-width: 640px) {
  .gallery { grid-template-columns: minmax(0,1fr); }
  .portrait-stage { height: clamp(23rem, 56vh, 35rem); }
  .portrait-desk { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem 1rem; }
  .outfit-heading { grid-column: 1/-1; padding-bottom: .15rem; }
  .portrait-desk fieldset { padding: .65rem 0; }
  .view-list label { display: flex; padding: .3rem 0; }
}
</style>
