<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, ref, watch } from 'vue'
import AbodeGardenPlot from './AbodeGardenPlot.vue'
import JourneyPage from './JourneyPage.vue'
import JourneyAtelier from './JourneyAtelier.vue'
import JourneySupplies from './JourneySupplies.vue'
import JourneyInvitations from './JourneyInvitations.vue'
import StationRouteIcon from './StationRouteIcon.vue'
import { journeyPageArt, journeyPageRoutes, sourceForJourney } from './journeyPageDisplay'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean; garden?: boolean
  initialRegion?: number; initialRoute?: string; initialSection?: 'journal' | 'atelier'; initialSource?: string; initialWork?: string
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-region': [region: number] }>()
const region = ref(props.player.world.region), route = ref('foot'), peer = ref('')
const basicSections = ['出游', '同行邀请', '同行手记'] as const
type StationSection = typeof basicSections[number] | '游园补给' | '山海装裱铺'
const sections = computed<StationSection[]>(() => {
  const tabs: StationSection[] = [...basicSections]
  if (props.player.journey.supplies) tabs.push('游园补给')
  if (props.player.journey.atelier) tabs.push('山海装裱铺')
  return tabs
})
const section = ref<StationSection>('出游')
watch(sections, tabs => { if (!tabs.includes(section.value)) section.value = '出游' })
const atelierSource = ref<string>(), atelierWork = ref<string>()
const sectionControls = ref<HTMLElement | null>(null)
const journalRoute = ref('')
const gardenRegion = ref<number>()
const journal = computed(() => props.player.journey), guide = computed(() => props.catalog.journey)
const mapName = (id: number) => props.catalog.world.regions.find(i => i.id === id)?.name
const routeName = (id: string) => guide.value.routes.find(i => i.id === id)?.name
const routeLabel = (region: number, route: string) => [mapName(region), routeName(route) ?? route].filter(Boolean).join(' · ')
const realmName = (id: number) => props.catalog.realms.find(i => i.id === id)?.name
const dyeName = (id: string) => props.catalog.gear.items.find(i => i.id === id)?.name ?? id
const owned = computed(() => new Set(props.player.gear.owned.map(item => item.id)))
const dyesCollected = computed(() => guide.value.seeds.filter(s => owned.value.has(s.dye)).length)

const atlas = computed(() => props.catalog.world.regions.map(map => {
  const routes = guide.value.routes.map(r => ({
    ...r,
    page: journal.value.pages.find(p => p.region === map.id && p.route === r.id),
    reflection: journal.value.reflections?.find(p => p.region === map.id && p.route === r.id),
  }))
  return { ...map, routes, collected: routes.filter(r => r.page).length }
}))
const selectedMap = computed(() => atlas.value.find(map => map.id === region.value))
const selectedRoute = computed(() => selectedMap.value?.routes.find(option => option.id === route.value))
const previewArt = computed(() => selectedRoute.value && journeyPageArt(region.value, selectedRoute.value.id))
const selectedPeer = computed(() => journal.value.partners.find(p => p.id === peer.value))
const journalEntry = computed(() => selectedMap.value?.routes.find(r => r.id === journalRoute.value || 'mirror:' + r.id === journalRoute.value)
  ?? selectedMap.value?.routes.find(r => r.page) ?? selectedMap.value?.routes[0])
const viewingReflection = computed(() => Boolean(journalEntry.value?.reflection && journalRoute.value.startsWith('mirror:')))
const displayedPage = computed(() => viewingReflection.value ? journalEntry.value?.reflection : journalEntry.value?.page)
const displayedKey = computed(() => (viewingReflection.value ? 'mirror:' : '') + region.value + '/' + journalEntry.value?.id)
const gardenSeed = computed(() => guide.value.seeds.find(s => s.region === (gardenRegion.value ?? journal.value.plot?.region))
  ?? guide.value.seeds.find(s => journal.value.seeds.includes(s.region) && !owned.value.has(s.dye))
  ?? guide.value.seeds.find(s => s.region === props.player.world.region) ?? guide.value.seeds[0])
const pagesCollected = computed(() => atlas.value.reduce((sum, map) => sum + map.collected, 0))
watch([() => props.initialRegion, () => props.initialRoute, () => props.initialSection, () => props.garden, () => props.initialSource, () => props.initialWork], ([map, trip, target, garden, source, work]) => {
  if (garden) {
    gardenRegion.value = guide.value.seeds.find(seed => seed.region === map)?.region
    return
  }
  region.value = map !== undefined && atlas.value.some(area => area.id === map) ? map : props.player.world.region
  route.value = trip !== undefined && guide.value.routes.some(option => option.id === trip) ? trip : 'foot'
  journalRoute.value = target === 'journal' ? route.value : ''
  section.value = target === 'atelier' && journal.value.atelier ? '山海装裱铺' : target === 'journal' ? '同行手记' : '出游'
  atelierSource.value = source
  atelierWork.value = work
}, { immediate: true })
const knownRoute = (id: string) => journeyPageRoutes.some(key => key === id)
function requirement(id: string) {
  if (region.value > props.player.realm) return realmName(region.value) ? '需达到' + realmName(region.value) : '目的地境界尚未解锁'
  if (id === 'pet' && !props.player.world.fusion.pet) return '需拥有灵宠'
  if (id === 'cart' && !props.player.world.fusion.garage) return '需拥有车库'
  return knownRoute(id) ? '' : '暂未开放'
}
function routeDetail(r: typeof atlas.value[number]['routes'][number]) {
  const tier = realmName(region.value)
  const needs = [tier && (tier + '境及以上'), r.id === 'pet' && '拥有灵宠', r.id === 'cart' && '拥有车库'].filter(Boolean)
  const title = '《' + routeLabel(region.value, r.id) + '》'
  return [r.description, needs.length && '路线条件 · ' + needs.join('，'),
    knownRoute(r.id) ? (r.page ? '已收录' + title + '，重游保留首游画页。' : '首次走完可收录画页' + title + '。') : '当前版本暂未开放这条路线。',
    r.page && props.player.artifacts?.owned.includes('mirror') && '山海留影镜会另存最近一次重游。',
  ].filter(Boolean).join('\n')
}
const blockedReason = computed(() => {
  if (!selectedRoute.value) return '暂无可用路线'
  if (requirement(route.value)) return requirement(route.value)
  if (peer.value && !selectedPeer.value) return '该搭子已不可邀请，请重新选择同行人'
  if (peer.value && journal.value.outgoing) return '已有一封邀请等待答复'
  return ''
})
const departureLabel = computed(() => peer.value ? '邀请同行' : route.value === 'pet' ? '带灵宠出发' : route.value === 'cart' ? '乘驿车出发' : '独自出游')
function depart() {
  if (props.locked || blockedReason.value) return
  if (peer.value) {
    emit('command', { action: 'trip-invite', region: region.value, route: route.value, peer: peer.value })
  } else {
    emit('command', { action: 'trip-go', region: region.value, route: route.value })
  }
}
const selectedSouvenir = computed(() => journal.value.atelier?.sources.find(s => s.page.region === region.value && s.page.route === route.value))
const journalSouvenir = computed(() => sourceForJourney(displayedPage.value, journal.value.atelier?.sources))
function openAtelier(source?: string) {
  atelierSource.value = source
  atelierWork.value = undefined
  void goToSection('山海装裱铺')
}
function visitGrove() {
  region.value = 0
  planRoute('foot')
}
async function goToSection(next: StationSection) {
  section.value = next
  await nextTick()
  sectionControls.value?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
}
function planRoute(id: string) {
  route.value = id
  void goToSection('出游')
}
</script>
<template>
  <details v-if="garden" id="cultivation-garden" class="cult-panel garden-panel" open><summary>洞府灵圃与染坊</summary>
    <div class="garden-hero">
      <img class="garden-hero-art" src="https://file.fishpi.cn/yui/files/2026/11/30/275069.webp" alt="" width="1056" height="480">
      <div class="garden-hero-copy">
        <p>已掌握 <strong>{{ dyesCollected }} / {{ guide.seeds.length }}</strong> 种染方 · 每株培育 {{ guide.growHours }} 小时</p>
        <div class="garden-dye-strip" role="group" aria-label="九境染方图谱">
          <button v-for="s in guide.seeds" :key="s.region" type="button" class="garden-seed-chip"
            :aria-pressed="gardenSeed?.region === s.region" @click="gardenRegion = s.region">
            <img v-if="s.region >= 0 && s.region < 9" :src="cultivationImage((owned.has(s.dye) ? 'flower-' : 'seed-') + s.region + '.webp')" width="28" height="28" loading="lazy" alt="">
            <i v-if="s.swatch" class="swatch-dot" :style="{ backgroundColor: s.swatch }" aria-hidden="true"></i>
            <span>{{ mapName(s.region) }}</span>
          </button>
        </div>
      </div>
    </div>
    <AbodeGardenPlot v-if="journal.plot" :catalog="catalog" :player="player" :locked="locked"
      @harvest="emit('command', { action: 'garden-harvest' })" />
    <template v-if="gardenSeed">
      <label class="station-field">地图染方<select :value="gardenSeed.region" @change="gardenRegion = Number(($event.target as HTMLSelectElement).value)">
        <option v-for="s in guide.seeds" :key="s.region" :value="s.region">{{ mapName(s.region) }} · {{ dyeName(s.dye) }}{{ owned.has(s.dye) ? '（已掌握）' : '' }}</option>
      </select></label>
      <div class="garden-entry"><img v-if="gardenSeed.region !== journal.plot?.region && gardenSeed.region >= 0 && gardenSeed.region < 9" :src="cultivationImage((owned.has(gardenSeed.dye) ? 'flower-' : 'seed-') + gardenSeed.region + '.webp')"
        width="72" height="72" loading="lazy" alt="">
        <div><strong>{{ gardenSeed.name }}</strong>
          <small><span class="cult-look"><i v-if="gardenSeed.swatch" aria-hidden="true" :style="{ backgroundColor: gardenSeed.swatch }"></i>{{ dyeName(gardenSeed.dye) }}</span> · 基础道袍与时装可用</small>
        </div>
      </div>
      <span v-if="owned.has(gardenSeed.dye)">已掌握染方</span>
      <span v-else-if="journal.plot?.region === gardenSeed.region">{{ player.serverNow >= journal.plot.readyAt ? '已成熟' : '培育中' }}</span>
      <button v-else-if="journal.seeds.includes(gardenSeed.region)" type="button" class="cult-primary" :disabled="locked || !!journal.plot" @click="emit('command', { action: 'garden-plant', region: gardenSeed.region })">种下{{ gardenSeed.name }}</button>
      <span v-else-if="gardenSeed.region > player.realm">达到{{ realmName(gardenSeed.region) }}可采种</span>
      <button v-else type="button" @click="emit('show-region', gardenSeed.region)">查看{{ mapName(gardenSeed.region) }}采种地</button>
    </template>
  </details>
  <section v-else class="station-workspace">
    <div ref="sectionControls" class="cult-tools" role="group" aria-label="驿站玩法">
      <button v-for="item in sections" :key="item" type="button" :aria-pressed="section === item" @click="section = item">{{ item }}<template v-if="item === '同行邀请' && journal.incoming.length">（{{ journal.incoming.length }}）</template><template v-if="item === '山海装裱铺' && journal.atelier?.gifts.length">（待领 {{ journal.atelier.gifts.length }}）</template></button>
    </div>
    <form v-if="section === '出游'" class="travel-plan" aria-label="选择驿站路线" @submit.prevent="depart">
      <div class="destination-scene">
        <div class="destination-illustration">
          <img v-if="previewArt" :key="previewArt" :src="previewArt" :alt="routeLabel(region, route) + '旅行画页'" width="840" height="456">
          <span v-else>暂无路线画页预览</span>
        </div>
        <label class="destination-picker">目的地
          <select v-model="region" name="region">
            <option v-for="map in atlas" :key="map.id" :value="map.id">{{ map.name }}{{ realmName(map.id) ? ' · ' + realmName(map.id) : '' }}{{ map.id > player.realm ? '（未解锁）' : '' }}</option>
          </select>
        </label>
      </div>
      <div class="travel-options">
        <fieldset class="journey-routes" data-hint-group><legend>出游路线</legend>
          <div class="route-picker">
            <label v-for="r in selectedMap?.routes" :key="r.id" class="route-option" :class="{ 'route-selected': route === r.id }"
              :data-item-name="r.name" :data-item-detail="routeDetail(r)" data-dismiss-hint>
              <input v-model="route" type="radio" name="route" :value="r.id"
                :aria-label="r.name" :aria-description="routeDetail(r)">
              <StationRouteIcon :route="r.id" />
              <strong>{{ r.name }}</strong>
              <small v-if="requirement(r.id)">未解锁</small>
            </label>
          </div>
        </fieldset>
        <div class="party-picker">
          <label for="station-peer">同行搭子</label>
          <select id="station-peer" v-model="peer" name="peer">
            <option value="">不邀请搭子</option>
            <option v-if="peer && !selectedPeer" :value="peer" disabled>原搭子已不可邀请</option>
            <option v-for="p in journal.partners" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <small v-if="route === 'pet' && player.world.fusion.pet && player.world.companion?.name">{{ player.world.companion.name }}为你引路</small>
        </div>
        <div class="dispatch">
          <button type="submit" class="cult-primary" :disabled="locked || !!blockedReason">{{ departureLabel }}</button>
          <button v-if="selectedSouvenir" type="button" @click="openAtelier(selectedSouvenir.id)">装裱这条路线的最近画页</button>
          <small v-if="blockedReason">{{ blockedReason }}</small>
          <RouterLink v-if="route === 'pet' && !player.world.fusion.pet" :to="{ path: '/pets', query: { region, route } }">去家园</RouterLink>
          <RouterLink v-else-if="route === 'cart' && !player.world.fusion.garage" :to="{ path: '/parking', query: { region, route } }">去车库</RouterLink>
          <RouterLink v-else-if="!journal.partners.length" :to="{ path: '/partners', query: { region, route } }">去看搭子</RouterLink>
        </div>
      </div>
    </form>
    <div v-else-if="section === '同行手记' && selectedMap && journalEntry" class="station-journal">
      <label class="station-field">目的地<select v-model="region" name="region">
        <option v-for="map in atlas" :key="map.id" :value="map.id">{{ map.name }} · {{ map.collected }}/{{ map.routes.length }}{{ map.id > player.realm ? '（未解锁）' : '' }}</option>
      </select></label>
      <label class="station-field">旅行画页<select aria-label="旅行画页" :value="viewingReflection ? 'mirror:' + journalEntry.id : journalEntry.id" @change="journalRoute = ($event.target as HTMLSelectElement).value">
        <template v-for="r in selectedMap.routes" :key="r.id">
          <option :value="r.id">{{ r.name }} · {{ r.reflection ? '首游画页' : r.page ? '已收录' : '未收录' }}</option>
          <option v-if="r.reflection" :value="'mirror:' + r.id">{{ r.name }} · 最近重游留影</option>
        </template>
      </select></label>
      <small>已收录 {{ pagesCollected }} / {{ atlas.length * guide.routes.length }} 张</small>
      <JourneyPage v-if="displayedPage" :page="displayedPage" :catalog="catalog" />
      <p v-else>首次走完{{ selectedMap.name }}的「{{ journalEntry.name }}」，即可收录这张画页。</p>
      <div class="cult-actions">
        <button v-if="displayedPage" type="button" :disabled="locked" @click="emit('command',{action:'trip-frame',page:journal.framed === displayedKey ? '' : displayedKey})">{{ journal.framed === displayedKey ? '收起画页' : journal.atelier ? '免费挂画' : viewingReflection ? '装裱留影' : '装裱画页' }}</button>
        <button v-if="journalSouvenir" type="button" @click="openAtelier(journalSouvenir.id)">到装裱铺制画</button>
        <button type="button" @click="planRoute(journalEntry.id)">{{ journalEntry.page ? '重游这条路线' : '查看这条路线' }}</button>
      </div>
    </div>
    <JourneySupplies v-if="section === '游园补给' && journal.supplies" :supplies="journal.supplies" :catalog="catalog"
      :player="player" :locked="locked" @command="emit('command', $event)" />
    <JourneyAtelier v-if="section === '山海装裱铺' && journal.atelier" :atelier="journal.atelier" :catalog="catalog"
      :locked="locked" :initial-source="atelierSource" :initial-work="atelierWork" @command="emit('command', $event)" @travel="visitGrove" />
    <JourneyInvitations v-show="section !== '山海装裱铺' && section !== '游园补给'" :itinerary="routeLabel" :player="player" :locked="locked" :expanded="section === '同行邀请'"
      @command="emit('command', $event)" @show-invites="goToSection('同行邀请')" />
    <button v-if="section === '同行邀请'" type="button" class="arrange-trip" @click="goToSection('出游')">安排出游</button>
  </section>
</template>

<style scoped>
.station-workspace { min-width: 0; container-type: inline-size; }
.station-workspace > .cult-tools { width: fit-content; margin: 0 0 .8rem; gap: .15rem; padding: .15rem; border: 1px solid var(--cult-line); border-radius: .45rem; }
.station-workspace > .cult-tools button { min-height: 2.15rem; padding: .3rem .7rem; border: 1px solid transparent; background: transparent; }
.station-workspace > .cult-tools button[aria-pressed=true] { background: var(--fp-primary-soft); }
.station-field { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem .8rem; margin-block: .75rem; }
.station-field select { min-width: 0; }
.travel-plan { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); align-items: stretch; gap: clamp(.8rem, 2cqi, 1.4rem); }
.destination-scene { align-self: start; min-width: 0; overflow: hidden; border-radius: .5rem; background: #304c41; color: #f5f3dc; }
.destination-illustration { display: grid; place-items: center; aspect-ratio: 840 / 456; }
.destination-illustration img { display: block; width: 100%; height: 100%; object-fit: cover; }
.destination-scene .destination-picker { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .7rem; padding: .45rem .8rem; margin: 0; color: #f5f3dc; font-size: .85rem; border-top: 1px solid #bca675; }
.destination-picker select { max-width: 100%; color: #fcf7de; background: #244237; border: 1px solid #92a693; font: 600 1.24rem/1.3 var(--cult-display); padding: .35rem .5rem; }
.destination-picker select option { color: var(--fp-text); background: var(--cult-paper); }
.travel-options { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: .75rem; }
.journey-routes { padding: 0; margin: 0; border: 0; min-width: 0; }
.journey-routes legend, .party-picker label { margin: 0 0 .35rem; padding: 0; color: var(--cult-ink); font: 650 1.06rem/1.4 var(--cult-display); }
.route-picker { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .35rem; }
.route-picker .route-option { position: relative; min-width: 0; margin: 0; display: grid; justify-items: center; align-content: center; gap: .25rem; min-height: 4.8rem; padding: .5rem .1rem; box-sizing: border-box; cursor: pointer; border: 1px solid var(--cult-line); border-radius: .4rem; background: var(--fp-surface-subtle); color: var(--cult-reading); text-align: center; }
.route-option input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.route-picker .route-option:focus-within { outline: 2px solid var(--cult-jade); outline-offset: 1px; }
.route-picker .route-option:hover { border-color: var(--cult-jade); }
.route-picker .route-selected { color: var(--cult-ink); border-color: var(--cult-jade); background: var(--fp-primary-soft); box-shadow: inset 0 0 0 1px var(--cult-jade); }
.route-option strong { font-size: .95rem; }
.route-option small { margin: 0; font-size: .75rem; }
.party-picker { min-width: 0; }
.party-picker select { width: 100%; min-width: 0; }
.dispatch { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .65rem; border-top: 1px solid var(--cult-line); padding-top: .65rem; }
.dispatch .cult-primary { min-width: 7em; color: var(--cult-paper); background: var(--cult-jade); }
.dispatch small { margin: 0; }
.dispatch a { font-size: .85rem; }
.garden-hero {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: .85rem 1rem;
  margin: .5rem 0 .85rem;
  border-radius: .55rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 48%, var(--cult-line));
  background: #e9e2cc;
}
.garden-hero-art {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: right center;
}
.garden-hero::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(90deg, rgba(250, 246, 234, .92) 0%, rgba(250, 246, 234, .78) 46%, rgba(250, 246, 234, .34) 100%);
}
.garden-hero-copy p { margin: 0 0 .55rem; color: #203d37; }
.garden-dye-strip { display: flex; flex-wrap: wrap; gap: .32rem; }
.garden-seed-chip {
  display: inline-flex;
  align-items: center;
  gap: .3rem;
  padding: .22rem .5rem;
  border-radius: 999px;
  font-size: .78rem;
  background: rgba(253, 250, 240, .92);
  color: #1e3b34;
}
.garden-seed-chip[aria-pressed="true"] {
  border-color: var(--cult-jade);
  background: #e4efe5;
  box-shadow: inset 0 0 0 1px var(--cult-jade);
}
.garden-seed-chip img { width: 1.35rem; height: 1.35rem; object-fit: contain; }
.swatch-dot { width: .68rem; height: .68rem; border-radius: 50%; border: 1px solid rgba(0, 0, 0, .2); }
.garden-entry { display: flex; align-items: center; gap: .75rem; margin: .75rem 0; }
.garden-entry img { flex: none; object-fit: contain; }
.arrange-trip, .station-journal .cult-actions { margin-top: .65rem; }
.station-journal :deep(.page-art) { max-height: 11rem; }
@container (max-width: 47rem) {
  .travel-plan { grid-template-columns: minmax(0, .94fr) minmax(0, 1fr); }
  .travel-options { gap: .6rem; }
}
@container (max-width: 34rem) {
  .travel-plan { grid-template-columns: minmax(0, 1fr); }
}
</style>
