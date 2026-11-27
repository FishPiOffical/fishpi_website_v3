<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatDateTime } from '@/utils/time'
import JourneyPage from './JourneyPage.vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean; garden?: boolean
  initialRegion?: number; initialRoute?: string
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-region': [region: number] }>()
const region = ref(props.player.world.region), route = ref('foot'), peer = ref('')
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
const pagesCollected = computed(() => atlas.value.reduce((sum, map) => sum + map.collected, 0))
watch([() => props.initialRegion, () => props.initialRoute], ([map, trip]) => {
  region.value = map !== undefined && atlas.value.some(area => area.id === map) ? map : props.player.world.region
  route.value = trip !== undefined && guide.value.routes.some(option => option.id === trip) ? trip : 'foot'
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
function accept(invite: CultivationState['journey']['incoming'][number]) {
  if (props.locked || invite.region > props.player.realm) return
  region.value = invite.region
  emit('command', { action: 'trip-accept', ticket: invite.ticket })
}
</script>
<template>
  <details v-if="garden" id="cultivation-garden" class="cult-panel"><summary>洞府灵圃与染坊</summary>
    <h2>地图染方</h2>
    <p>已掌握 {{ dyesCollected }} / {{ guide.seeds.length }} 种。每次可种一株，{{ guide.growHours }} 小时后收取。所得配色可用于基础道袍与时装。</p>
    <p v-if="journal.plot">{{ seedName(journal.plot.region) }} · {{ formatDateTime(journal.plot.readyAt) }} 成熟
      <button :disabled="locked || player.serverNow < journal.plot.readyAt" @click="emit('command', { action: 'garden-harvest' })">收取染方</button></p>
    <ul class="cult-list"><li v-for="s in guide.seeds" :key="s.region">
      <div class="garden-entry"><img :src="'/images/cultivation/' + (owned.has(s.dye) || (journal.plot?.region === s.region && player.serverNow >= journal.plot.readyAt) ? 'flower-' : 'seed-') + s.region + '.webp'"
        width="54" height="54" loading="lazy" alt="">
        <div><strong class="cult-look"><i v-if="s.swatch" aria-hidden="true" :style="{ backgroundColor: s.swatch }"></i>{{ dyeName(s.dye) }}</strong>
        <small>{{ s.name }} · {{ mapName(s.region) }}</small></div></div>
      <span v-if="owned.has(s.dye)">已掌握染方</span>
      <span v-else-if="journal.plot?.region === s.region">{{ player.serverNow >= journal.plot.readyAt ? '已成熟' : '培育中' }}</span>
      <button v-else-if="journal.seeds.includes(s.region)" :disabled="locked || !!journal.plot" @click="emit('command', { action: 'garden-plant', region: s.region })">种下{{ s.name }}</button>
      <span v-else-if="s.region > player.realm">达到{{ realmName(s.region) }}可采种</span>
      <button v-else type="button" @click="emit('show-region', s.region)">查看{{ mapName(s.region) }}采种地</button>
    </li></ul>
  </details>
  <div v-else class="cult-split">
    <section class="cult-panel"><h2>山海驿站</h2>
      <p>旅行图鉴 · 已收录 {{ pagesCollected }} / {{ atlas.length * guide.routes.length }} 张画页</p>
      <form aria-label="选择驿站路线" @submit.prevent="depart(false)">
        <label>目的地<select v-model="region" name="region">
          <option v-for="map in atlas" :key="map.id" :value="map.id">{{ map.name }} · {{ map.collected }}/{{ map.routes.length }}{{ map.id > player.realm ? '（未解锁）' : '' }}</option>
        </select></label>
        <img v-if="selectedMap && ['foot','pet','cart'].includes(route)" class="route-landscape"
          :src="'/images/cultivation/page-' + region + '-' + route + '.webp'" width="600" height="300" alt="">
        <fieldset class="cult-choices journey-routes"><legend>同行路线</legend>
          <div v-for="r in selectedMap?.routes" :key="r.id" class="route-option" :class="{ 'route-selected': route === r.id }">
            <label><input v-model="route" type="radio" name="route" :value="r.id" :disabled="!!requirement(r.id)">
              <span><strong>{{ r.name }}</strong><small>{{ r.page ? '已收录' : '未收录' }} · {{ requirement(r.id) || '可出发' }}</small></span>
            </label>
            <RouterLink v-if="r.id === 'pet' && !player.world.fusion.pet" :to="{ path: '/pets', query: { region, route: r.id } }">去家园</RouterLink>
            <RouterLink v-if="r.id === 'cart' && !player.world.fusion.garage" :to="{ path: '/parking', query: { region, route: r.id } }">去车库</RouterLink>
          </div>
        </fieldset><p>{{ guide.routes.find(r => r.id === route)?.description }}</p>
        <button type="submit" class="cult-primary" :disabled="!canDepart">独自出游</button>
      </form>
      <h3>邀请搭子</h3>
      <div role="status"><p v-if="reply || inviteUpdate">
        <template v-if="reply">{{ reply.toName }}{{ reply.status === 'accepted' ? '接受了' : '婉拒了' }}你的同行邀请（{{ routeLabel(reply.region, reply.route) }}）。</template>{{ inviteUpdate }}
      </p></div>
      <p v-if="journal.outgoing">已邀{{ journal.outgoing.toName }}，{{ mapName(journal.outgoing.region) }} · {{ routeName(journal.outgoing.route) }}。
        <button :disabled="locked" @click="emit('command',{action:'trip-cancel',ticket:journal.outgoing.ticket})">撤回邀请</button></p>
      <form v-else-if="journal.partners.length" aria-label="邀请搭子同行" @submit.prevent="depart(true)">
        <label>同行搭子<select v-model="peer" name="peer" required><option value="">请选择搭子</option><option v-for="p in journal.partners" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
        <button type="submit" :disabled="!canDepart || !peer">邀请同行</button>
      </form><p v-else>有经营中的搭子时，可邀请对方结伴出游。<RouterLink :to="{ path: '/partners', query: { region, route } }">去看搭子</RouterLink></p>
      <ul v-if="journal.incoming.length" class="cult-list"><li v-for="invite in journal.incoming" :key="invite.ticket">
        <span>{{ invite.fromName }}邀你前往{{ mapName(invite.region) }} · {{ routeName(invite.route) }}<small>有效至 {{ formatDateTime(invite.expiresAt) }}</small></span>
        <button :disabled="locked || invite.region>player.realm" @click="accept(invite)">接受同行</button>
        <button :disabled="locked" @click="emit('command',{action:'trip-cancel',ticket:invite.ticket})">婉拒邀请</button>
      </li></ul>
    </section>
    <section v-if="selectedMap" class="cult-panel"><h2>同行手记</h2>
      <p>{{ selectedMap.name }} · 已收录 {{ selectedMap.collected }} / {{ selectedMap.routes.length }} 张画页</p>
      <p v-if="!selectedMap.collected">首次走完这里的一条路线，就能把画页挂入洞府。</p>
      <ul v-else class="cult-list"><template v-for="r in selectedMap.routes" :key="r.id"><li v-if="r.page">
        <JourneyPage :page="r.page" :catalog="catalog" />
        <button :disabled="locked" @click="emit('command',{action:'trip-frame',page:journal.framed === region+'/'+r.id ? '' : region+'/'+r.id})">{{ journal.framed === region+'/'+r.id ? '收起画页' : '装裱画页' }}</button>
      </li></template></ul>
    </section>
  </div>
</template>
<style scoped>
.route-landscape { display: block; width: 100%; height: auto; aspect-ratio: 2; object-fit: cover; border-radius: .45rem; margin: .9rem 0; }
.garden-entry { display: flex; align-items: center; gap: .75rem; }
.garden-entry img { flex: none; object-fit: contain; }
.cult-choices.journey-routes { border: 0; padding: 0; margin-block: .8rem; }
.journey-routes legend { font-weight: 650; padding: 0; margin-bottom: .35rem; }
.route-option { display: flex; gap: .6rem; align-items: center; justify-content: space-between; border-block-end: 1px solid var(--fp-border); }
.route-option label { flex: 1; min-width: 0; padding: .35rem .5rem; align-items: center; }
.route-option label input { margin: 0 .25rem 0 0; }
.route-option label small { margin: 0; }
.route-option.route-selected { background: var(--fp-primary-soft); box-shadow: inset 2px 0 var(--fp-primary); }
.route-option a { padding: .55rem; }
</style>
