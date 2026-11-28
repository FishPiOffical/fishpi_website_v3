<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import { siteDialogCountKey } from '@/composables/useDialog'
import MaterialIcon from '@/components/cultivation/MaterialIcon.vue'
import CultivationFeedback from '@/components/cultivation/CultivationFeedback.vue'
import CultivationItemHint from '@/components/cultivation/CultivationItemHint.vue'
import CultivationPath from '@/components/cultivation/CultivationPath.vue'
import RealmHistory from '@/components/cultivation/RealmHistory.vue'
import CultivationAtlas from '@/components/cultivation/CultivationAtlas.vue'
import InventoryPanel from '@/components/cultivation/InventoryPanel.vue'
import AlchemyPanel from '@/components/cultivation/AlchemyPanel.vue'
import EquipmentPanel from '@/components/cultivation/EquipmentPanel.vue'
import GroveCompanion from '@/components/cultivation/GroveCompanion.vue'
import CultivationLook from '@/components/cultivation/CultivationLook.vue'
import { playerLookFromGear } from '@/components/cultivation/paperDoll'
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
const destinations = [
  { name: '大地图', art: 'map-0', scene: true, hint: '选择历练地点，寻找首领' },
  { name: '丹房', art: 'furnace', hint: '查看丹方、用料和出丹品质' },
  { name: '行囊', art: 'pill-qi', hint: '清点材料，查看服丹收益' },
  { name: '炼器坊', art: 'gear-tide-sword', hint: '打造装备、试穿和试剑' },
  { name: '山海驿站', art: 'page-0-cart', scene: true, hint: '选择路线、邀请搭子、收集画页' },
  { name: '宗门', art: 'guild-0', hint: '查看宗门丹方与收藏' },
] as const
const homeTools = ['洞府陈设', '洞府灵宠', '洞府灵圃', '渡劫调息'] as const
const journals = ['修行记录', '九境历程', '九境见闻', '图录拓印', '境界总览'] as const
type HomeTool = typeof homeTools[number] | typeof journals[number] | '修行指引'
const tab = ref<typeof destinations[number]['name'] | '洞府'>('洞府')
const homeTool = ref<HomeTool>()
const mounted = ref(false)
const workspace = computed(() => tab.value === '洞府' ? homeTool.value : tab.value)
const hintInstructions: Partial<Record<typeof tab.value, string>> = {
  大地图: '悬停魔兽看掉落', 炼器坊: '悬停装备看属性和用料', 山海驿站: '悬停路线看条件和画页',
  行囊: '悬停看用途，点丹药看本次药效', 宗门: '悬停丹方和收藏看用途与获取条件',
}
const toolGroup = computed(() => homeTools.some(tool => tool === homeTool.value) ? homeTools : journals)
const workspaceTitle = computed(() => {
  if (tab.value !== '洞府') return tab.value
  if (homeTool.value === '修行指引' || homeTool.value === '渡劫调息') return homeTool.value
  return toolGroup.value === homeTools ? '洞府事务' : '修行手记'
})
const dialog = ref<HTMLDialogElement | null>(null)
const workspaceBody = ref<HTMLElement | null>(null)
const workspaceHeading = ref<HTMLElement | null>(null)
const mapSection = ref<'boss' | 'explore' | 'resources'>()
const gardenRegion = ref<number>()
const stationSection = ref<'journal'>()
let invoker: HTMLElement | null = null
let interruptedField: HTMLElement | null = null
function goHome() {
  homeTool.value = undefined
  tab.value = '洞府'
}
function openHomeTool(tool: HomeTool, focusId?: string) {
  if (tool === '渡劫调息' && tab.value === '洞府' && game.state && (game.readError || Date.now() - game.receivedAt >= pollInterval)) autoRefresh()
  gardenRegion.value = undefined
  tab.value = '洞府'
  homeTool.value = tool
  if (focusId) void focusPanel(focusId)
}
function showGarden(region: number) {
  openHomeTool('洞府灵圃', 'cultivation-garden')
  gardenRegion.value = region
}
const siteDialogs = inject(siteDialogCountKey, ref(0))
const interrupted = computed(() => siteDialogs.value > 0)
watch([dialog, workspace, interrupted], ([el, active, blocked], previous) => {
  if (!el || !active) {
    if (el?.open) el.close()
    invoker = interruptedField = null
    return
  }
  if (blocked) {
    if (el.open) {
      interruptedField = el.contains(document.activeElement) ? document.activeElement as HTMLElement : null
      el.close()
    }
    return
  }
  if (!el.open) {
    if (previous[2] && invoker?.isConnected) invoker.focus({ preventScroll: true })
    else invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null
    el.showModal()
    if (interruptedField?.isConnected && el.contains(interruptedField)) interruptedField.focus({ preventScroll: true })
    interruptedField = null
  } else if (active !== previous[1] && !el.contains(document.activeElement)) {
    workspaceHeading.value?.focus({ preventScroll: true })
  }
  if (active !== previous[1] && workspaceBody.value) workspaceBody.value.scrollTop = 0
}, { flush: 'post' })
const route = inject(routeLocationKey, null)
const practiceVisit = ref<PetPracticeVisit>()
const mapPreview = ref<number>()
const mapPath = ref<'footprints' | 'scent'>()
const stationRegion = ref<number>()
const stationRoute = ref<string>()
const alchemyPill = ref('qi'), alchemyGrade = ref(0)
const stockRealm = ref<number>()
function openMap(region: number, path?: 'footprints' | 'scent', section?: 'boss' | 'explore' | 'resources') {
  mapSection.value = section
  practiceVisit.value = undefined
  mapPreview.value = region
  mapPath.value = path
  tab.value = '大地图'
}
function viewBoss() {
  if (!game.state) return
  openMap(game.state.world.region, undefined, 'boss')
}
function openTrip(region: number | undefined, path: string, collected = false) {
  stationSection.value = collected ? 'journal' : undefined
  stationRegion.value = region
  stationRoute.value = path
  tab.value = '山海驿站'
}
function routeTarget() {
  const query = route?.query
  practiceVisit.value = undefined
  if ((query?.practice === 'boss' || query?.practice === 'encounter') && typeof query.petId === 'string' && query.petId) {
    mapPreview.value = undefined
    mapSection.value = undefined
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
function guideAlchemy(inventory: boolean, pill = 'entry', grade = 0, realm = game.state?.realm) {
  stockRealm.value = inventory ? realm : undefined
  alchemyPill.value = pill
  alchemyGrade.value = grade
  tab.value = inventory ? '行囊' : '丹房'
  void focusPanel(inventory ? 'cultivation-stock-' + realm + '-' + pill + '-' + grade : 'cultivation-recipe')
}
const pathActions = {
  recipe: () => guideAlchemy(false),
  inventory: (pill: string, grade: number) => guideAlchemy(true, pill, grade),
  trial: () => openHomeTool('渡劫调息', 'cultivation-trial'),
  map: (region: number) => openMap(region, undefined, 'explore'),
  history: () => openHomeTool('九境历程', 'cultivation-history'),
  details: () => openHomeTool('修行指引'),
}
const framed = computed(() => game.state?.journey.pages.find(p => p.region + '/' + p.route === game.state?.journey.framed))
const playerLook = computed(() => game.state && playerLookFromGear(game.state.gear))
const locked = computed(() => game.busy || !!game.pending || game.loading || !!game.readError)
const pollInterval = 15_000
const huntInterval = 60_000
const trip = computed(() => game.state?.expedition)
const boss = computed(() => game.state?.world.monsters.find(m => m.target === 'elite'))
const tripRegion = computed(() => game.catalog?.world.regions.find(r => r.id === trip.value?.region))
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
  if (tab.value === '洞府' || tab.value === '行囊') deadlines.push(state.trial.readyAt)
  if (tab.value === '洞府') deadlines.push(state.journey.plot?.readyAt ?? 0)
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
  stationSection.value = undefined
  gardenRegion.value = undefined
  alchemyPill.value = 'qi'
  alchemyGrade.value = 0
  goHome()
  mapSection.value = undefined
  routeTarget()
  refresh()
}, { flush: 'post' })
watch(() => route?.fullPath, routeTarget)
watch(tab, name => {
  if (name !== '行囊') stockRealm.value = undefined
  if (name !== '山海驿站') { stationRegion.value = undefined; stationRoute.value = undefined; stationSection.value = undefined }
  if (name !== '大地图') { mapPreview.value = undefined; mapPath.value = undefined; mapSection.value = undefined; practiceVisit.value = undefined }
  if (name !== '洞府') homeTool.value = undefined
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
  <section class="cultivation fp-page fp-page--wide fp-ui" aria-labelledby="cultivation-title">
    <header class="cult-header">
      <div class="cult-heading"><RouterLink to="/games">鱼游</RouterLink><span aria-hidden="true">／</span><h1 id="cultivation-title">灵宠修仙</h1></div>
      <nav v-if="mounted && game.state && game.catalog" class="abode-links" aria-label="洞府">
        <button type="button" aria-haspopup="dialog" @click="openHomeTool('渡劫调息')"><img src="/images/cultivation/pill-guard.webp" width="26" height="26" alt="">渡劫调息</button>
        <button type="button" aria-haspopup="dialog" title="陈设、灵宠与灵圃" @click="openHomeTool('洞府陈设')">洞府事务</button>
        <button type="button" aria-haspopup="dialog" title="修行记录、九境历程与收藏" @click="openHomeTool('修行记录')">修行手记</button>
      </nav>
      <button v-if="mounted && auth.isLoggedIn" class="abode-refresh" :disabled="game.loading || game.busy" @click="refresh">刷新洞府</button>
    </header>
    <p v-if="mounted && auth.initialized && !auth.isLoggedIn"><RouterLink :to="{ path: '/login', query: { redirect: route?.fullPath ?? '/cultivation' } }">登录后进入洞府</RouterLink></p>
    <p v-else-if="!mounted || (!game.state && !game.readError)" role="status">正在读取洞府…</p>
    <CultivationFeedback v-if="!workspace || !game.state || !game.catalog" @refresh="refresh" />
    <template v-if="mounted && game.state && game.catalog">
      <div class="abode-home">
        <div class="abode-board">
          <section class="abode-scene" aria-label="人物修行状态">
            <img class="abode-painting" src="/images/cultivation/abode.webp" srcset="/images/cultivation/abode-small.webp 760w, /images/cultivation/abode.webp 1600w"
              sizes="(max-width: 580px) 100vw, (max-width: 1152px) 60vw, 700px" width="1600" height="640" fetchpriority="high" alt="">
            <div class="abode-scene-copy">
              <small>我的洞府</small>
              <h2>{{ game.state.ascended ? '飞升' : game.state.stageName }}</h2>
              <span v-if="game.state.hunting && trip">{{ trip.companion ? trip.companion.name + '与你同行' : '独行历练' }}</span>
              <span v-else-if="game.state.world.companion">{{ game.state.world.companion.name }}在洞府陪伴你</span>
              <span v-else-if="game.state.world.companion === null">独自修行</span>
            </div>
            <div class="abode-character" aria-hidden="true">
              <CultivationLook marker :catalog="game.catalog" :outfit="game.state.gear.equipped.outfit" :dye="game.state.gear.equipped.dye" :paper-doll="playerLook" />
            </div>
            <div class="abode-vitals">
              <span><MaterialIcon kind="stones" /> 灵石 <b>{{ game.state.stones.toLocaleString() }}</b></span>
              <span>气血 <b>{{ game.state.hp.toLocaleString() }} / {{ game.state.maxHp.toLocaleString() }}</b></span>
            </div>
            <div class="cult-xp">
              <label for="cult-xp">本境修为 <b>{{ game.state.xp.toLocaleString() }} / {{ game.state.threshold.toLocaleString() }}</b></label>
              <progress id="cult-xp" :max="game.state.threshold" :value="game.state.xp"></progress>
            </div>
          </section>
          <aside class="abode-next" aria-label="修行与历练">
            <CultivationPath :catalog="game.catalog" :player="game.state" :locked="locked" v-on="pathActions" />
            <div v-if="(trip && (game.state.hunting || trip.elapsedMs)) || (boss?.hp && boss.autoBattle !== undefined)" class="abode-dispatch" aria-label="外出历练状态">
              <button v-if="trip && (game.state.hunting || trip.elapsedMs)" type="button" @click="openMap(trip.region, undefined, 'explore')">
                {{ tripRegion?.name }} · {{ game.state.hunting ? '历练中' : '已暂停' }}
              </button>
              <button v-if="boss?.hp && boss.autoBattle !== undefined" type="button" @click="viewBoss">
                {{ boss.autoBattle ? '查看首领战况' : '查看首领' }} · {{ boss.name }}
              </button>
            </div>
          </aside>
        </div>
        <nav class="cult-nav" aria-label="修仙玩法">
          <button v-for="place in destinations" :key="place.name" type="button" aria-haspopup="dialog" :aria-current="tab === place.name ? 'page' : undefined"
            :title="place.hint" :class="{ 'scenic-door': 'scene' in place }" @click="tab = place.name">
            <span class="abode-door-art"><img :src="'/images/cultivation/' + place.art + '.webp'" alt="" width="96" height="80"></span>
            <span>{{ place.name }}</span>
          </button>
        </nav>
      </div>
      <dialog ref="dialog" class="cult-workspace" aria-labelledby="cult-workspace-title" @cancel.prevent="goHome">
        <template v-if="workspace">
          <header class="workspace-head">
            <h2 ref="workspaceHeading" id="cult-workspace-title" tabindex="-1" autofocus>{{ workspaceTitle }}</h2>
            <small class="item-hint-instruction" aria-hidden="true">{{ workspace === '渡劫调息' ? '悬停看药效，点选试算成功率' : hintInstructions[tab] ?? '悬停物品看详情' }}</small>
            <button type="button" @click="goHome">返回洞府 <span aria-hidden="true">×</span></button>
          </header>
          <CultivationFeedback @refresh="refresh" />
          <div ref="workspaceBody" class="workspace-body" :key="game.owner">
            <CultivationPath v-if="workspace === '修行指引'" expanded :catalog="game.catalog" :player="game.state" :locked="locked" v-on="pathActions" />
            <template v-else-if="tab === '洞府'">
              <div v-if="homeTool !== '渡劫调息'" class="cult-tools" role="group" aria-label="洞府工具"><button v-for="tool in toolGroup"
                :key="tool" type="button" :aria-pressed="homeTool === tool" @click="openHomeTool(tool)">{{ tool }}</button></div>
              <TrialPanel v-if="homeTool === '渡劫调息'" :catalog="game.catalog" :player="game.state" :received-at="game.receivedAt" :locked="locked" @command="game.submit"
                @inventory="(pill, grade) => guideAlchemy(true, pill, grade)" @map="r => openMap(r, undefined, 'explore')" />
              <section v-else-if="homeTool === '洞府陈设'" class="cult-panel abode-look"><h2>我的洞府</h2>
                <CultivationLook :catalog="game.catalog" :outfit="game.state.gear.equipped.outfit" :dye="game.state.gear.equipped.dye" :paper-doll="playerLook" />
                <template v-if="framed"><h3>悬挂画页</h3><JourneyPage :page="framed" :catalog="game.catalog" /></template>
                <p v-else>尚未装裱画页。</p>
                <button type="button" @click="openTrip(game.state.world.region, 'foot')">前往山海驿站</button>
              </section>
              <template v-else-if="homeTool === '洞府灵宠'">
                <GroveCompanion v-if="game.state.world.groveJournal !== undefined" :world="game.state.world" :catalog="game.catalog" :realm="game.state.realm" @visit="openMap" />
                <p v-else>当前服务未提供洞府灵宠手记。</p>
              </template>
              <JourneyPanel v-else-if="homeTool === '洞府灵圃'" :initial-region="gardenRegion" garden @show-region="r => openMap(r, undefined, 'resources')" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
              <RealmHistory v-else-if="homeTool === '九境历程'" open :catalog="game.catalog" :player="game.state" @collections="openHomeTool('九境见闻', 'cultivation-collection-region')" />
              <CultivationAtlas v-else-if="homeTool === '九境见闻'" :catalog="game.catalog" :player="game.state" @show-region="(r, path) => openMap(r, path, path ? 'explore' : 'resources')" @show-trip="openTrip" @show-garden="showGarden" />
              <RubbingPanel v-else-if="homeTool === '图录拓印'" open :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
              <section v-else-if="homeTool === '境界总览'" class="cult-panel">
                <h3>九境修行表</h3><p>每日自然修为 {{ game.state.daily.toLocaleString() }} · 丹药加成已用 {{ realmPercent(game.state.bonusUsed, game.state.threshold) }}（上限 {{ realmPercent(game.state.bonusLimit, game.state.threshold) }}）</p>
                <div class="cult-scroll"><table>
                  <thead><tr><th scope="col">境界</th><th scope="col">层数</th><th scope="col">修满所需修为</th><th scope="col">基础突破率</th></tr></thead>
                  <tbody><tr v-for="r in game.catalog.realms" :key="r.id"><th scope="row">{{ r.name }}</th><td>{{ r.stages }}</td><td>{{ r.threshold.toLocaleString() }}</td><td>{{ r.base }}%</td></tr></tbody>
                </table></div>
              </section>
              <section v-else class="cult-panel"><h2>近期修行记录</h2>
                <p v-if="!game.state.recent.length">还没有修行记录。</p>
                <ol v-else class="cult-list"><li v-for="(entry, index) in game.state.recent" :key="entry.at + '-' + index">
                  <span>{{ typeof entry.result.message === 'string' ? entry.result.message : entry.action }}</span>
                  <time :datetime="new Date(entry.at).toISOString()">{{ new Date(entry.at).toLocaleString('zh-CN') }}</time>
                </li></ol>
              </section>
            </template>
            <InventoryPanel v-else-if="tab === '行囊'" :catalog="game.catalog" :player="game.state" :locked="locked"
              :stock-realm="stockRealm" :pill="alchemyPill" :grade="alchemyGrade" @command="game.submit" @trial="pathActions.trial" @alchemy="tab = '丹房'" />
            <AlchemyPanel v-else-if="tab === '丹房'" v-model:pill="alchemyPill" v-model:grade="alchemyGrade"
              :refined="game.refined" :refining="game.refining" @show-stock="(r, pill, grade) => guideAlchemy(true, pill, grade, r)"
              :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" @show-region="r => openMap(r, undefined, 'resources')" />
            <EquipmentPanel v-else-if="tab === '炼器坊'" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
            <JourneyPanel v-else-if="tab === '山海驿站'" :initial-region="stationRegion" :initial-route="stationRoute" :initial-section="stationSection" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
            <WorldPanel v-else :practice-visit="practiceVisit" :initial-region="mapPreview" :initial-section="mapSection" :initial-path="mapPath" @show-trip="openTrip"
              :catalog="game.catalog" :player="game.state" :locked="locked" :mode="tab" @command="game.submit" />
          </div>
          <CultivationItemHint v-if="!interrupted" :key="game.owner + '/' + workspace" :host="workspaceBody" />
        </template>
      </dialog>
    </template>
  </section>
</template>
<style src="@/components/cultivation/cultivation.css"></style>
