<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import CultivationPath from '@/components/cultivation/CultivationPath.vue'
import RealmHistory from '@/components/cultivation/RealmHistory.vue'
import CultivationAtlas from '@/components/cultivation/CultivationAtlas.vue'
import AlchemyPanel from '@/components/cultivation/AlchemyPanel.vue'
import EquipmentPanel from '@/components/cultivation/EquipmentPanel.vue'
import GroveCompanion from '@/components/cultivation/GroveCompanion.vue'
import CultivationLook from '@/components/cultivation/CultivationLook.vue'
import JourneyPanel from '@/components/cultivation/JourneyPanel.vue'
import JourneyPage from '@/components/cultivation/JourneyPage.vue'
import RubbingPanel from '@/components/cultivation/RubbingPanel.vue'
import TrialPanel from '@/components/cultivation/TrialPanel.vue'
import type { PetPracticeVisit } from '@/components/pets/petNavigation'
import WorldPanel from '@/components/cultivation/WorldPanel.vue'
import { useCultivationStore } from '@/stores/cultivation'
import { usePageSeo } from '@/composables/usePageSeo'
import { useAuthStore } from '@/stores/auth'

usePageSeo(() => ({ title: '灵宠修仙', path: '/cultivation', robots: 'noindex' }))
const game = useCultivationStore(), auth = useAuthStore()
const tabs = ['洞府', '丹房', '行囊', '炼器坊', '大地图', '山海驿站', '宗门'] as const
const tab = ref<typeof tabs[number]>('洞府'), mounted = ref(false)
const route = inject(routeLocationKey, null)
const practiceVisit = ref<PetPracticeVisit>()
const mapPreview = ref<number>()
const mapPath = ref<'footprints' | 'scent'>()
const stationRegion = ref<number>()
const stationRoute = ref<string>()
const alchemyPill = ref('qi'), alchemyGrade = ref(0)
function openMap(region: number, path?: 'footprints' | 'scent') {
  practiceVisit.value = undefined
  mapPreview.value = region
  mapPath.value = path
  tab.value = '大地图'
}
function viewBoss() {
  if (!game.state) return
  openMap(game.state.world.region)
  void focusPanel('cultivation-boss')
}
function openTrip(region: number | undefined, path: string) {
  stationRegion.value = region
  stationRoute.value = path
  tab.value = '山海驿站'
}
function routeTarget() {
  const query = route?.query
  practiceVisit.value = undefined
  if ((query?.practice === 'boss' || query?.practice === 'encounter') && typeof query.petId === 'string' && query.petId) {
    mapPreview.value = undefined
    mapPath.value = undefined
    practiceVisit.value = { source: query.practice, petId: query.petId }
    tab.value = '大地图'
    return
  }
  const path = query?.route
  if (query?.tab !== 'station' || typeof path !== 'string' || !['foot','pet','cart'].includes(path)) return
  const region = typeof query.region === 'string' && /^[0-8]$/.test(query.region) ? Number(query.region) : undefined
  openTrip(region, path)
}
async function focusPanel(id: string) {
  await nextTick()
  const el = document.getElementById(id)
  if (!el) return
  const details = el.closest('details')
  if (details) details.open = true
  const target = el.tagName === 'DETAILS' ? el.querySelector('summary') : el
  target?.focus({ preventScroll:true })
  target?.scrollIntoView?.({ block:'center' })
}
function guideAlchemy(inventory: boolean, pill = 'entry', grade = 0) {
  alchemyPill.value = pill
  alchemyGrade.value = grade
  tab.value = inventory ? '行囊' : '丹房'
  void focusPanel(inventory ? 'cultivation-stock-' + game.state?.realm + '-' + pill + '-' + grade : 'cultivation-recipe')
}
const framed = computed(() => game.state?.journey.pages.find(p => p.region + '/' + p.route === game.state?.journey.framed))
const locked = computed(() => game.busy || !!game.pending || game.loading || !!game.readError)
const pollInterval = 15_000
const huntInterval = 60_000
const trip = computed(() => game.state?.expedition)
const boss = computed(() => game.state?.world.monsters.find(m => m.target === 'elite'))
const tripRegion = computed(() => game.catalog?.world.regions.find(r => r.id === trip.value?.region))
const mapRegion = computed(() => game.catalog?.world.regions.find(r => r.id === game.state?.world.region))
const backgroundInterval = computed(() => {
  if (tab.value === '山海驿站' || tab.value === '大地图' || boss.value?.autoBattle) return pollInterval
  if (game.state?.hunting) return huntInterval
  return 0
})
let timer: ReturnType<typeof setTimeout> | undefined
function refresh() {
  if (mounted.value && auth.isLoggedIn && !game.busy && !game.loading && !document.hidden) {
    // 停猎后仍可备劫。暂时断网时保留所选护劫丹，等读回成功再允许突破。
    void game.load({ background: tab.value === '洞府' || backgroundInterval.value > 0 })
  }
}
function autoRefresh() {
  if (!game.pending) refresh()
}
function schedule() {
  clearTimeout(timer)
  const state = game.state
  if (!mounted.value || !state || document.hidden || !auth.isLoggedIn || game.loading || game.busy || game.pending) return
  // 短时读错后从本次失败起等待，避免按旧快照中已到期的事件立即重试。
  if (game.readError) {
    if (backgroundInterval.value) timer = setTimeout(autoRefresh, backgroundInterval.value)
    return
  }
  const deadlines: number[] = []
  if (backgroundInterval.value) deadlines.push(state.serverNow + backgroundInterval.value)
  if (tab.value === '大地图' && boss.value?.autoBattle) deadlines.push(state.world.nextAttackAt)
  if (boss.value?.respawnAt && (game.state?.hunting || tab.value === '大地图')) deadlines.push(boss.value.respawnAt)
  if (tab.value === '洞府') deadlines.push(state.trial.readyAt, state.journey.plot?.readyAt ?? 0)
  if (tab.value === '山海驿站') deadlines.push(...state.journey.incoming.map(i => i.expiresAt), state.journey.outgoing?.expiresAt ?? 0)
  const next = Math.min(...deadlines.filter(t => t > state.serverNow))
  const estimatedNow = state.serverNow + Math.max(0, Date.now() - game.receivedAt)
  if (Number.isFinite(next)) timer = setTimeout(autoRefresh, Math.max(500, Math.min(2147483647, next - estimatedNow + 100)))
}
function visibility() { if (document.hidden) clearTimeout(timer); else autoRefresh() }
function realmPercent(xp: number, threshold: number) {
  if (threshold <= 0) return '未知'
  const hundredths = Math.floor(xp * 10000 / threshold)
  return xp > 0 && hundredths === 0 ? '不足 0.01%' : (hundredths / 100) + '%'
}
watch(() => game.owner, () => {
  mapPreview.value = undefined
  mapPath.value = undefined
  stationRegion.value = undefined
  stationRoute.value = undefined
  alchemyPill.value = 'qi'
  alchemyGrade.value = 0
  tab.value = '洞府'
  routeTarget()
  refresh()
}, { flush: 'post' })
watch(() => route?.fullPath, routeTarget)
watch(tab, name => {
  if (name !== '大地图') { mapPreview.value = undefined; practiceVisit.value = undefined }
  if (game.state && (game.readError || Date.now() - game.receivedAt >= pollInterval)) autoRefresh()
})
watch([tab, () => game.state, () => game.loading, () => game.busy, () => game.pending], schedule, { flush: 'post' })
onMounted(() => {
  mounted.value = true
  routeTarget()
  autoRefresh()
  document.addEventListener('visibilitychange', visibility)
})
onBeforeUnmount(() => { mounted.value = false; clearTimeout(timer); document.removeEventListener('visibilitychange', visibility) })
</script>

<template>
  <main class="cultivation fp-page fp-page--wide fp-ui">
    <header class="cult-header">
      <div class="cult-heading"><RouterLink to="/games">鱼游</RouterLink><span aria-hidden="true">／</span><h1>灵宠修仙</h1></div>
      <button v-if="mounted && auth.isLoggedIn" :disabled="game.loading || game.busy" @click="refresh">刷新洞府</button>
    </header>
    <p v-if="mounted && auth.initialized && !auth.isLoggedIn"><RouterLink :to="{ path: '/login', query: { redirect: route?.fullPath ?? '/cultivation' } }">登录后进入洞府</RouterLink></p>
    <p v-else-if="!mounted || (!game.state && !game.readError)" role="status">正在读取洞府…</p>
    <p v-if="game.readError" role="alert">{{ game.readError }} <button :disabled="game.loading" @click="refresh">重新读取</button></p>
    <p v-if="game.message" role="status" class="cult-notice">{{ game.message }}</p>
    <button v-if="game.pending && !game.busy" @click="game.retry()">核对原操作</button>
    <template v-if="mounted && game.state && game.catalog">
      <section class="cult-hero" :class="{ compact:tab !== '洞府' }" aria-label="人物修行状态">
        <img v-if="tab === '洞府'" class="cult-landscape" src="/images/cultivation/abode.webp"
          srcset="/images/cultivation/abode-small.webp 760w, /images/cultivation/abode.webp 1600w"
          sizes="(max-width: 760px) 100vw, 1100px" width="1600" height="640" fetchpriority="high" alt="">
        <div class="cult-hero-copy">
          <small>个人境界</small><h2>{{ game.state.ascended ? '飞升' : game.state.stageName }}</h2>
          <span v-if="tab === '洞府' && game.state.hunting && trip">{{ trip.companion ? trip.companion.name + '与你同行' : '独行历练' }}</span>
          <span v-else-if="tab === '洞府' && game.state.world.companion">{{ game.state.world.companion.name }}在洞府陪伴你</span>
          <span v-else-if="tab === '洞府' && game.state.world.companion === null">独自修行</span>
        </div>
        <div class="cult-resources">
          <div><small>灵石</small><strong>{{ game.state.stones.toLocaleString() }}</strong></div>
          <div><small>气血</small><strong>{{ game.state.hp.toLocaleString() }} / {{ game.state.maxHp.toLocaleString() }}</strong></div>
        </div>
      </section>
      <div class="cult-xp">
        <label for="cult-xp">本境修为 <b>{{ game.state.xp.toLocaleString() }} / {{ game.state.threshold.toLocaleString() }}</b></label>
        <progress id="cult-xp" :max="game.state.threshold" :value="game.state.xp"></progress>
        <small>每日自然修为 {{ game.state.daily.toLocaleString() }} · 丹药加成已用 {{ realmPercent(game.state.bonusUsed, game.state.threshold) }}（上限 {{ realmPercent(game.state.bonusLimit, game.state.threshold) }}）</small>
      </div>
      <nav class="cult-nav" aria-label="修仙玩法"><button v-for="name in tabs" :key="name" :aria-current="tab === name ? 'page' : undefined" @click="tab = name">{{ name }}</button></nav>
      <section v-if="trip && (game.state.hunting || trip.elapsedMs || (tab !== '大地图' && boss?.hp && boss.autoBattle !== undefined))" class="cult-panel expedition-status" aria-label="外出历练状态">
        <div v-if="game.state.hunting || trip.elapsedMs">
          <strong>{{ tripRegion?.name }} · {{ game.state.hunting ? (trip.companion ? '携' + trip.companion.name + '历练中' : '独行历练中') : '历练已暂停' }}</strong>
          <small>有效历练 {{ Math.floor(trip.elapsedMs / 3600000) }} 小时 {{ Math.floor(trip.elapsedMs / 60000) % 60 }} 分钟 · 遇怪 {{ trip.battles }} 次 · 奇遇 {{ trip.encounters }} 次</small>
        </div>
        <div v-if="tab !== '大地图' && boss?.hp && boss.autoBattle !== undefined">
          <small>{{ mapRegion?.name }} · 地块（{{ boss.x + 1 }}，{{ boss.y + 1 }}）</small>
          <button type="button" @click="viewBoss">{{ boss.autoBattle ? '查看首领战况' : '查看首领' }} · {{ boss.name }}</button>
        </div>
      </section>
      <div :key="game.owner">
        <template v-if="tab === '洞府'">
          <CultivationPath :catalog="game.catalog" :player="game.state" :locked="locked"
            @recipe="guideAlchemy(false)" @inventory="(pill, grade) => guideAlchemy(true,pill,grade)"
            @trial="focusPanel('cultivation-trial')" @map="openMap" @history="focusPanel('cultivation-history')" />
          <div class="cult-panel abode-look"><h2>我的洞府</h2><CultivationLook :catalog="game.catalog" :outfit="game.state.gear.equipped.outfit" :dye="game.state.gear.equipped.dye" :paper-doll="game.state.gear.paperDoll" />
            <template v-if="framed"><h3>悬挂画页</h3><JourneyPage :page="framed" :catalog="game.catalog" /></template>
          </div>
          <GroveCompanion :world="game.state.world" :catalog="game.catalog" :realm="game.state.realm" @visit="openMap" />
          <TrialPanel :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" @map="openMap" />
          <JourneyPanel garden @show-region="openMap" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
          <RealmHistory :catalog="game.catalog" :player="game.state" @collections="focusPanel('cultivation-collection-region')" />
          <CultivationAtlas :catalog="game.catalog" :player="game.state" @show-region="openMap" @show-trip="openTrip" @show-garden="focusPanel('cultivation-garden')" />
          <RubbingPanel :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
          <details class="cult-panel"><summary>九境修行表</summary><div class="cult-scroll"><table>
            <thead><tr><th scope="col">境界</th><th scope="col">层数</th><th scope="col">修满所需修为</th><th scope="col">基础突破率</th></tr></thead>
            <tbody><tr v-for="r in game.catalog.realms" :key="r.id"><th scope="row">{{ r.name }}</th><td>{{ r.stages }}</td><td>{{ r.threshold.toLocaleString() }}</td><td>{{ r.base }}%</td></tr></tbody>
          </table></div></details>
          <section class="cult-panel"><h2>近期修行记录</h2>
            <p v-if="!game.state.recent.length">还没有修行记录。</p>
            <ol v-else class="cult-list"><li v-for="(entry, index) in game.state.recent" :key="entry.at + '-' + index">
              <span>{{ typeof entry.result.message === 'string' ? entry.result.message : entry.action }}</span>
              <time :datetime="new Date(entry.at).toISOString()">{{ new Date(entry.at).toLocaleString('zh-CN') }}</time>
            </li></ol>
          </section>
        </template>
        <AlchemyPanel v-else-if="tab === '丹房' || tab === '行囊'" v-model:pill="alchemyPill" v-model:grade="alchemyGrade"
          :catalog="game.catalog" :player="game.state" :locked="locked" :mode="tab" @command="game.submit" @show-region="openMap" />
        <EquipmentPanel v-else-if="tab === '炼器坊'" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
        <JourneyPanel v-else-if="tab === '山海驿站'" :initial-region="stationRegion" :initial-route="stationRoute" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
        <WorldPanel v-else :practice-visit="practiceVisit" :initial-region="mapPreview" :initial-path="mapPath" @show-trip="openTrip" :catalog="game.catalog" :player="game.state" :locked="locked" :mode="tab" @command="game.submit" />
      </div>
    </template>
  </main>
</template>
<style src="@/components/cultivation/cultivation.css"></style>
<style scoped>
.expedition-status { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .65rem; }
.expedition-status small { display: block; }
</style>
