<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationPortraitVariant, CultivationState } from '@/api/v3-cultivation'
import { encounterPageArt, firstEncounterForReport, type EncounterPath } from '@/components/cultivation/encounterPages'
import type { PetPracticeVisit } from '@/components/pets/petNavigation'
import RegionExplore from './RegionExplore.vue'
import CultivationLook from './CultivationLook.vue'
import CultivationVisitorDetails from './CultivationVisitorDetails.vue'
import GuildPanel, { type GuildRecipe } from './GuildPanel.vue'
import MaterialIcon from './MaterialIcon.vue'
import RegionLoot from './RegionLoot.vue'
import RegionDrops from './RegionDrops.vue'
import { monsterDropDescription } from './monsterDrops'
import { craftMaterialCost, kilnFormula, materialDescription, type KilnRecipe } from './materialDescription'
import { cultivationPillName } from './inventoryPill'
import { battleCompanion, gearForgeCost, gearMarkCost, type BattleSlot, type GearGatheringPiece } from './gearDetails'
import PathBattleHelp from './PathBattleHelp.vue'
import { gearBattleEffects } from './gearBattleReport'
import { nextPathLevel, pathName, type PathRefinement } from './pathDetails'
import PetBattleHelp from './PetBattleHelp.vue'
import PetHomeGrowth from './PetHomeGrowth.vue'
import CultivationTerrain from './CultivationTerrain.vue'
import { faceDescription, outfitDye, playerLookFromGear, wornOutfit } from './paperDoll'
import { dyeColor } from './itemArt'
import { formatDateTime } from '@/utils/time'

export type GatheringTarget =
  | ({ from: '丹房' } & KilnRecipe)
  | ({ from: '宗门丹坊'; guildId: string } & GuildRecipe)
  | ({ from: '宗门共建'; guildId: string } & GuildRecipe)
  | ({ from: '修行功法' } & PathRefinement)
  | { from: '炼器坊'; task: 'craft'; realm: number; item: string; slot?: BattleSlot | '' }
  | ({ from: '炼器坊' } & GearGatheringPiece)

const props = defineProps<{
  player: CultivationState; catalog: CultivationCatalog; mode: '大地图' | '宗门'; locked: boolean
  variant?: CultivationPortraitVariant
  practiceVisit?: PetPracticeVisit
  gathering?: GatheringTarget
  initialRegion?: number; initialPath?: EncounterPath; initialSection?: 'explore' | 'boss' | 'resources'
}>()
const emit = defineEmits<{
  command: [input: CultivationInput]; artifact: [region: number]; 'show-trip': [region: number, route: string]; 'show-region': [region: number, theme: number, study?: boolean]
  'read-encounter': [region: number, path: EncounterPath, trigger: HTMLButtonElement, source?: 'reports']
}>()
const world = computed(() => props.player.world)
const playerLook = computed(() => playerLookFromGear(props.player.gear))
const playerDye = computed(() => dyeColor(props.catalog, outfitDye(props.catalog, wornOutfit(playerLook.value), props.player.gear.equipped.dye)))
const region = computed(() => props.catalog.world.regions.find(r => r.id === world.value.region))
const inspecting = ref(false)
const selectedTile = ref<{ x: number; y: number } | null>(null)
const visitorsAtTile = computed(() => {
  const tile = selectedTile.value
  return tile ? world.value.nearby.filter(p => p.x === tile.x && p.y === tile.y) : []
})

function setInspection(active: boolean) {
  if (active) section.value = 'terrain'
  inspecting.value = active
  if (!active) selectedTile.value = null
}
function inspectTile(x: number, y: number) {
  if (inspecting.value) {
    section.value = 'terrain'
    selectedTile.value = { x, y }
  }
}
watch([() => props.mode, () => world.value.region], () => setInspection(false))
const boss = computed(() => world.value.monsters.find(m => m.target === 'elite'))
const resting = computed(() => props.player.hp <= 0 || props.player.serverNow < world.value.nextAttackAt)
const canFeedBoss = computed(() => !!battleCompanion(props.player))
const itemName = (id: string) => props.catalog.gear.items.find(i => i.id === id)?.name
const destination = ref(props.catalog.world.regions.find(r => r.id === props.initialRegion)?.id ?? world.value.region)
const previewRegion = computed(() => props.catalog.world.regions.find(r => r.id === destination.value))
const mapSupplies = computed(() => {
  const target = props.gathering
  if (!target || target.realm !== destination.value) return
  if (target.from === '修行功法') {
    const next = nextPathLevel(props.catalog, props.player)
    if (!next || next.level !== target.level || next.realm !== target.realm) return
    const cost = craftMaterialCost(props.catalog, props.player, next.realm, next)
    return { recipe: pathName(target.discipline, target.oath) + ' · 功法第 ' + next.level + ' 重', realm: cost.tier?.name, ready: cost.affordable, owned: false }
  }
  if (target.from === '炼器坊') {
    const item = props.catalog.gear.items.find(i => i.id === target.item)
    if (!item) return
    if (target.task === 'engrave') {
      const mark = props.catalog.gear.marks?.find(m => m.id === target.mark && m.slot === item.slot)
      if (!mark) return
      const cost = gearMarkCost(props.catalog, props.player, mark)
      const realm = props.catalog.realms.find(r => r.id === target.pieceRealm)?.name
      return { recipe: item.name + ' · ' + mark.name + '纹', realm, ready: cost.affordable, owned: false }
    }
    const cost = gearForgeCost(props.catalog, props.player, target.realm)
    if (cost) return { recipe: item.name + (target.task === 'reforge' ? '重铸' : '图纸'), realm: cost.tier?.name, ready: cost.affordable, owned: false }
    return
  }
  if (target.from === '丹房') {
    const selected = kilnFormula(props.catalog, target)
    if (!selected) return
    const cost = craftMaterialCost(props.catalog, props.player, target.realm, selected.formula)
    const recipe = [cultivationPillName(props.catalog, target.pill, target.realm), selected.variant?.name, props.catalog.catalysts[target.grade]].filter(Boolean).join(' · ')
    return { recipe, realm: cost.tier?.name, ready: cost.affordable && (cost.stock?.catalysts[target.grade] ?? 0) > 0, owned: false }
  }
  const theme = props.catalog.world.themes.find(t => t.id === target.theme)
  if (!theme) return
  if (target.from === '宗门共建') {
    const formula = props.catalog.world.guildStudy
    if (!formula) return
    const cost = craftMaterialCost(props.catalog, props.player, target.realm, formula)
    const study = world.value.guild?.study
    const done = study?.projects.some(p => p.theme === theme.id && p.unlocked)
    const status = done ? '客方已开放，无需再备料' : study?.contributedToday ? '今日已共建' : ''
    return { recipe: theme.name + '共建', realm: cost.tier?.name, ready: cost.affordable, owned: false, status }
  }
  const cost = craftMaterialCost(props.catalog, props.player, target.realm, { herb: theme.costHerb, beast: theme.costBeast, feeUnits: theme.feeUnits })
  const owned = world.value.collection.some(item => item.theme === target.theme && item.realm === target.realm)
  return { recipe: theme.recipe, realm: cost.tier?.name, ready: cost.affordable, owned }
})
const onMap = computed(() => destination.value === world.value.region)
const inspectingTile = computed(() => onMap.value && inspecting.value && selectedTile.value !== null)
const mapBoss = computed(() => onMap.value ? boss.value : undefined)
const bossName = computed(() => mapBoss.value?.name || previewRegion.value?.eliteName)
const bossDetail = computed(() => monsterDropDescription(props.catalog, destination.value, 'elite'))
const ordinaryDetail = computed(() => monsterDropDescription(props.catalog, destination.value, 'normal'))
const huntingHere = computed(() => props.player.hunting && props.player.expedition?.region === destination.value)
const regionPicker = ref<HTMLSelectElement | null>(null)
const mapTools = [['terrain', '地形'], ['explore', '历练'], ['boss', '首领'], ['resources', '物产'], ['reports', '战报']] as const
type MapSection = typeof mapTools[number][0]
const section = ref<MapSection>('terrain')
function markEffects(damage?: number, blocked?: number) {
  const effects = []
  if (damage) effects.push('破锋多打 ' + damage + ' 点')
  if (blocked) effects.push('守元少挨 ' + blocked + ' 点')
  return effects.join('，')
}
function battleHealth(remaining: number, maximum?: number) {
  const hp = remaining.toLocaleString('zh-CN')
  return maximum === undefined ? hp : hp + ' / ' + maximum.toLocaleString('zh-CN')
}
const expeditionReports = computed(() => (props.player.expedition?.recent ?? []).map(entry => {
  const area = props.catalog.world.regions.find(r => r.id === entry.region)
  const page = area && firstEncounterForReport(world.value, entry)
  const thumbnail = page && encounterPageArt(entry.region, page.path, true)
  const byline = [area?.name, entry.kind === 'battle' ? '遇怪' : '奇遇', formatDateTime(entry.at)].filter(Boolean).join(' · ')
  return { entry, page, thumbnail, byline }
}).reverse())
const toolPane = ref<HTMLElement | null>(null)
watch(section, () => { if (toolPane.value) toolPane.value.scrollTop = 0 })

async function openInitialSection() {
  if (props.mode !== '大地图' || props.practiceVisit) return
  const area = props.catalog.world.regions.find(r => r.id === props.initialRegion)
  if (area) destination.value = area.id
  const target = props.initialSection ?? (props.initialPath ? 'explore' : 'terrain')
  section.value = target
  await nextTick()
  if (section.value !== target || props.practiceVisit) return
  if (target === 'boss') focusBoss()
  else if (area) regionPicker.value?.focus({ preventScroll: true })
}
onMounted(openInitialSection)
watch([() => props.mode, () => props.initialRegion, () => props.initialPath, () => props.initialSection], openInitialSection)
const exploreForm = ref<InstanceType<typeof RegionExplore> | null>(null)
const bossHeading = ref<HTMLElement | null>(null)
const visitNotice = ref<HTMLElement | null>(null)
const noBossNotice = ref<HTMLElement | null>(null)
const visitMatches = computed(() => !!props.practiceVisit && props.practiceVisit.petId === world.value.companion?.id)
const bossRewardsFull = computed(() => world.value.daily.elite >= props.catalog.world.limits.elite)
const bossNeedsPet = computed(() => visitMatches.value && props.practiceVisit?.source === 'boss' && !boss.value?.hits
  && !bossRewardsFull.value && !!props.player.expedition?.startedAt && !canFeedBoss.value && selectedMode.value === 'reward')
async function focusCompanion() {
  section.value = 'explore'
  await nextTick()
  exploreForm.value?.focusCompanion()
}
async function openRoute() {
  section.value = 'explore'
  await nextTick()
  exploreForm.value?.focusRoute()
}
async function openBoss() {
  section.value = 'boss'
  await nextTick()
  focusBoss()
}
function focusBoss() {
  const target = bossHeading.value ?? noBossNotice.value
  target?.focus({ preventScroll: true })
  target?.scrollIntoView?.({ block: 'nearest' })
}
let appliedVisit: PetPracticeVisit | undefined
watch([() => props.practiceVisit, () => props.locked, () => props.mode], async ([visit, locked, mode]) => {
  if (!visit || mode !== '大地图') { appliedVisit = undefined; return }
  if (locked || visit === appliedVisit) return
  destination.value = world.value.region
  section.value = visit.source === 'boss' ? 'boss' : 'explore'
  await nextTick()
  if (props.practiceVisit !== visit || props.mode !== '大地图' || props.locked || appliedVisit === visit) return
  appliedVisit = visit
  if (visitMatches.value && visit.source === 'encounter') exploreForm.value?.focusCompanion()
  else if (visitMatches.value && visit.source === 'boss') focusBoss()
  else {
    visitNotice.value?.focus({ preventScroll: true })
    visitNotice.value?.scrollIntoView?.({ block: 'center' })
  }
}, { immediate: true, flush: 'post' })
const previewSeed = computed(() => props.catalog.journey.seeds.find(s => s.region === destination.value))
const gatherStatus = computed(() => {
  const flower = previewSeed.value
  if (!flower) return ''
  if (props.player.gear.owned.some(i => i.id === flower.dye)) return '已掌握染方'
  if (props.player.journey.plot?.region === flower.region) return '已在洞府种下'
  if (props.player.journey.seeds.includes(flower.region)) return '已采种，可回洞府种下'
  return ''
})
const selectedMode = ref<'reward' | 'assist'>('reward'), feed = ref(false)
watch([() => world.value.region, () => boss.value?.generation], () => {
  selectedMode.value = 'reward'
  feed.value = false
})
watch([() => world.value.companion?.id, canFeedBoss], () => { feed.value = false })
watch(() => world.value.region, (id, previous) => {
  if (destination.value === previous) destination.value = id
})
const tier = (id: number) => props.catalog.realms.find(r => r.id === id)
const bossHpPercent = computed(() => {
  const m = mapBoss.value
  return m && m.maxHp > 0 ? Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100)) : 0
})
const playerHpPercent = computed(() => props.player.maxHp > 0 ? Math.max(0, Math.min(100, (props.player.hp / props.player.maxHp) * 100)) : 0)
function joinBoss() {
  const m = boss.value
  if (props.locked || resting.value || bossNeedsPet.value || !m || m.autoBattle !== false || m.hp <= 0) return
  emit('command', { action: 'boss-join', region: world.value.region, generation: m.generation,
    mode: m.mode ?? selectedMode.value, feed: canFeedBoss.value && feed.value && !m.countered && props.player.food > 0 })
}
function useSeal(seal: 'attack' | 'guard') {
  const m = boss.value
  if (props.locked || !m?.autoBattle || m.charge !== 4) return
  emit('command', { action: 'attack', region: world.value.region, target: 'elite', generation: m.generation, seal })
}
function travel(x: number, y: number, region = world.value.region) {
  emit('command', { action: 'travel', x, y, region })
}
function enterRegion() {
  const target = props.catalog.world.regions.find(r => r.id === destination.value)
  if (props.locked || !target || target.id > props.player.realm || target.id === world.value.region) return
  travel(Math.floor(target.width / 2), Math.floor(target.height / 2), target.id)
}
</script>
<template>
  <div v-if="mode === '大地图' && region" class="world-workspace">
    <div class="atlas-bar">
      <form class="cult-inline region-picker" @submit.prevent="enterRegion">
        <label>历练区域
          <select ref="regionPicker" v-model="destination">
            <option v-for="r in catalog.world.regions" :key="r.id" :value="r.id">{{ r.name }} · {{ tier(r.id)?.name }}{{ r.id > player.realm ? '（未解锁）' : '' }}</option>
          </select>
        </label>
        <button v-if="!onMap" class="cult-primary" :disabled="locked || destination > player.realm">进入区域</button>
      </form>
      <div class="cult-tools" role="group" aria-label="地图工具">
        <button v-for="[key, label] in mapTools" :key="key" type="button" :aria-pressed="section === key" @click="section = key">{{ label }}</button>
      </div>
    </div>
    <div class="realm-strip" role="group" aria-label="九境地脉">
      <button v-for="r in catalog.world.regions" :key="r.id" type="button" class="realm-node"
        :class="{ active: destination === r.id, current: world.region === r.id, locked: r.id > player.realm }"
        :aria-pressed="destination === r.id" @click="destination = r.id">
        <span class="realm-node-thumb">
          <img v-if="r.id >= 0 && r.id < 9" :src="cultivationImage('map-' + r.id + '.webp')" width="44" height="44" loading="lazy" alt="">
        </span>
        <span class="realm-node-copy">
          <strong>{{ r.name }}</strong>
          <small>{{ world.region === r.id ? '所在' : r.id > player.realm ? '未解锁' : tier(r.id)?.name }}</small>
        </span>
      </button>
    </div>
    <p v-if="practiceVisit && !visitMatches" ref="visitNotice" tabindex="-1">当前同行灵宠已变更。<RouterLink to="/pets#pet-activities">返回家园查看技能</RouterLink></p>

    <div class="world-columns" :class="{ 'show-terrain': section === 'terrain' }">
      <div class="world-terrain">
        <template v-if="onMap">
          <CultivationTerrain :key="region.id" :region="region" :world="world" :locked="locked" :catalog="catalog"
            :inspect="inspecting" :selected-tile="selectedTile" :roaming="huntingHere || boss?.autoBattle" @inspect="inspectTile"
            :boss-detail="bossDetail" :look="playerLook" :variant="variant" :dye="playerDye" :relic="player.gear.equipped.relic" @move="travel" />
          <div class="map-toolbar">
            <span>我在（{{ world.x + 1 }}，{{ world.y + 1 }}）</span>
            <div class="map-modes" role="group" aria-label="地图操作">
              <button type="button" :aria-pressed="!inspecting" @click="setInspection(false)">地块移动</button>
              <button type="button" :aria-pressed="inspecting" @click="setInspection(true)">查看道友</button>
            </div>
          </div>
          <p v-if="inspecting" class="map-hint">{{ world.nearby.length ? '点有道友的地块查看装扮。' : '附近暂时没有其他道友。' }}</p>
        </template>
        <div v-else-if="previewRegion" class="map-preview">
          <img :src="cultivationImage('map-' + destination + '.webp')" width="512" height="512" alt="">
          <strong>{{ previewRegion.name }} · 区域预览</strong>
        </div>
      </div>
      <section ref="toolPane" class="world-tool">
        <div v-if="(section === 'terrain' && !inspectingTile) || (section === 'boss' && mapBoss)" class="map-bestiary">
          <div class="boss-profile">
            <span v-if="bossName" class="boss-art" role="img" tabindex="0" :aria-label="bossName" :data-item-name="bossName" :aria-description="bossDetail">
              <img :src="cultivationImage('monster-' + destination + '-elite.webp')" width="90" height="90" alt="">
            </span>
            <div>
              <small>{{ onMap ? '区域首领' : '首领图鉴' }}</small>
              <h3 ref="bossHeading" id="cultivation-boss" tabindex="-1">{{ bossName || '本图首领' }}</h3>
              <template v-if="mapBoss && mapBoss.hp > 0">
                <span class="boss-location">{{ mapBoss.autoBattle ? '交战中' : '已现身' }} · 地块（{{ mapBoss.x + 1 }}，{{ mapBoss.y + 1 }}）</span>
                <progress :value="mapBoss.hp" :max="mapBoss.maxHp" :aria-label="mapBoss.name + '气血'"></progress>
                <div class="boss-hp-meta"><small>气血 {{ mapBoss.hp }} / {{ mapBoss.maxHp }}</small><b>{{ Math.ceil(bossHpPercent) }}%</b></div>
              </template>
              <small v-else-if="mapBoss">已击败 · {{ mapBoss.respawnAt > 0 ? formatDateTime(mapBoss.respawnAt) + ' 再次现身' : '等待再次现身' }}</small>
              <small v-else>{{ onMap ? '本图暂无首领可迎战。' : '进入区域后可查看首领踪迹。' }}</small>
            </div>
          </div>
          <button v-if="section === 'terrain' && mapBoss && mapBoss.hp > 0 && mapBoss.autoBattle !== undefined" type="button" class="cult-primary" @click="openBoss">{{ mapBoss.autoBattle ? '查看战况' : '准备迎战' }}</button>
        </div>
        <template v-if="section === 'terrain'">
          <div v-if="previewRegion && !inspectingTile" class="map-encounters">
            <div class="quarry-profile" tabindex="0" :data-item-name="previewRegion.ordinaryName" :aria-description="ordinaryDetail">
              <img :src="cultivationImage('monster-' + destination + '-normal.webp')" width="58" height="58" alt="">
              <div><small>历练途中随机遇到</small><strong>{{ previewRegion.ordinaryName }}</strong></div>
            </div>
            <button type="button" @click="openRoute">{{ huntingHere ? '当前路线' : '选择路线' }}</button>
          </div>
          <template v-if="destination === world.region">
            <section v-if="inspecting && selectedTile" class="tile-visitors" aria-label="地块道友">
              <h3 aria-live="polite">地块（{{ selectedTile.x + 1 }}，{{ selectedTile.y + 1 }}） · {{ visitorsAtTile.length }} 位道友</h3>
              <p v-if="!visitorsAtTile.length">这块地上暂时没有其他道友。</p>
              <ul v-else class="visitor-cards">
                <li v-for="(p, i) in visitorsAtTile" :key="i">
                  <strong>{{ p.name }}</strong>
                  <CultivationLook large :catalog="catalog" :outfit="p.outfit" :dye="p.dye" :paper-doll="p.paperDoll" :variant="p.portraitVariant" :relic="p.relic" />
                  <small v-if="p.paperDoll?.face">{{ faceDescription(p.paperDoll.face) }}</small>
                </li>
              </ul>
            </section>
            <details v-if="inspecting"><summary>同图道友（{{ world.nearby.length }}）</summary>
              <p v-if="!world.nearby.length">附近暂时没有其他道友。</p>
              <ul v-else class="cult-list"><li v-for="(p, i) in world.nearby" :key="i"><CultivationVisitorDetails :catalog="catalog" :visitor="p" /></li></ul>
            </details>
          </template>
          <button class="station-link" type="button" @click="emit('show-trip', destination, 'foot')">{{ previewRegion?.name }}驿站路线 ›</button>
        </template>
        <div v-show="section === 'explore'">
          <button v-if="catalog.artifacts && player.artifacts && destination <= player.realm" class="station-link" type="button" @click="emit('artifact', destination)">山海留影镜 · 指定奇遇 ›</button>
          <RegionExplore ref="exploreForm" v-if="previewRegion" :area="previewRegion" :player="player" :locked="locked" :specialties="catalog.petSpecialties"
            :initial-path="initialRegion === destination ? initialPath : undefined" @command="emit('command', $event)"
            @read-encounter="(region, path, trigger) => emit('read-encounter', region, path, trigger)" />
          <template v-if="visitMatches && destination === world.region">
            <p v-if="practiceVisit?.source === 'encounter' && world.daily.explore >= catalog.world.limits.explore">今日奇遇奖励已领满，明天的有奖奇遇可以继续练习。</p>
            <button v-if="practiceVisit?.source === 'boss' && boss" type="button" @click="openBoss">查看{{ boss.name }}</button>
          </template>
          <details><summary>游园助力</summary>
            <ul class="cult-list"><li><RouterLink :to="{ path: '/pets', query: { region: destination } }">洞府灵宠</RouterLink><span>{{ world.companion ? '携宠历练时攻击提高 10%' : '独行也可历练' }}</span></li>
              <li><RouterLink :to="{ path: '/parking', query: { region: destination } }">车库</RouterLink><span>{{ world.fusion.garage ? '探索间隔缩至 15 分钟' : '尚无出行加成' }}</span></li>
              <li><RouterLink :to="{ path: '/partners', query: { region: destination } }">经营搭子</RouterLink><span><MaterialIcon v-if="world.fusion.partners" kind="herb" :realm="destination" />{{ world.fusion.partners ? '每次有奖探索多得 1 份灵植' : '尚无采集加成' }}</span></li></ul>
          </details>
        </div>
        <template v-if="section === 'resources'">
          <h2>{{ previewRegion?.name }}物产</h2>
          <div v-if="mapSupplies" class="map-supply">
            <span>{{ mapSupplies.realm }}阶 · {{ mapSupplies.recipe }}</span>
            <small v-if="'status' in mapSupplies && mapSupplies.status">{{ mapSupplies.status }}</small>
            <small v-else-if="mapSupplies.owned">藏阁已收录</small>
            <small v-else-if="mapSupplies.ready">用料已齐</small>
            <button v-else type="button" @click="openRoute">去历练备料</button>
          </div>
          <RegionDrops :catalog="catalog" :region-id="destination" />
          <div v-if="previewSeed" class="seed-gather">
            <div class="seed-info" tabindex="0" :data-item-name="previewSeed.name" :aria-description="(previewRegion ? '在' + previewRegion.name : '到产地') + '采种，回洞府灵圃培育 ' + catalog.journey.growHours + ' 小时可收取染方。'">
              <img v-if="destination >= 0 && destination < 9" :src="cultivationImage('seed-' + destination + '.webp')" width="36" height="36" loading="lazy" alt="">
              <div><strong>{{ previewSeed.name }}</strong><small>染方 · {{ itemName(previewSeed.dye) || previewSeed.dye }}</small></div>
            </div>
            <template v-if="destination === world.region">
              <small v-if="gatherStatus">{{ gatherStatus }}</small>
              <button v-else type="button" :disabled="locked" :aria-label="'采集' + previewSeed.name + '染种'"
                @click="emit('command', { action: 'garden-gather', region: destination })">采染种</button>
            </template>
          </div>
        </template>
        <template v-if="section === 'boss'">
          <p v-if="destination !== world.region">进入{{ previewRegion?.name }}后可查看当地首领。</p>
          <section v-else-if="boss" aria-labelledby="cultivation-boss">
            <template v-if="visitMatches && practiceVisit?.source === 'boss' && boss.hp > 0">
              <p v-if="boss.hits">本场按首次出手时的同行灵宠结算。</p>
              <p v-else-if="bossNeedsPet">{{ player.expedition?.path === 'footprints' ? '当前路线是独行。' : '当前路线携带的是另一只灵宠。' }}先确认携宠路线，再按贡献领奖，{{ world.companion?.name }}就能随你练习。
                <button type="button" @click="focusCompanion">设置携宠历练</button></p>
            </template>
            <template v-if="boss.hp > 0 && boss.autoBattle !== undefined">
              <p v-if="boss.mode">本场已选{{ boss.mode === 'reward' ? '领奖' : '帮道友打' }}。</p>
              <fieldset v-else class="cult-choices"><legend>本场首领奖励</legend>
                <label><input v-model="selectedMode" type="radio" name="boss-loot" value="reward">按贡献领奖</label>
                <label><input v-model="selectedMode" type="radio" name="boss-loot" value="assist">帮道友打（放弃本场奖励）</label>
              </fieldset>
              <small v-if="bossRewardsFull">今日首领奖励已领完，仍可参战。<template v-if="visitMatches && practiceVisit?.source === 'boss'">明天可继续练习。</template></small>
              <p v-if="boss.fed"><MaterialIcon kind="food" />灵宠已进食，本场首次反击已减伤。</p>
              <label v-else-if="canFeedBoss && !boss.countered && !boss.autoBattle" class="cult-check"><input v-model="feed" type="checkbox" :disabled="locked || !player.food"><span><MaterialIcon kind="food" />首次被反击时喂一份兽粮，减伤 25%（持有 {{ player.food }} 份）</span></label>
              <template v-if="boss.autoBattle">
                <div class="boss-duel-hud">
                  <div class="duel-stat-row">
                    <div><span>我方气血</span><b>{{ player.hp }} / {{ player.maxHp }}</b></div>
                    <div class="duel-bar player"><i :style="{ width: playerHpPercent + '%' }"></i></div>
                  </div>
                  <div class="duel-counters">
                    <span><b>{{ boss.hits }}</b><small>已出招</small></span>
                    <span><b>{{ boss.counters }}</b><small>遭反击</small></span>
                  </div>
                </div>
                <p class="duel-tip">正在自动迎战，离开地图后仍会出招。</p>
                <div v-if="boss.technique" class="boss-technique-box">
                  <div class="technique-head">
                    <strong>战技 · {{ itemName(boss.technique) }}</strong>
                    <span v-if="boss.technique === 'tide-seal'" class="charge-orbs" :aria-label="'蓄力 ' + boss.charge + '/4'">
                      <i v-for="n in 4" :key="n" :class="{ filled: n <= (boss.charge ?? 0) }" aria-hidden="true"></i>
                      <b>{{ boss.charge }}/4</b>
                    </span>
                  </div>
                  <div v-if="boss.technique === 'tide-seal' && boss.charge === 4" class="cult-actions">
                    <button class="cult-primary" :disabled="locked || !!boss.queuedSeal" @click="useSeal('attack')">放印出击</button>
                    <button :disabled="locked || !!boss.queuedSeal" @click="useSeal('guard')">结印护身</button>
                  </div>
                  <small v-if="boss.queuedSeal">下一击将{{ boss.queuedSeal === 'attack' ? '放印出击' : '结印护身' }}。</small>
                </div>
                <button :disabled="locked" @click="emit('command', { action: 'boss-leave' })">撤离首领战</button>
              </template>
              <template v-else>
                <p v-if="resting">正在调息，{{ formatDateTime(world.nextAttackAt) }} 可再次迎战。</p>
                <button type="button" class="cult-primary" :disabled="locked || resting || bossNeedsPet" @click="joinBoss">前往迎战</button>
              </template>
            </template>
            <p v-else-if="boss.hp > 0">当前服务尚未开放自动迎战。</p>
            <PathBattleHelp v-if="boss.pathReport" :report="boss.pathReport" />
            <details v-if="boss.petReport"><summary>{{ boss.petReport.name }}的助战表现</summary>
              <PetBattleHelp :report="boss.petReport" :realm="tier(region.id)" omit-name />
            </details>
          </section>
          <p v-else ref="noBossNotice" tabindex="-1">本图暂无首领可迎战。</p>
        </template>
        <template v-if="section === 'reports'">
          <h2>历练战报</h2>
          <p v-if="player.expedition" class="expedition-duration">有效历练 <strong>{{ Math.floor(player.expedition.elapsedMs / 3600000) }} 小时 {{ Math.floor(player.expedition.elapsedMs / 60000) % 60 }} 分钟</strong></p>
          <div class="daily-quota-grid" aria-label="今日领奖">
            <div class="quota-card"><small>普通魔兽</small><strong>{{ world.daily.normal }} / {{ catalog.world.limits.normal }}</strong></div>
            <div class="quota-card"><small>区域精英</small><strong>{{ world.daily.elite }} / {{ catalog.world.limits.elite }}</strong></div>
            <div class="quota-card"><small>奇遇探索</small><strong>{{ world.daily.explore }} / {{ catalog.world.limits.explore }}</strong></div>
            <small class="quota-date">今日领奖（{{ world.daily.date }}，北京时间）</small>
          </div>
          <details v-if="player.expedition"><summary>历练见闻（遇怪 {{ player.expedition.battles }} 次，奇遇 {{ player.expedition.encounters }} 次）</summary>
            <p v-if="!player.expedition.recent.length">还没有历练见闻。</p>
            <ol v-else class="cult-list"><li v-for="{ entry, page, thumbnail, byline } in expeditionReports" :key="[entry.region, entry.at, entry.kind, entry.message].join('/')">
                <div class="expedition-entry">
                  <button v-if="page && thumbnail" type="button" class="encounter-report"
                    @click="emit('read-encounter', entry.region, page.path, $event.currentTarget as HTMLButtonElement, 'reports')">
                    <img :src="thumbnail" width="72" height="48" loading="lazy" alt="">
                    <span class="report-page-title"><span class="first-discovery">新收录</span><strong>{{ page.title }}</strong></span>
                    <small>{{ byline }}</small>
                    <span class="report-story">{{ entry.message }}</span>
                  </button>
                  <template v-else><small>{{ byline }}</small>{{ entry.message }}</template>
                  <small>{{ entry.rewarded ? '已结算奖励' : '未领取奖励' }}</small>
                  <PathBattleHelp v-if="entry.pathReport" :report="entry.pathReport" />
                  <small v-if="entry.markDamage || entry.markBlocked">{{ markEffects(entry.markDamage, entry.markBlocked) }}。</small>
                  <template v-for="row in gearBattleEffects(entry)" :key="row.label"><small v-if="row.effect">{{ row.label }}{{ row.effect }}。</small></template>
                  <PetBattleHelp v-if="entry.petReport" :report="entry.petReport" :realm="tier(entry.region)" />
                  <PetHomeGrowth v-if="entry.rewarded && entry.homeGrowth" :receipt="entry.homeGrowth" />
                  <small v-if="entry.reward"><RegionLoot :catalog="catalog" :region-id="entry.region" :source="entry.message" :reward="entry.reward" /></small></div>
              </li></ol>
          </details>
          <details v-if="world.bossReports?.length"><summary>近期首领战报</summary>
            <ol class="cult-list"><li v-for="battle in [...world.bossReports].reverse()" :key="battle.region + '/' + battle.generation">
                <div><strong>{{ catalog.world.regions.find(r => r.id === battle.region)?.eliteName }} · {{ battle.outcome === 'victory' ? '首领已击败' : '力竭退场' }}</strong>
                  <small>{{ formatDateTime(battle.at) }} · {{ battle.rewarded ? '已结算奖励' : '未领取奖励' }}</small>
                  <small v-if="battle.remainingHp !== undefined || battle.monsterRemainingHp !== undefined" class="boss-report-health">
                    <span v-if="battle.remainingHp !== undefined">人物气血 {{ battleHealth(battle.remainingHp, battle.maxHp) }}</span>
                    <span v-if="battle.monsterRemainingHp !== undefined">首领气血 {{ battleHealth(battle.monsterRemainingHp, battle.monsterMaxHp) }}</span>
                  </small>
                  <small v-else>当场气血未记录</small>
                  <small v-if="battle.wardBlocked">金甲丹抵挡 {{ battle.wardBlocked }} 点反击伤害</small>
                  <PathBattleHelp v-if="battle.pathReport" :report="battle.pathReport" />
                  <small v-if="battle.markDamage || battle.markBlocked">{{ markEffects(battle.markDamage, battle.markBlocked) }}。</small>
                  <template v-for="row in gearBattleEffects(battle)" :key="row.label"><small v-if="row.effect">{{ row.label }}{{ row.effect }}。</small></template>
                  <PetBattleHelp v-if="battle.petReport" :report="battle.petReport" :realm="tier(battle.region)" />
                  <PetHomeGrowth v-if="battle.rewarded && battle.homeGrowth" :receipt="battle.homeGrowth" />
                </div>
              </li></ol>
          </details>
          <details v-if="world.recent.length"><summary>近期历练收获</summary>
            <ul class="cult-list"><li v-for="(event, i) in [...world.recent].reverse()" :key="i">
                <div>{{ event.event }}<small>{{ tier(event.realm)?.name }}阶 · <RegionLoot :catalog="catalog" :region-id="event.realm" :source="event.event" :reward="event" /></small>
                  <PetHomeGrowth v-if="event.homeGrowth" :receipt="event.homeGrowth" />
                  <small v-if="event.legacyMain" tabindex="0" data-item-name="旧主材" :aria-description="materialDescription(catalog, 'legacy', event.realm)"><MaterialIcon kind="legacy" />旧主材 × {{ event.legacyMain }}</small>
                </div>
              </li></ul>
          </details>
        </template>
      </section>
    </div>
  </div>
  <GuildPanel v-else-if="mode === '宗门'" :player="player" :catalog="catalog" :locked="locked" :initial-recipe="gathering?.from === '宗门丹坊' ? gathering : undefined"
    :initial-project="gathering?.from === '宗门共建' ? gathering : undefined"
    @command="emit('command', $event)" @show-region="(region, theme, study) => emit('show-region', region, theme, study)" />
</template>
<style scoped>
.world-workspace .boss-report-health { display: flex; flex-wrap: wrap; column-gap: 1em; font-variant-numeric: tabular-nums; }
.world-workspace { container-type: inline-size; }
.map-supply { display: flex; align-items: center; flex-wrap: wrap; gap: .45rem; padding-block: .28rem; border-block-end: 1px solid var(--cult-line); }
.map-supply span { margin-inline-end: auto; color: var(--cult-ink); font-family: var(--cult-display); }
.map-supply small { color: var(--cult-jade); }
.atlas-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .45rem 1rem; padding-bottom: .55rem; }
.realm-strip {
  display: flex;
  gap: .4rem;
  overflow-x: auto;
  padding: .15rem .1rem .65rem;
  margin-bottom: .45rem;
  scrollbar-width: thin;
}
.realm-node {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: .4rem;
  padding: .28rem .55rem .28rem .32rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 40%, var(--cult-line));
  background: var(--cult-paper-elevated);
  text-align: start;
}
.realm-node.locked { opacity: .65; }
.realm-node.current { border-color: var(--cult-jade); }
.realm-node.active,
.realm-node[aria-pressed="true"] {
  border-color: var(--cult-jade);
  background: var(--fp-primary-soft);
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.realm-node-thumb {
  width: 1.95rem;
  height: 1.95rem;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-line));
  flex: none;
}
.realm-node-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.realm-node-copy { display: grid; line-height: 1.15; }
.realm-node-copy strong { font: 650 .83rem/1.2 var(--cult-display); color: var(--cult-ink); }
.realm-node-copy small { margin: 0; font-size: .7rem; color: var(--cult-reading); }
.boss-hp-meta { display: flex; justify-content: space-between; align-items: baseline; gap: .5rem; }
.boss-hp-meta b { font-size: .8rem; color: #f6df9b; font-variant-numeric: tabular-nums; }
.boss-duel-hud {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: .6rem;
  align-items: center;
  margin: .65rem 0;
  padding: .6rem .72rem;
  border-radius: .5rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 42%, var(--cult-line));
  background: var(--cult-paper-elevated);
}
.duel-stat-row > div:first-child { display: flex; justify-content: space-between; font-size: .82rem; margin-bottom: .25rem; }
.duel-stat-row span { color: var(--cult-reading); }
.duel-stat-row b { color: var(--cult-ink); font-variant-numeric: tabular-nums; }
.duel-bar { height: .42rem; border-radius: 999px; background: var(--cult-paper-deep); overflow: hidden; }
.duel-bar.player i { display: block; height: 100%; background: linear-gradient(90deg, #b64738, #df7258); }
.duel-counters { display: flex; gap: .6rem; }
.duel-counters span { display: grid; justify-items: center; padding: .2rem .5rem; border-radius: .35rem; background: var(--cult-paper-deep); font-variant-numeric: tabular-nums; }
.duel-counters b { font-size: .95rem; color: var(--cult-ink); }
.duel-counters small { margin: 0; font-size: .7rem; }
.duel-tip { margin: .35rem 0 .55rem; font-size: .86rem; color: var(--cult-reading); }
.boss-technique-box {
  margin: .55rem 0 .7rem;
  padding: .6rem .75rem;
  border-radius: .48rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-line));
  background: linear-gradient(180deg, var(--fp-primary-soft), var(--cult-paper-elevated));
}
.technique-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .45rem; margin-bottom: .45rem; }
.technique-head strong { font-family: var(--cult-display); color: var(--cult-ink); }
.charge-orbs { display: inline-flex; align-items: center; gap: .25rem; }
.charge-orbs i {
  width: .72rem;
  height: .72rem;
  border-radius: 50%;
  border: 1px solid var(--cult-jade);
  background: var(--cult-paper);
}
.charge-orbs i.filled {
  background: radial-gradient(circle at 35% 35%, #9bf1d4, var(--cult-jade));
  box-shadow: 0 0 6px rgba(36, 101, 85, .45);
}
.charge-orbs b { font-size: .82rem; margin-inline-start: .2rem; color: var(--cult-jade); }
.daily-quota-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .45rem;
  margin: .55rem 0 .85rem;
}
.quota-card {
  padding: .45rem .55rem;
  border-radius: .45rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 38%, var(--cult-line));
  background: var(--cult-paper-elevated);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.quota-card small { margin: 0 0 .12rem; font-size: .74rem; }
.quota-card strong { color: var(--cult-ink); font-size: .92rem; }
.quota-date { grid-column: 1 / -1; margin: 0; }
.expedition-duration { margin: .25rem 0; }
.world-columns {
  display: grid; grid-template-columns: minmax(0, min(56%, 37rem, max(16rem, calc(100dvh - 15rem)))) minmax(0, 1fr);
  align-items: start; gap: clamp(.8rem, 2.3%, 1.5rem);
}
.world-terrain { min-width: 0; }
.world-tool { max-height: max(18rem, calc(100dvh - 14rem)); overflow: auto; overscroll-behavior: contain; padding: .2rem; }
.world-tool { min-width: 0; overflow-wrap: anywhere; }
.world-tool h2 { margin-block: .25rem .5rem; }
.expedition-entry { width: 100%; min-width: 0; }
.world-tool .encounter-report { width: 100%; display: grid; grid-template-columns: 4.5rem minmax(0, 1fr);
  gap: .2rem .6rem; align-items: center; padding: .55rem; text-align: start; border-color: var(--cult-line); }
.encounter-report img { width: 100%; height: auto; grid-row: span 2; border-radius: .2rem; }
.report-page-title { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .45rem; color: var(--cult-ink); }
.report-page-title strong { font-family: var(--cult-display); }
.first-discovery { padding: .1rem .35rem; border: 1px solid currentColor; border-radius: .2rem; font-size: .78rem; color: var(--cult-jade); }
.encounter-report small { margin: 0; }
.report-story { grid-column: 1 / -1; }
.world-tool :deep(.cult-choices) { margin-top: 0; }
.world-workspace .region-picker { margin: 0; gap: .4rem; }
.world-workspace .region-picker label { display: flex; gap: .55rem; align-items: center; margin: 0; }
.world-workspace .region-picker select { min-width: 0; }
.world-workspace .cult-tools { margin: 0; gap: .15rem; padding: .15rem; border: 1px solid var(--cult-line); border-radius: .45rem; }
.world-workspace .cult-tools button { min-height: 2.15rem; padding: .3rem .6rem; border-color: transparent; background: transparent; }
.world-workspace .cult-tools button[aria-pressed=true] { color: var(--cult-ink); background: var(--fp-primary-soft); }
.map-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .25rem .65rem; padding: .5rem .1rem 0; }
.map-toolbar > span { font-size: .87rem; }
.map-modes { display: inline-flex; align-items: stretch; border: 1px solid var(--cult-jade); border-radius: .35rem; overflow: hidden; }
.map-modes button { min-height: 2.15rem; margin: 0; padding: .3rem .6rem; border: 0; border-radius: 0; background: var(--fp-card); color: var(--fp-text); }
.map-modes button[aria-pressed=true] { background: var(--cult-jade); color: var(--cult-paper); font-weight: 700; }
.map-modes button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
.world-terrain .map-hint { margin: .3rem 0 .5rem; font-size: .85rem; }
.tile-visitors { margin-block: .6rem 1rem; padding: .75rem; border: 1px solid var(--fp-border); border-radius: .4rem; background: var(--fp-surface-subtle); }
.tile-visitors h3 { margin: 0; font-size: 1rem; }
.visitor-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr)); align-items: start; gap: .6rem; list-style: none; padding: 0; margin: .65rem 0 0; }
.visitor-cards li { min-width: 0; display: grid; justify-items: center; gap: .2rem; padding: .55rem; border-radius: .3rem; background: var(--fp-card); text-align: center; overflow-wrap: anywhere; }
.visitor-cards :deep(.cult-avatar) { width: 96px; height: 96px; }
.visitor-cards :deep(.dress-name), .visitor-cards small { font-size: .8rem; line-height: 1.45; }
.seed-gather, .map-preview { display: flex; gap: .8rem; align-items: center; }
.map-bestiary { background: #243f36; color: #fbf4de; padding: 1rem; border-radius: .5rem; }
.boss-profile, .quarry-profile, .map-encounters { display: flex; align-items: center; gap: .75rem; }
.boss-profile > div { flex: 1; min-width: 0; }
.boss-profile h3 { color: inherit; margin: .12rem 0; font-size: 1.35rem; }
.boss-profile small, .boss-location { display: block; margin: .13rem 0; font-size: .85rem; color: #e0e7dc; }
.boss-profile progress { display: block; margin: .4rem 0 .15rem; height: .45rem; accent-color: #bbd8a5; }
.boss-art { flex: none; border: 1px solid #738875; border-radius: 50%; background: #435e4e; }
.boss-art img { display: block; width: clamp(4.4rem, 10cqi, 7rem); height: auto; aspect-ratio: 1; object-fit: contain; }
.world-workspace .boss-art:hover, .world-workspace .boss-art:focus-visible { background: #536e59; outline-color: #ead8a2; }
.world-tool .map-bestiary button { margin-top: .8rem; width: 100%; color: #203a2f; background: #dfe8cf; border-color: #dfe8cf; }
.map-encounters { justify-content: space-between; padding: .8rem 0; gap: .4rem; border-bottom: 1px solid var(--cult-line); }
.map-encounters button { flex: none; }
.quarry-profile { min-width: 0; gap: .55rem; border-radius: .35rem; }
.quarry-profile img { width: 3.5rem; height: auto; }
.quarry-profile small { margin: 0; }
.quarry-profile strong { font: 650 1.1rem/1.5 var(--cult-display); color: var(--cult-ink); }
.world-tool .station-link { color: var(--cult-jade); border: 0; padding: .55rem .1rem; background: transparent; }
.seed-gather { gap: .45rem; padding-block: .6rem; border-block-start: 1px solid var(--cult-line); }
.seed-info { display: flex; align-items: center; gap: .45rem; flex: 1; min-width: 0; }
.seed-gather small { margin: 0; color: var(--cult-reading); }
.seed-gather > small { max-width: 10em; text-align: end; }
.seed-gather button { flex: none; }
@media (pointer: coarse) {
  .seed-gather button, .map-modes button { min-height: 44px; }
}
.seed-gather img { object-fit: contain; flex: none; }
.map-preview { position: relative; }
.map-preview img { width: 100%; height: auto; border-radius: .45rem; }
.map-preview strong { position: absolute; bottom: .6rem; left: .6rem; background: var(--cult-paper); color: var(--cult-ink); border-radius: .3rem; padding: .25rem .5rem; }
@container (max-width: 48rem) {
  .world-columns { grid-template-columns: minmax(0, min(52%, max(16rem, calc(100dvh - 15rem)))) minmax(0, 1fr); }
  .map-bestiary { padding: .7rem; }
  .map-encounters { flex-wrap: wrap; }
}
@container (max-width: 35rem) {
  .world-columns { display: block; }
  .world-columns:not(.show-terrain) > .world-terrain { display: none; }
  .world-terrain { width: min(100%, max(14rem, 42dvh)); margin-inline: auto; }
  .world-tool { margin-top: .5rem; max-height: none; overflow: visible; }
  .world-workspace .region-picker { flex-wrap: nowrap; }
  .world-workspace .region-picker label { flex: 1; min-width: 0; font-size: .88rem; }
  .world-workspace .region-picker button { flex: none; }
  .world-workspace .region-picker select { flex: 1; width: 0; min-width: 6.5em; }
  .world-workspace .map-toolbar { gap: .3rem; }
}
</style>
