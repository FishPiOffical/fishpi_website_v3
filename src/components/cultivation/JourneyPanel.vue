<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { formatDateTime } from '@/utils/time'
import JourneyPage from './JourneyPage.vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean; garden?: boolean
  initialRegion?: number; initialRoute?: string; initialSection?: 'journal'
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-region': [region: number] }>()
const region = ref(props.player.world.region), route = ref('foot'), peer = ref('')
const sections = ['出游', '同行邀请', '同行手记'] as const
const section = ref<typeof sections[number]>('出游')
const sectionControls = ref<HTMLElement | null>(null)
const journalRoute = ref('')
const gardenRegion = ref<number>()
const journal = computed(() => props.player.journey), guide = computed(() => props.catalog.journey)
const mapName = (id: number) => props.catalog.world.regions.find(i => i.id === id)?.name
const routeName = (id: string) => guide.value.routes.find(i => i.id === id)?.name
const routeLabel = (region: number, route: string) => [mapName(region), routeName(route) ?? route].filter(Boolean).join(' · ')
const realmName = (id: number) => props.catalog.realms.find(i => i.id === id)?.name
const dyeName = (id: string) => props.catalog.gear.items.find(i => i.id === id)?.name ?? id
const seedName = (region: number) => guide.value.seeds.find(i => i.region === region)?.name
const owned = computed(() => new Set(props.player.gear.owned.map(item => item.id)))
const dyesCollected = computed(() => guide.value.seeds.filter(s => owned.value.has(s.dye)).length)

const atlas = computed(() => props.catalog.world.regions.map(map => {
  const routes = guide.value.routes.map(r => ({
    ...r,
    page: journal.value.pages.find(p => p.region === map.id && p.route === r.id),
  }))
  return { ...map, routes, collected: routes.filter(r => r.page).length }
}))
const selectedMap = computed(() => atlas.value.find(map => map.id === region.value))
const journalEntry = computed(() => selectedMap.value?.routes.find(r => r.id === journalRoute.value)
  ?? selectedMap.value?.routes.find(r => r.page) ?? selectedMap.value?.routes[0])
const gardenSeed = computed(() => guide.value.seeds.find(s => s.region === (gardenRegion.value ?? journal.value.plot?.region))
  ?? guide.value.seeds.find(s => journal.value.seeds.includes(s.region) && !owned.value.has(s.dye))
  ?? guide.value.seeds.find(s => s.region === props.player.world.region) ?? guide.value.seeds[0])
const pagesCollected = computed(() => atlas.value.reduce((sum, map) => sum + map.collected, 0))
watch([() => props.initialRegion, () => props.initialRoute, () => props.initialSection, () => props.garden], ([map, trip, target, garden]) => {
  if (garden) {
    gardenRegion.value = guide.value.seeds.find(seed => seed.region === map)?.region
    return
  }
  region.value = map !== undefined && atlas.value.some(area => area.id === map) ? map : props.player.world.region
  route.value = trip !== undefined && guide.value.routes.some(option => option.id === trip) ? trip : 'foot'
  journalRoute.value = target === 'journal' ? route.value : ''
  section.value = target === 'journal' ? '同行手记' : '出游'
}, { immediate: true })
const inviteUpdate = ref('')
const reply = computed(() => journal.value.outgoingResult)
watch(journal, (current, previous) => {
  if (props.garden) return
  const result = current.outgoingResult
  if (current.outgoing || result?.ticket !== previous.outgoingResult?.ticket) inviteUpdate.value = ''
  const invite = previous.outgoing
  if (!invite || current.outgoing || (result && (result.ticket !== invite.ticket || result.status === 'declined'))) return
  const onRoute = (page: CultivationState['journey']['pages'][number]) => page.region === invite.region && page.route === invite.route
  const newPage = current.pages.some(onRoute) && !previous.pages.some(onRoute)
  if (newPage) inviteUpdate.value = `已收录新画页「${routeLabel(invite.region, invite.route)}」。`
  else if (!result) inviteUpdate.value = `与${invite.toName}的同行邀请已结束。`
})
function requirement(id: string) {
  if (region.value > props.player.realm) return '需达到' + realmName(region.value)
  if (id === 'pet' && !props.player.world.fusion.pet) return '需拥有灵宠'
  if (id === 'cart' && !props.player.world.fusion.garage) return '需拥有车库'
  return ['foot', 'pet', 'cart'].includes(id) ? '' : '暂未开放'
}
const canDepart = computed(() => !props.locked && !!selectedMap.value?.routes.some(r => r.id === route.value) && !requirement(route.value))
function depart(invite: boolean) {
  if (!canDepart.value) return
  if (invite) {
    if (journal.value.outgoing || !journal.value.partners.some(p => p.id === peer.value)) return
    emit('command', { action: 'trip-invite', region: region.value, route: route.value, peer: peer.value })
  } else {
    emit('command', { action: 'trip-go', region: region.value, route: route.value })
  }
}
async function goToSection(next: typeof sections[number]) {
  section.value = next
  await nextTick()
  sectionControls.value?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
}
function planRoute(id: string) {
  route.value = id
  void goToSection('出游')
}
function accept(invite: CultivationState['journey']['incoming'][number]) {
  if (props.locked || invite.region > props.player.realm) return
  region.value = invite.region
  emit('command', { action: 'trip-accept', ticket: invite.ticket })
}
</script>
<template>
  <details v-if="garden" id="cultivation-garden" class="cult-panel" open><summary>洞府灵圃与染坊</summary>
    <p>已掌握 {{ dyesCollected }} / {{ guide.seeds.length }} 种染方 · 每株培育 {{ guide.growHours }} 小时</p>
    <p v-if="journal.plot" class="planting-now">
      <img v-if="journal.plot.region !== gardenSeed?.region && journal.plot.region >= 0 && journal.plot.region < 9 && seedName(journal.plot.region)"
        :src="'/images/cultivation/' + (player.serverNow >= journal.plot.readyAt ? 'flower-' : 'seed-') + journal.plot.region + '.webp'" width="36" height="36" alt="" loading="lazy">
      <span>{{ seedName(journal.plot.region) }} · {{ formatDateTime(journal.plot.readyAt) }} 成熟</span>
      <button type="button" :disabled="locked || player.serverNow < journal.plot.readyAt" @click="emit('command', { action: 'garden-harvest' })">收取染方</button></p>
    <template v-if="gardenSeed">
      <label class="station-field">地图染方<select :value="gardenSeed.region" @change="gardenRegion = Number(($event.target as HTMLSelectElement).value)">
        <option v-for="s in guide.seeds" :key="s.region" :value="s.region">{{ mapName(s.region) }} · {{ dyeName(s.dye) }}{{ owned.has(s.dye) ? '（已掌握）' : '' }}</option>
      </select></label>
      <div class="garden-entry"><img v-if="gardenSeed.region >= 0 && gardenSeed.region < 9" :src="'/images/cultivation/' + (owned.has(gardenSeed.dye) || (journal.plot?.region === gardenSeed.region && player.serverNow >= journal.plot.readyAt) ? 'flower-' : 'seed-') + gardenSeed.region + '.webp'"
        width="72" height="72" loading="lazy" alt="">
        <div><strong>{{ gardenSeed.name }}</strong>
          <small><span class="cult-look"><i v-if="gardenSeed.swatch" aria-hidden="true" :style="{ backgroundColor: gardenSeed.swatch }"></i>{{ dyeName(gardenSeed.dye) }}</span> · 基础道袍与时装可用</small>
        </div>
      </div>
      <span v-if="owned.has(gardenSeed.dye)">已掌握染方</span>
      <span v-else-if="journal.plot?.region === gardenSeed.region">{{ player.serverNow >= journal.plot.readyAt ? '已成熟' : '培育中' }}</span>
      <button v-else-if="journal.seeds.includes(gardenSeed.region)" type="button" :disabled="locked || !!journal.plot" @click="emit('command', { action: 'garden-plant', region: gardenSeed.region })">种下{{ gardenSeed.name }}</button>
      <span v-else-if="gardenSeed.region > player.realm">达到{{ realmName(gardenSeed.region) }}可采种</span>
      <button v-else type="button" @click="emit('show-region', gardenSeed.region)">查看{{ mapName(gardenSeed.region) }}采种地</button>
    </template>
  </details>
  <section v-else class="station-workspace">
    <div ref="sectionControls" class="cult-tools" role="group" aria-label="驿站玩法">
      <button v-for="item in sections" :key="item" type="button" :aria-pressed="section === item" @click="section = item">{{ item }}<template v-if="item === '同行邀请' && journal.incoming.length">（{{ journal.incoming.length }}）</template></button>
    </div>
    <div role="status" aria-label="驿站邀请答复"><p v-if="reply || inviteUpdate" class="station-update">
      <template v-if="reply">{{ reply.toName }}{{ reply.status === 'accepted' ? '接受了' : '婉拒了' }}你的同行邀请（{{ routeLabel(reply.region, reply.route) }}）。</template>{{ inviteUpdate }}
    </p></div>
    <p v-if="section !== '同行邀请' && journal.incoming.length" class="station-update">
      <span role="status">{{ journal.incoming[0]?.fromName }}邀你同行<template v-if="journal.incoming.length > 1">，共 {{ journal.incoming.length }} 条邀请</template></span>
      <button type="button" @click="goToSection('同行邀请')">查看邀请</button>
    </p>
    <label v-if="section !== '同行邀请'" class="station-field">目的地<select v-model="region" name="region">
      <option v-for="map in atlas" :key="map.id" :value="map.id">{{ map.name }} · {{ map.collected }}/{{ map.routes.length }}{{ map.id > player.realm ? '（未解锁）' : '' }}</option>
    </select></label>
    <form v-if="section === '出游'" class="travel-plan" aria-label="选择驿站路线" @submit.prevent="depart(false)">
      <img v-if="selectedMap && region >= 0 && region < 9 && ['foot','pet','cart'].includes(route)" class="route-landscape"
        :src="'/images/cultivation/page-' + region + '-' + route + '.webp'" width="600" height="300" alt="">
      <div class="travel-options">
        <fieldset class="cult-choices journey-routes"><legend>同行路线</legend>
          <div v-for="r in selectedMap?.routes" :key="r.id" class="route-option" :class="{ 'route-selected': route === r.id }">
            <label :data-item-name="r.name" :data-item-detail="r.description"
              :tabindex="requirement(r.id) && r.description ? 0 : undefined" :aria-description="requirement(r.id) ? r.description : undefined">
              <input v-model="route" type="radio" name="route" :value="r.id" :disabled="!!requirement(r.id)" :aria-description="r.description">
              <span><strong>{{ r.name }}</strong><small>{{ r.page ? '已收录' : '未收录' }} · {{ requirement(r.id) || '可出发' }}</small></span>
            </label>
            <RouterLink v-if="r.id === 'pet' && !player.world.fusion.pet" :to="{ path: '/pets', query: { region, route: r.id } }">去家园</RouterLink>
            <RouterLink v-if="r.id === 'cart' && !player.world.fusion.garage" :to="{ path: '/parking', query: { region, route: r.id } }">去车库</RouterLink>
          </div>
        </fieldset>
        <div class="cult-actions"><button type="submit" class="cult-primary" :disabled="!canDepart">独自出游</button>
          <button type="button" @click="goToSection('同行邀请')">邀请搭子</button></div>
      </div>
    </form>
    <div v-else-if="section === '同行邀请'" class="station-invites">
      <ul v-if="journal.incoming.length" class="cult-list"><li v-for="invite in journal.incoming" :key="invite.ticket">
        <span>{{ invite.fromName }}邀你前往{{ routeLabel(invite.region, invite.route) }}<small>有效至 {{ formatDateTime(invite.expiresAt) }}</small></span>
        <div class="cult-actions"><button type="button" class="cult-primary" :disabled="locked || invite.region>player.realm" @click="accept(invite)">接受同行</button>
          <button type="button" :disabled="locked" @click="emit('command',{action:'trip-cancel',ticket:invite.ticket})">婉拒邀请</button></div>
      </li></ul>
      <p v-if="journal.outgoing">已邀{{ journal.outgoing.toName }}，{{ routeLabel(journal.outgoing.region, journal.outgoing.route) }}。
        <button type="button" :disabled="locked" @click="emit('command',{action:'trip-cancel',ticket:journal.outgoing.ticket})">撤回邀请</button></p>
      <form v-else-if="journal.partners.length" aria-label="邀请搭子同行" @submit.prevent="depart(true)">
        <p class="station-invite-route"><strong>{{ routeLabel(region, route) }}</strong><button type="button" @click="goToSection('出游')">更改路线</button></p>
        <label class="station-field">同行搭子<select v-model="peer" name="peer" required><option value="">请选择搭子</option><option v-for="p in journal.partners" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
        <button type="submit" class="cult-primary" :disabled="!canDepart || !peer">邀请同行</button>
        <small v-if="requirement(route)">{{ requirement(route) }}</small>
      </form><p v-else>有经营中的搭子时，可邀请对方结伴出游。<RouterLink :to="{ path: '/partners', query: { region, route } }">去看搭子</RouterLink></p>
    </div>
    <div v-else-if="selectedMap && journalEntry" class="station-journal">
      <label class="station-field">旅行画页<select :value="journalEntry.id" @change="journalRoute = ($event.target as HTMLSelectElement).value">
        <option v-for="r in selectedMap.routes" :key="r.id" :value="r.id">{{ r.name }} · {{ r.page ? '已收录' : '未收录' }}</option>
      </select></label>
      <small>已收录 {{ pagesCollected }} / {{ atlas.length * guide.routes.length }} 张</small>
      <JourneyPage v-if="journalEntry.page" :page="journalEntry.page" :catalog="catalog" />
      <p v-else>首次走完{{ selectedMap.name }}的「{{ journalEntry.name }}」，即可收录这张画页。</p>
      <div class="cult-actions">
        <button v-if="journalEntry.page" type="button" :disabled="locked" @click="emit('command',{action:'trip-frame',page:journal.framed === region+'/'+journalEntry.id ? '' : region+'/'+journalEntry.id})">{{ journal.framed === region+'/'+journalEntry.id ? '收起画页' : '装裱画页' }}</button>
        <button type="button" @click="planRoute(journalEntry.id)">{{ journalEntry.page ? '重游这条路线' : '查看这条路线' }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.station-workspace { min-width: 0; }
.station-workspace .station-update { display: flex; align-items: center; flex-wrap: wrap; gap: .3rem .7rem; padding: .45rem .75rem; background: var(--fp-primary-soft); border-inline-start: 2px solid var(--fp-primary); }
.station-field { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem .8rem; margin-block: .75rem; }
.station-field select { min-width: 0; }
.travel-plan { display: grid; grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr); gap: clamp(.75rem, 3vw, 1.75rem); align-items: start; }
.route-landscape { display: block; width: 100%; height: clamp(11rem, 24vh, 16rem); object-fit: cover; border-radius: .45rem; }
.travel-options { min-width: 0; }
.garden-entry, .station-invite-route { display: flex; align-items: center; gap: .75rem; }
.garden-entry { margin: .75rem 0; }
.planting-now { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .65rem; }
.planting-now img { object-fit: contain; }
.garden-entry img { flex: none; object-fit: contain; }
.cult-choices.journey-routes { border: 0; padding: 0; margin: 0; min-width: 0; }
.journey-routes legend { font-weight: 650; padding: 0; margin-bottom: .35rem; }
.route-option { display: flex; gap: .5rem; align-items: center; justify-content: space-between; border-block-end: 1px solid var(--fp-border); }
.route-option label { flex: 1; min-width: 0; padding: .3rem .5rem; margin: 0; align-items: center; min-height: 2.75rem; box-sizing: border-box; }
.route-option label input { margin: 0 .3rem 0 0; }
.route-option label small { margin: 0; }
.route-option.route-selected { background: var(--fp-primary-soft); border-inline-start: 2px solid var(--fp-primary); }
.route-option a { padding: .5rem; }
.travel-options .cult-actions, .station-journal .cult-actions { margin-top: .65rem; }
.station-journal :deep(.page-art) { max-height: 11rem; }
@media (max-width: 600px) {
  .travel-plan { grid-template-columns: minmax(0, 1fr); gap: .55rem; }
  .route-landscape { height: clamp(4rem, 12vh, 7rem); }
  .station-field { margin-block: .5rem; }
  .route-option label span { display: flex; align-items: baseline; flex-wrap: wrap; gap: .5rem; }
}
</style>
