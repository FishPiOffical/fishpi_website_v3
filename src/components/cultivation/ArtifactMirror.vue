<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationMirrorEvent, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const region = defineModel<number>('region', { required: true })
const emit = defineEmits<{ command: [input: CultivationInput]; map: [region: number] }>()
const omens: Record<CultivationMirrorEvent, string> = { herbs: '灵草药脉', ore: '灵石矿脉', healer: '山间药师' }
const picked = ref<CultivationMirrorEvent>('herbs')
const state = computed(() => props.player.artifacts)
const owned = computed(() => state.value?.owned.includes('mirror'))
const pending = computed(() => state.value?.mirrorPending)
const maps = computed(() => props.catalog.world.regions.filter(map => map.id <= props.player.realm))
const area = computed(() => maps.value.find(map => map.id === (pending.value?.region ?? region.value)))
const omen = computed(() => pending.value?.event ?? picked.value)
const choosingMap = ref(false)
const switchMap = ref<HTMLButtonElement>()
const mapGrid = ref<HTMLDivElement>()

watch([pending, maps, region], () => {
  const id = pending.value?.region ?? (area.value ? region.value : maps.value[0]?.id)
  if (id !== undefined && region.value !== id) region.value = id
  if (pending.value) choosingMap.value = false
}, { immediate: true })

async function toggleMaps() {
  if (props.locked || pending.value) return
  choosingMap.value = !choosingMap.value
  if (choosingMap.value) {
    await nextTick()
    mapGrid.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
  } else {
    await nextTick()
    switchMap.value?.focus()
  }
}
async function chooseRegion(id: number) {
  if (props.locked || pending.value) return
  region.value = id
  choosingMap.value = false
  await nextTick()
  switchMap.value?.focus()
}
function designate() {
  if (props.locked || !owned.value || !state.value?.mirrorAvailable || pending.value || choosingMap.value || !area.value) return
  emit('command', { action: 'artifact-designate', region: area.value.id, event: picked.value })
}
</script>

<template>
  <section v-if="state" class="mirror-work" aria-label="镜中奇遇">
    <header class="mirror-heading">
      <h3>{{ area?.name || '镜中地图' }}</h3>
      <button v-if="maps.length > 1 && !pending" ref="switchMap" type="button" class="map-switch"
        :disabled="locked" :aria-expanded="choosingMap" @click="toggleMaps">{{ choosingMap ? '收起地图' : '换地图' }}</button>
    </header>
    <div v-if="choosingMap" ref="mapGrid" class="mirror-atlas" role="group" aria-label="已解锁地图" @keydown.esc.stop.prevent="toggleMaps">
      <button v-for="map in maps" :key="map.id" type="button" :data-region="map.id" :aria-pressed="map.id === region"
        :disabled="locked" @click="chooseRegion(map.id)">{{ map.name }}</button>
    </div>
    <template v-else-if="area">
      <fieldset class="mirror-map" :disabled="!!pending || locked">
        <legend class="mirror-sr">选择{{ area.name }}的奇遇</legend>
        <div class="mirror-canvas">
          <img v-if="area.id >= 0 && area.id < 9" class="mirror-landscape" :src="cultivationImage('map-' + area.id + '.webp')" alt="" width="640" height="640">
          <label v-for="(name, key) in omens" :key="key" class="mirror-pin" :data-omen="key">
            <input type="radio" name="artifact-omen" :value="key" :checked="key === omen" @change="picked = key">
            <span>{{ name }}</span>
          </label>
        </div>
      </fieldset>
      <div class="mirror-reading">
        <strong>{{ pending ? '已照见' : owned ? '镜中所见' : '奇遇预演' }} · {{ area.name }} · {{ omens[omen] }}</strong>
        <small v-if="owned && !pending && !state.mirrorAvailable">今日已兑现一次，明日可再次照见奇遇。</small>
        <small v-else>在{{ area.name }}历练时，下一次有奖奇遇兑现。换图或今日领满都会保留镜印。</small>
      </div>
      <button v-if="pending" type="button" class="cult-primary" @click="emit('map', pending.region)">去这张地图历练</button>
      <button v-else-if="owned" type="button" class="cult-primary" :disabled="locked || !state.mirrorAvailable"
        @click="designate">{{ state.mirrorAvailable ? '照见此缘' : '今日已兑现' }}</button>
    </template>
    <p v-else>当前没有可照见的地图。</p>
  </section>
</template>

<style scoped>
.mirror-work { display: grid; min-width: 0; gap: .7rem; }
.mirror-heading { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.mirror-heading h3 { margin: 0; color: var(--cult-ink); font: 650 1.2rem/1.3 var(--cult-display); }
.mirror-heading .map-switch { padding: .22rem .6rem; font-size: .82rem; color: var(--cult-reading); }
.mirror-map, .mirror-atlas { box-sizing: border-box; min-width: 0; min-height: 10.3rem; margin: 0; border: 1px solid var(--cult-line); border-radius: .4rem; }
.mirror-map { padding: 0; min-height: 0; }
.mirror-canvas { position: relative; height: 10.3rem; overflow: hidden; isolation: isolate; border-radius: inherit; background: #345245; }
.mirror-landscape { position: absolute; inset: 0; pointer-events: none; width: 100%; height: 100%; object-fit: cover; object-position: center 52%; }
.mirror-canvas::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(125deg, #132d2536, #142f271a 60%, #142f2738); }
.mirror-sr { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.mirror-canvas .mirror-pin { position: absolute; z-index: 1; display: block; margin: 0; cursor: pointer; }
.mirror-pin[data-omen="herbs"] { top: 16%; left: 9%; }
.mirror-pin[data-omen="ore"] { top: 39%; right: 8%; }
.mirror-pin[data-omen="healer"] { bottom: 12%; left: 18%; }
.mirror-pin input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
.mirror-pin span { display: block; pointer-events: none; padding: .27rem .55rem; border-radius: .27rem; color: #fff4d5; border: 1px solid #b7aa7d; background: #1d3a32ed; box-shadow: 0 2px 4px #142c2066; font: 600 .85rem/1.35 var(--cult-display); white-space: nowrap; }
.mirror-pin input:checked + span { outline: 2px solid #f5cb78; outline-offset: 2px; background: #294d3f; }
.mirror-pin input:focus-visible + span { outline: 3px solid #fff; outline-offset: 4px; }
.mirror-pin:has(input:not(:disabled)):hover span { border-color: #ffe2a3; }
.mirror-map:disabled .mirror-pin { cursor: default; }
.mirror-atlas { display: grid; align-items: center; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .3rem; padding: .45rem; }
.mirror-atlas button { display: block; min-width: 0; padding: .35rem .15rem; font-size: .86rem; }
.mirror-atlas button[aria-pressed="true"] { border-color: var(--cult-jade); background: var(--fp-primary-soft); color: var(--cult-ink); }
.mirror-reading { display: grid; gap: .25rem; border-top: 1px solid var(--cult-line); padding-top: .65rem; }
.mirror-reading strong { font-family: var(--cult-display); color: var(--cult-ink); }
.mirror-reading small { color: var(--cult-reading); line-height: 1.45; }
</style>
