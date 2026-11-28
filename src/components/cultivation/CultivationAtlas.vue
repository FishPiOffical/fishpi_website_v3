<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState }>()
const emit = defineEmits<{
  'show-region': [region: number, path?: 'footprints' | 'scent']
  'show-trip': [region: number, route: string, collected?: boolean]
  'show-garden': [region: number]
}>()
const selected = ref(props.player.world.region)
const region = computed(() => props.catalog.world.regions.find(r => r.id === selected.value))
const hasMapArt = computed(() => selected.value >= 0 && selected.value < 9)
const seed = computed(() => props.catalog.journey.seeds.find(s => s.region === selected.value))
const dyeName = computed(() => props.catalog.gear.items.find(item => item.id === seed.value?.dye)?.name ?? seed.value?.dye)
const dyeOwned = computed(() => props.player.gear.owned.some(item => item.id === seed.value?.dye))
const inGarden = computed(() => props.player.journey.seeds.includes(selected.value) || props.player.journey.plot?.region === selected.value)
const routes = computed(() => props.catalog.journey.routes.map(route => ({
  ...route, page: props.player.journey.pages.find(page => page.region === selected.value && page.route === route.id),
})))
const paths = ['footprints', 'scent'] as const
const encounters = computed(() => {
  const world = props.player.world
  const pages = world.encounterJournal?.filter(page => page.region === selected.value)
    ?? (selected.value === 0 ? world.groveJournal : undefined)
  if (!pages) return []
  return paths.flatMap(path => {
    const page = pages.find(entry => entry.path === path)
    const title = page?.title ?? region.value?.encounter?.[path]
      ?? (selected.value === 0 ? (path === 'footprints' ? '竹泥里的足印' : '竹风捎来的气味') : undefined)
    return title ? [{ path, title, page }] : []
  })
})
</script>

<template>
  <section v-if="region" class="cult-panel region-atlas" aria-label="九境见闻">
    <header><h2>九境见闻</h2>
      <label>收藏地图<select id="cultivation-collection-region" v-model="selected">
        <option v-for="area in catalog.world.regions" :key="area.id" :value="area.id">{{ area.name }}</option>
      </select></label>
    </header>
    <div class="atlas-spread">
      <div class="atlas-map">
        <img v-if="hasMapArt" :src="'/images/cultivation/map-' + region.id + '.webp'" width="384" height="384" alt="" loading="lazy">
        <div><h3>{{ region.name }}</h3>
          <span>{{ catalog.realms.find(r => r.id === selected)?.name }} · {{ selected <= player.realm ? '已解锁' : '未解锁' }}</span>
        </div>
      </div>
      <div class="atlas-notes">
        <template v-if="encounters.length"><h3>历练奇遇</h3>
          <ul><li v-for="entry in encounters" :key="entry.path">
            <div><strong>{{ entry.title }}</strong>
              <small>{{ entry.path === 'footprints' ? '独行' : '携宠' }} · {{ entry.page ? '已收录' : '未收录' }}<template v-if="entry.page?.companion"> · {{ entry.page.companion.name }}</template></small>
            </div>
            <button type="button" @click="emit('show-region', selected, entry.path)">查看地图</button>
          </li></ul>
        </template>
        <h3>驿站画页</h3>
        <ul><li v-for="trip in routes" :key="trip.id">
          <div class="atlas-item">
            <img v-if="trip.page && hasMapArt && ['foot','pet','cart'].includes(trip.id)" class="page-thumb"
              :src="'/images/cultivation/page-' + selected + '-' + trip.id + '.webp'" width="48" height="32" alt="" loading="lazy">
            <div><strong>{{ trip.name }}</strong><small>{{ trip.page ? '已收录' : '未收录' }}
              <template v-if="trip.page?.travelers"> · {{ trip.page.travelers.hostName }}与{{ trip.page.travelers.guestName }}</template></small></div>
          </div>
          <button type="button" @click="emit('show-trip', selected, trip.id, !!trip.page)">{{ trip.page ? '查看手记' : '查看路线' }}</button>
        </li></ul>
        <template v-if="seed"><h3>灵圃染方</h3><ul><li>
          <div class="atlas-item">
            <img v-if="hasMapArt" :src="'/images/cultivation/' + (dyeOwned || (player.journey.plot?.region === selected && player.serverNow >= player.journey.plot.readyAt) ? 'flower-' : 'seed-') + selected + '.webp'"
              width="36" height="36" loading="lazy" alt="">
            <div><strong class="cult-look"><i v-if="seed.swatch" :style="{ backgroundColor: seed.swatch }" aria-hidden="true"></i>{{ dyeName }}</strong><small>{{ seed.name }} · {{ dyeOwned ? '已掌握' : player.journey.plot?.region === selected ? '已栽种' : inGarden ? '已取得染种' : '尚未采种' }}</small></div>
          </div>
          <button v-if="dyeOwned || inGarden" type="button" @click="emit('show-garden', selected)">查看灵圃</button>
          <button v-else type="button" @click="emit('show-region', selected)">查看采种地</button>
        </li></ul></template>
      </div>
    </div>
  </section>
</template>
<style scoped>
.region-atlas header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
.region-atlas header label { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: 0; }
.region-atlas header h2 { margin: 0; }
.atlas-spread { display: grid; grid-template-columns: minmax(10rem, 2fr) minmax(0, 3fr); align-items: start; gap: clamp(1rem, 3.5vw, 2.5rem); margin-top: 1.15rem; }
.atlas-map { position: relative; border-radius: .5rem; overflow: hidden; background: #d8e5cd; }
.atlas-map img { width: 100%; height: auto; aspect-ratio: 1; display: block; object-fit: cover; }
.atlas-map div { position: absolute; inset: auto 0 0; padding: 2.5rem 1rem 1rem; background: linear-gradient(transparent, rgb(24 49 42 / 92%)); color: #fffdf0; }
.atlas-map h3 { font-family: "Songti SC", "Noto Serif CJK SC", serif; color: inherit; font-size: 1.55rem; margin: 0 0 .15rem; }
.atlas-notes h3 { margin: 1.15rem 0 .3rem; }
.atlas-notes h3:first-child { margin-top: 0; }
.atlas-notes ul { list-style: none; margin: 0; padding: 0; }
.atlas-notes li { padding-block: .48rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .4rem .6rem; border-bottom: 1px solid var(--fp-border); }
.atlas-item { display: flex; align-items: center; gap: .5rem; }
.atlas-item img { flex: none; object-fit: contain; }
.atlas-item img.page-thumb { object-fit: cover; border-radius: .2rem; }
.atlas-notes strong { font-weight: 540; }
.atlas-notes button { flex: none; }
@media (max-width: 42rem) {
  .atlas-spread { grid-template-columns: 1fr; }
  .atlas-map img { height: 8rem; aspect-ratio: auto; }
}
</style>
