<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import CultivationPortraitStudy from './CultivationPortraitStudy.vue'
import type { CultivationFace, CultivationPaperDoll } from '@/api/v3-cultivation'
import CultivationAvatar from '@/components/cultivation/CultivationAvatar.vue'
import { defaultHairColor, defaultIrisColor } from '@/components/cultivation/faceColors'
import { faceNames, wardrobeOutfits, wearOutfit, type WardrobeOutfit } from '@/components/cultivation/paperDoll'
import { avatarDirections, type AvatarPixelGrid } from '@/components/cultivation/qAvatar'
import { cultivationImageCss } from '@/utils/cultivationImages'
import '@/components/cultivation/cultivation.css'

const outfit = ref<WardrobeOutfit>('bamboo-traveler')
const face = ref<CultivationFace>({ shape: 'heart', skin: 'wheat', hair: 'pony', eyes: 'apricot' })
const look = computed<CultivationPaperDoll>(() => wearOutfit({
  robe: true, hat: false, basket: false, sword: false, face: face.value,
}, outfit.value))
const dye = ref<string>()
const grid = ref<AvatarPixelGrid>(64)
const scene = ref<'wardrobe' | 'map'>('wardrobe')
const facing = ref(avatarDirections.indexOf('s'))
const walking = ref(false)
const directionNames = ['南', '东南', '东', '东北', '北', '西北', '西', '西南']
const grids = [48, 64] as const
const dyes = [
  { name: '原色', color: undefined }, { name: '竹青', color: '#588260' }, { name: '霞红', color: '#aa5156' },
]
const backdrop = cultivationImageCss('wardrobe-pavilion.webp')
const valley = cultivationImageCss('map-0.webp')
const showLegacy = ref(false)
const portraitStudy = ref<InstanceType<typeof CultivationPortraitStudy>>()
const legacyTitle = ref<HTMLHeadingElement>()
async function switchStudy(legacy: boolean) {
  showLegacy.value = legacy
  await nextTick()
  if (legacy) legacyTitle.value?.focus()
  else portraitStudy.value?.focusCompare()
}
function turn(step: number) {
  facing.value = (facing.value + step + avatarDirections.length) % avatarDirections.length
}
</script>

<template>
  <CultivationPortraitStudy v-show="!showLegacy" ref="portraitStudy" @compare="switchStudy(true)" />
  <article v-if="showLegacy" class="cultivation fp-page chibi-study">
    <header class="study-heading">
      <div><p class="place">灵宠修仙 · 衣橱</p><h1 ref="legacyTitle" tabindex="-1">试衣双镜</h1></div>
      <button type="button" @click="switchStudy(false)">返回平面立绘</button>
      <p>两面镜子共用一套装扮，可转身、试走。<br>此处试穿只在本页生效。</p>
    </header>
    <div class="study-layout">
      <section class="mirror-room" aria-label="两种画风对照">
        <div class="spreads" :class="{ 'valley-study': scene === 'map' }" :style="{ '--pavilion': backdrop, '--valley': valley }">
          <figure v-for="mode in ['ink', 'pixel']" :key="mode" class="study-mirror">
            <figcaption><span>{{ mode === 'ink' ? '手绘原画' : '像素小像' }}</span>
              <span v-if="mode === 'pixel'" class="grid-note">{{ grid }} × {{ grid }}</span>
            </figcaption>
            <div class="figure-stage">
              <CultivationAvatar :look="look" :dye="dye" :direction="avatarDirections[facing]" :walking="walking"
                :pixel-grid="mode === 'pixel' ? grid : undefined" :size="scene === 'map' ? 'map' : 'large'" />
            </div>
          </figure>
        </div>
        <div class="study-motion">
          <select v-model="scene" aria-label="试穿场景">
            <option value="wardrobe">衣橱全身镜</option><option value="map">青竹谷地图小像</option>
          </select>
          <div class="turner">
            <button type="button" aria-label="向左转" @click="turn(1)">↶</button>
            <span aria-live="polite">朝{{ directionNames[facing] }}</span>
            <button type="button" aria-label="向右转" @click="turn(-1)">↷</button>
          </div>
          <button type="button" class="walk" :aria-pressed="walking" @click="walking = !walking">{{ walking ? '停下' : '试走' }}</button>
        </div>
      </section>
      <aside class="wardrobe-desk" aria-label="试穿设置">
        <fieldset class="costumes"><legend>整套时装</legend>
          <div class="costume-options">
            <label v-for="(item, key) in wardrobeOutfits" :key="key" :class="{ chosen: outfit === key }">
              <input v-model="outfit" type="radio" name="study-outfit" :value="key" :aria-label="item.name">
              <CultivationAvatar size="small" :pixel-grid="grid" :look="wearOutfit(look, key)" direction="s" aria-hidden="true" />
              <span>{{ item.name }}</span>
            </label>
          </div>
        </fieldset>
        <fieldset><legend>面容与配色</legend>
          <div class="features">
            <label>发型<select v-model="face.hair"><option v-for="(name, key) in faceNames.hair" :key="key" :value="key">{{ name }}</option></select></label>
            <label>眼神<select v-model="face.eyes"><option v-for="(name, key) in faceNames.eyes" :key="key" :value="key">{{ name }}</option></select></label>
            <label>脸型<select v-model="face.shape"><option v-for="(name, key) in faceNames.shape" :key="key" :value="key">{{ name }}</option></select></label>
            <label>肤色<select v-model="face.skin"><option v-for="(name, key) in faceNames.skin" :key="key" :value="key">{{ name }}</option></select></label>
          </div>
          <div class="colors">
            <label>发色<input type="color" :value="face.hairColor ?? defaultHairColor(face.hair)" @input="face.hairColor = ($event.target as HTMLInputElement).value"></label>
            <label>瞳色<input type="color" :value="face.irisColor ?? defaultIrisColor(face.eyes)" @input="face.irisColor = ($event.target as HTMLInputElement).value"></label>
          </div>
          <div v-if="outfit !== 'training'" class="dyes" role="group" aria-label="衣料配色">
            <button v-for="item in dyes" :key="item.name" type="button" :aria-pressed="dye === item.color" @click="dye = item.color">
              <i :style="{ background: item.color ?? '#efe8d1' }"></i>{{ item.name }}
            </button>
          </div>
        </fieldset>
        <fieldset class="grain"><legend>像素精度</legend>
          <label v-for="value in grids" :key="value"><input v-model="grid" type="radio" name="study-grid" :value="value">{{ value }} 格</label>
        </fieldset>
      </aside>
    </div>
  </article>
</template>

<style scoped>
.chibi-study { max-width: 65rem; padding: clamp(1rem, 2.4vw, 2.2rem); color-scheme: light; }
.study-heading, .study-motion, .turner, .colors, .dyes, .grain { display: flex; align-items: center; }
.study-heading { justify-content: space-between; align-items: flex-end; gap: 1rem; margin-bottom: 1.15rem; }
.study-heading .place { color: var(--cult-jade); font-size: .78rem; letter-spacing: .16em; }
.study-heading h1 { margin: .2rem 0 0; font: 600 clamp(1.8rem, 3.5vw, 3rem)/1.12 var(--cult-display); }
.study-heading p { margin: 0; color: var(--cult-reading); font-size: .85rem; }
.study-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(15rem, 18rem); gap: clamp(.9rem, 2vw, 1.75rem); align-items: stretch; }
.mirror-room { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--cult-line); border-radius: .45rem; overflow: hidden; background: #f4f0e0; }
.spreads { flex: 1; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); background: linear-gradient(#f7f4e6e6 0%, #f5f2e4b8 50%, #e1e6d289), var(--pavilion) center 57% / cover; }
.study-mirror { position: relative; min-width: 0; margin: 0; display: flex; flex-direction: column; }
.study-mirror + .study-mirror { border-inline-start: 1px solid #9c9f846b; }
.valley-study .figure-stage { background: #c4d3ba var(--valley) 51% 65% / 190% auto; }
.valley-study .figure-stage::before { display: none; }
.valley-study figcaption { margin-bottom: .5rem; }
.valley-study :deep(.avatar-map) { width: 3.25rem; height: 3.25rem; }
.study-mirror figcaption { margin: 1.1rem 1rem 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: .2rem .5rem; font: 600 1.1rem var(--cult-display); }
.grid-note { color: var(--cult-reading); font: 500 .69rem ui-monospace, monospace; }
.figure-stage { flex: 1; position: relative; display: grid; place-items: center; min-height: 10rem; isolation: isolate; }
.figure-stage::before { content: ''; position: absolute; z-index: -1; width: 79%; aspect-ratio: 1; border-radius: 50%; border: 1px solid #aa926244; background: radial-gradient(circle, #fcf6ddbd, #f4ecd65c 66%, transparent 70%); }
.figure-stage :deep(.avatar-large) { width: min(100%, 18rem); height: auto; aspect-ratio: 1; }
.study-motion { justify-content: center; flex-wrap: wrap; gap: .45rem .85rem; padding: .65rem; border-top: 1px solid var(--cult-line); background: #faf6e9; }
.study-motion select { padding: .35rem; font-size: .85rem; }
.turner { gap: .2rem; }
.turner span { min-width: 3.5em; text-align: center; font-size: .85rem; }
.study-motion button { min-width: 2.4rem; padding: .35rem .65rem; }
.study-motion .walk { background: var(--cult-jade); color: white; border-color: var(--cult-jade); }
.wardrobe-desk { min-width: 0; }
.wardrobe-desk fieldset { min-width: 0; border: 0; margin: 0; padding: 0 0 .9rem; }
.wardrobe-desk fieldset + fieldset { border-top: 1px solid var(--cult-line); }
.wardrobe-desk legend { float: left; width: 100%; font: 600 1.05rem var(--cult-display); padding: .65rem 0; }
.wardrobe-desk legend + * { clear: both; }
.costumes legend { padding-top: 0; }
.costume-options { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: .35rem; }
.costume-options label { position: relative; display: flex; align-items: center; gap: .2rem; margin: 0; border-radius: .3rem; border: 1px solid var(--cult-line); padding: .25rem .35rem; font-size: .8rem; cursor: pointer; }
.costume-options label.chosen { border-color: var(--cult-jade); background: #e2ebdc; }
.costume-options input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.costume-options label:has(:focus-visible) { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.costume-options :deep(.avatar-small) { width: 2.25rem; height: 2.25rem; pointer-events: none; }
.features { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: .35rem .55rem; }
.features label, .colors label { display: flex; align-items: center; gap: .4rem; margin: 0; color: var(--cult-reading); font-size: .78rem; white-space: nowrap; }
.features select { flex: 1; min-width: 0; padding: .3rem .25rem; font-size: .83rem; }
.colors, .dyes { gap: .65rem; margin-top: .7rem; flex-wrap: wrap; }
.colors input { padding: .06rem; width: 2.5rem; height: 1.48rem; cursor: pointer; }
.dyes { gap: .35rem; }
.dyes button { display: inline-flex; gap: .28rem; align-items: center; font-size: .78rem; padding: .25rem .45rem; }
.dyes [aria-pressed=true] { border-color: var(--cult-jade); }
.dyes i { width: .65rem; height: .65rem; border-radius: 50%; border: 1px solid #23382d44; }
.wardrobe-desk .grain { display: block; padding-bottom: 0; }
.grain label { display: inline-flex; gap: .4rem; align-items: center; margin: 0 .9rem 0 0; font-size: .85rem; }
.grain input { margin: 0; accent-color: var(--cult-jade); }
@media (max-width: 780px) { .study-layout { grid-template-columns: 1fr; } .spreads { min-height: 14rem; } }
@media (max-width: 500px) { .study-heading { display: block; } .study-heading > p { margin-top: .65rem; } .study-mirror figcaption { margin: .7rem .55rem 0; } }
</style>
