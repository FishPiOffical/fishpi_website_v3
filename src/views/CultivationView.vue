<script setup lang="ts">
import TownReturn from '@/components/town/TownReturn.vue'
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import { siteDialogCountKey } from '@/composables/useDialog'
import { realmPercent } from '@/components/cultivation/quantity'
import MaterialIcon from '@/components/cultivation/MaterialIcon.vue'
import CultivationFeedback from '@/components/cultivation/CultivationFeedback.vue'
import CultivationItemHint from '@/components/cultivation/CultivationItemHint.vue'
import CultivationNavIcon from '@/components/cultivation/CultivationNavIcon.vue'
import RealmHistory from '@/components/cultivation/RealmHistory.vue'
import CultivationRanking from '@/components/cultivation/CultivationRanking.vue'
import CultivationJournal from '@/components/cultivation/CultivationJournal.vue'
import CultivationAtlas from '@/components/cultivation/CultivationAtlas.vue'
import { encounterPageArt, encounterPagesForRegion, type EncounterPath } from '@/components/cultivation/encounterPages'
import InventoryPanel from '@/components/cultivation/InventoryPanel.vue'
import AlchemyPanel from '@/components/cultivation/AlchemyPanel.vue'
import ArtifactPanel from '@/components/cultivation/ArtifactPanel.vue'
import type { CultivationArtifact, CultivationDrawGear, CultivationInput, CultivationMark } from '@/api/v3-cultivation'
import { kilnFormula, type KilnRecipe } from '@/components/cultivation/materialDescription'
import { cultivationPillName } from '@/components/cultivation/inventoryPill'
import EquipmentPanel from '@/components/cultivation/EquipmentPanel.vue'
import type { BattleSlot, EquipmentArea, ForgeTask, GearGatheringPiece } from '@/components/cultivation/gearDetails'
import GroveCompanion from '@/components/cultivation/GroveCompanion.vue'
import AbodeAffairsPanel from '@/components/cultivation/AbodeAffairsPanel.vue'
import FormationPanel from '@/components/cultivation/FormationPanel.vue'
import MeditationDais from '@/components/cultivation/MeditationDais.vue'
import CultivationLook from '@/components/cultivation/CultivationLook.vue'
import { nextPathLevel, pathAllows, pathName } from '@/components/cultivation/pathDetails'
import { playerLookFromGear } from '@/components/cultivation/paperDoll'
import JourneyPanel from '@/components/cultivation/JourneyPanel.vue'
import RubbingPanel from '@/components/cultivation/RubbingPanel.vue'
import TrialPanel from '@/components/cultivation/TrialPanel.vue'
import { petBattlePoster } from '@/components/pets/animations'
import type { PetPracticeVisit } from '@/components/pets/petNavigation'
import WorldPanel, { type GatheringTarget } from '@/components/cultivation/WorldPanel.vue'
import { useCultivationStore } from '@/stores/cultivation'
import { provideCultivationPortraitVariant } from '@/composables/useCultivationPortraitVariant'
import { usePageSeo } from '@/composables/usePageSeo'
import { useAuthStore } from '@/stores/auth'

const props = defineProps<{ inTown?: boolean }>()
if (!props.inTown) usePageSeo(() => ({ title: '灵宠修仙', path: '/cultivation', robots: 'noindex' }))
const game = useCultivationStore(), auth = useAuthStore()
const { variant: portraitVariant } = provideCultivationPortraitVariant(() => auth.account?.oId)
const destinations = [
  { name: '大地图', art: 'map-0', scene: true, hint: '选择历练地点，寻找首领' },
  { name: '丹房', art: 'furnace', hint: '查看丹方、用料和出丹品质' },
  { name: '行囊', art: 'pill-qi', hint: '清点材料，查看服丹收益' },
  { name: '炼器坊', art: 'gear-tide-sword', hint: '打造、重铸与刻纹' },
  { name: '山海驿站', art: 'page-0-cart', scene: true, hint: '选择路线、邀请搭子、收集画页' },
  { name: '宗门', art: 'guild-0', hint: '共建丹方，点亮九境宗谱' },
] as const
const journals = ['修行记录', '九境历程', '九境见闻', '图录拓印', '境界总览'] as const
type JournalSection = typeof journals[number]
type HomeTool = JournalSection | '修行手记' | '洞府事务' | '洞府灵宠' | '洞府灵圃' | '渡劫调息' | '聚灵阵' | '洞府神器' | '修为榜'
const tab = ref<typeof destinations[number]['name'] | '洞府'>('洞府')
const homeTool = ref<HomeTool>()
const artifactTarget = ref<CultivationArtifact>('bottle')
const artifactRegion = ref<number>()
const equipmentNames = { forge: '炼器坊', gear: '人物装备', path: '修行功法', wardrobe: '衣橱', shop: '积分坊市', spar: '试剑台' } as const satisfies Record<EquipmentArea, string>
type EquipmentScreen = {
  area: EquipmentArea; item?: string; identity?: GearGatheringPiece['identity']; pieceRealm?: number
  mark?: CultivationMark; slot?: BattleSlot | ''; forgeRealm?: number; forgeTask?: ForgeTask
}
type WorkshopScreen = EquipmentScreen | { area: 'artifact'; target: CultivationArtifact; region?: number }
const equipment = ref<EquipmentScreen>({ area: 'forge' })
const equipmentPanel = ref<InstanceType<typeof EquipmentPanel> | null>(null)
const equipmentHistory = ref<{ screen: WorkshopScreen; focusId?: string }[]>([])
const previousWorkshop = computed(() => {
  const entry = equipmentHistory.value.at(-1)
  return entry && (entry.screen.area === 'artifact' ? '洞府神器' : equipmentNames[entry.screen.area])
})
function showWorkshop(screen: WorkshopScreen) {
  if (screen.area === 'artifact') {
    artifactTarget.value = screen.target
    artifactRegion.value = screen.region
    openHomeTool('洞府神器')
  } else {
    equipment.value = screen
    tab.value = '炼器坊'
  }
}
function enterWorkshop(screen: WorkshopScreen) {
  equipmentHistory.value = []
  showWorkshop(screen)
}
function visitWorkshop(screen: WorkshopScreen, from: WorkshopScreen) {
  const focusId = document.activeElement instanceof HTMLElement ? document.activeElement.id : undefined
  const previous = equipmentHistory.value.at(-1)?.screen
  if (previous && returnsTo(screen, previous)) {
    void backToWorkshop()
    return
  }
  equipmentHistory.value.push({ screen: from, focusId })
  showWorkshop(screen)
}
function returnsTo(next: WorkshopScreen, previous: WorkshopScreen) {
  if (next.area === 'artifact') return previous.area === 'artifact' && next.target === previous.target
  if (previous.area !== next.area) return false
  return (!next.item || next.item === previous.item) && (!next.slot || next.slot === previous.slot)
    && (!next.mark || next.mark === previous.mark)
}
async function backToWorkshop() {
  const previous = equipmentHistory.value.pop()
  if (!previous) return
  showWorkshop(previous.screen)
  await nextTick()
  const trigger = previous.focusId && document.getElementById(previous.focusId)
  if (trigger && dialog.value?.contains(trigger)) trigger.focus({ preventScroll: true })
  else workspaceHeading.value?.focus({ preventScroll: true })
}
function equipmentSource(): EquipmentScreen {
  return { ...equipment.value, ...equipmentPanel.value?.getSelection() }
}
function navigateEquipment(area: EquipmentArea, item?: string, mark?: CultivationMark, slot?: BattleSlot) {
  const from = equipmentSource()
  const identity = area === 'spar' && item === from.item ? from.identity : undefined
  visitWorkshop({ area, item, mark, slot, identity }, from)
}
function openDraw(target: CultivationDrawGear) {
  visitWorkshop({ area: 'artifact', target }, equipmentSource())
}
function openFitting(item: CultivationDrawGear) {
  visitWorkshop({ area: item === 'bamboo-traveler' ? 'wardrobe' : 'spar', item }, { area: 'artifact', target: item, region: artifactRegion.value })
}
function openArtifact(target: CultivationArtifact, region?: number) {
  enterWorkshop({ area: 'artifact', target, region })
}
const mounted = ref(false)
defineExpose({ canRecoverOffline: computed(() => mounted.value && auth.isLoggedIn && !!game.state && !!game.catalog) })
const workspace = computed(() => tab.value === '炼器坊' ? equipmentNames[equipment.value.area] : tab.value === '洞府' ? homeTool.value : tab.value)
const hintInstructions: Partial<Record<NonNullable<typeof workspace.value>, string>> = {
  大地图: '悬停魔兽看掉落', 炼器坊: '悬停器物看属性与词条', 山海驿站: '选路线看画页，悬停看条件',
  人物装备: '悬停装备看属性与战技', 积分坊市: '悬停商品看属性与效果',
  行囊: '悬停看药效或材料用途，点丹药可确认服用', 宗门: '悬停查看丹方、用料和首录人',
  渡劫调息: '悬停看药效，点选试算成功率', 洞府事务: '悬停画页、灵宠或染植看详情',
  修行手记: '悬停图标看详情，点缺项去收集', 九境见闻: '悬停图标看详情，点缺项去收集',
}
const journalSection = computed(() => journals.find(tool => tool === workspace.value))
const dialog = ref<HTMLDialogElement | null>(null)
const workspaceBody = ref<HTMLElement | null>(null)
const workspaceHeading = ref<HTMLElement | null>(null)
const workspaceTabsHost = ref<HTMLElement | null>(null)
const quickPage = shallowRef<{ region: number; path: EncounterPath; trigger: HTMLElement; backLabel: string }>()
function openEncounter(region: number, path: EncounterPath, trigger: HTMLElement, source?: 'reports') {
  if (!game.state || !encounterPageArt(region, path)
    || !encounterPagesForRegion(game.state.world, region)?.some(page => page.path === path)) return
  const backLabel = source === 'reports' ? '返回战报' : tab.value === '大地图' ? '返回历练' : '返回奇遇手记'
  quickPage.value = { region, path, trigger, backLabel }
}
async function closeEncounter() {
  const page = quickPage.value
  if (!page) return
  quickPage.value = undefined
  await nextTick()
  if (quickPage.value || !dialog.value?.open) return
  if (workspaceBody.value?.contains(page.trigger)) page.trigger.focus({ preventScroll: true })
  else workspaceHeading.value?.focus({ preventScroll: true })
}
watch([workspace, () => game.owner, () => !!game.state], () => { quickPage.value = undefined }, { flush: 'sync' })
const mapSection = ref<'boss' | 'explore' | 'resources'>()
const gardenRegion = ref<number>()
const stationSection = ref<'journal' | 'atelier'>()
const atelierTarget = ref<{ source?: string; work?: string }>()
let invoker: HTMLElement | null = null
let interruptedField: HTMLElement | null = null
function goHome() {
  resultBeforeTrialRecipe.value = null
  equipmentHistory.value = []
  equipment.value = { area: 'forge' }
  homeTool.value = undefined
  tab.value = '洞府'
}
function openHomeTool(tool: HomeTool, focusId?: string) {
  if ((tool === '渡劫调息' || tool === '洞府事务' || tool === '洞府灵圃' || tool === '修行手记' || tool === '聚灵阵' || tool === '洞府神器') && tab.value === '洞府' && game.state
    && (game.readError || Date.now() - game.receivedAt >= pollInterval)) autoRefresh()
  gardenRegion.value = undefined
  tab.value = '洞府'
  homeTool.value = tool
  if (focusId) void focusPanel(focusId)
}
function showGarden(region: number) {
  openHomeTool('洞府灵圃', 'cultivation-garden')
  gardenRegion.value = region
}
function openJournalSection(section: JournalSection) {
  const focusId = section === '九境历程' ? 'cultivation-history'
    : section === '九境见闻' ? 'cultivation-collection-region' : 'cult-workspace-title'
  openHomeTool(section, focusId)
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
const mapPath = ref<EncounterPath>()
const stationRegion = ref<number>()
const stationRoute = ref<string>()
const alchemyPill = ref('qi'), alchemyGrade = ref(0), alchemyFormula = ref('')
const resultBeforeTrialRecipe = shallowRef<typeof game.refined>(null)
function openEntryRecipe() {
  resultBeforeTrialRecipe.value = game.refined
  alchemyPill.value = 'entry'
  alchemyGrade.value = 0
  alchemyFormula.value = ''
  tab.value = '丹房'
  void focusPanel('cultivation-kiln-recipe')
}
const stockTarget = shallowRef<{ realm: number; pill: string; grade: number; fromKiln: boolean }>()
const gathering = shallowRef<{ owner: string; target: GatheringTarget }>()
function canResume(target: GatheringTarget) {
  const player = game.state, catalog = game.catalog
  if (!player || !catalog || target.realm > player.realm || !catalog.realms.some(r => r.id === target.realm)) return false
  if (target.from === '丹房') return target.realm === player.realm && !!kilnFormula(catalog, target)
  if (target.from === '宗门丹坊' || target.from === '宗门共建') {
    const guild = player.world.guild
    if (guild?.id !== target.guildId || !catalog.world.themes.some(t => t.id === target.theme)) return false
    const project = guild.study?.projects.find(t => t.theme === target.theme)
    if (target.from === '宗门共建') return !!catalog.world.guildStudy && !!project && target.theme !== guild.theme
    return guild.theme === target.theme || !!project?.unlocked
  }
  if (target.from === '修行功法') {
    const next = nextPathLevel(catalog, player)
    return next?.level === target.level && next.realm === target.realm && player.path?.discipline === target.discipline
      && player.path.oath === target.oath && catalog.world.regions.some(r => r.id === target.realm)
  }
  const item = catalog.gear.items.find(i => i.id === target.item)
  if (!item || (target.slot && item.slot !== target.slot) || !pathAllows(item, player.path)
    || !catalog.world.regions.some(r => r.id === target.realm)) return false
  if (target.task === 'craft') return item.source === 'craft' && item.minRealm <= target.realm
    && (item.forgeRealm === undefined || item.forgeRealm === target.realm)
    && (!!item.rolls?.length || !player.gear.owned.some(p => p.id === item.id))
  const piece = player.gear.owned.find(p => p.id === item.id && (target.identity === 'instance'
    ? p.instanceId === target.piece : !p.instanceId && p.id === target.piece))
  if (!piece || piece.realm !== target.pieceRealm || item.minRealm > player.realm) return false
  if (target.task === 'reforge') return target.realm === piece.realm + 1
  return !piece.mark && !!catalog.gear.marks?.some(m => m.id === target.mark && m.slot === item.slot && m.realm === target.realm)
}
const currentGathering = computed(() => {
  const visit = gathering.value
  if (visit && visit.owner === game.owner && canResume(visit.target)) return visit.target
})
const savedKilnTarget = computed(() => {
  if (!game.kilnPlan) return
  const target = { ...game.kilnPlan, from: '丹房' as const }
  return canResume(target) ? target : undefined
})
watch(savedKilnTarget, target => {
  const active = gathering.value?.target
  if (active?.from === '丹房' && (!target || active.realm !== target.realm || active.pill !== target.pill
      || active.grade !== target.grade || active.recipe !== target.recipe)) gathering.value = undefined
})
watch(currentGathering, target => {
  if (!target && game.state && game.catalog) gathering.value = undefined
})
function openMap(region: number, path?: EncounterPath, section?: 'boss' | 'explore' | 'resources') {
  gathering.value = undefined
  mapSection.value = section
  practiceVisit.value = undefined
  mapPreview.value = region
  mapPath.value = path
  tab.value = '大地图'
}
function gather(target: GatheringTarget) {
  if (!canResume(target)) return
  openMap(target.realm, undefined, 'resources')
  gathering.value = { owner: game.owner, target }
}
function gatherForGuild(region: number, theme: number, study = false) {
  const guild = game.state?.world.guild
  if (guild) gather({ from: study ? '宗门共建' : '宗门丹坊', guildId: guild.id, theme, realm: region })
}
function gatherForKiln(choice: KilnRecipe) {
  if (!canResume({ ...choice, from: '丹房' })) return
  game.setKilnPlan(choice)
  gather({ ...choice, from: '丹房' })
}
function gatherForForge(item: string, realm: number) {
  gather({ from: '炼器坊', task: 'craft', item, realm, slot: equipmentPanel.value?.getSelection().slot })
}
function gatherForPiece(target: GearGatheringPiece) {
  gather({ from: '炼器坊', ...target })
}
function showKilnRecipe(recipe: KilnRecipe) {
  alchemyPill.value = recipe.pill
  alchemyGrade.value = recipe.grade
  alchemyFormula.value = recipe.recipe ?? ''
  tab.value = '丹房'
  void focusPanel('cultivation-kiln-recipe')
}
function enterDestination(name: typeof destinations[number]['name']) {
  if (name === '丹房' && savedKilnTarget.value) showKilnRecipe(savedKilnTarget.value)
  else if (name === '炼器坊') enterWorkshop({ area: 'forge' })
  else tab.value = name
}
function returnFromGathering() {
  const target = currentGathering.value
  if (!target) return
  if (target.from === '丹房') {
    showKilnRecipe(target)
  } else if (target.from === '修行功法') {
    showWorkshop({ area: 'path' })
    void focusPanel('cultivation-path-refine-' + target.level)
  } else if (target.from === '炼器坊') {
    if (target.task === 'craft') {
      showWorkshop({ area: 'forge', forgeTask: 'craft', item: target.item, forgeRealm: target.realm, slot: target.slot })
      void focusPanel('cultivation-forge-blueprint')
    } else {
      showWorkshop({ area: 'forge', forgeTask: target.task, item: target.piece, identity: target.identity, pieceRealm: target.pieceRealm,
        mark: target.mark, slot: target.slot })
      void focusPanel('cultivation-forge-piece')
    }
  } else tab.value = '宗门'
  autoRefresh()
}
function worldCommand(input: CultivationInput) {
  const guild = game.state?.world.guild
  if (input.action === 'guild-craft' && guild && !locked.value) {
    gathering.value = { owner: game.owner, target: { from: '宗门丹坊', guildId: guild.id, theme: input.theme ?? guild.theme, realm: input.realm, submitted: true } }
  } else if (input.action === 'guild-contribute' && guild?.id === input.guildId && !locked.value) {
    gathering.value = { owner: game.owner, target: { from: '宗门共建', guildId: input.guildId, theme: input.theme, realm: input.realm } }
  }
  return game.submit(input)
}
function viewBoss() {
  if (!game.state) return
  openMap(game.state.world.region, undefined, 'boss')
}
function openTrip(region: number | undefined, path: string, collected = false) {
  atelierTarget.value = undefined
  stationSection.value = collected ? 'journal' : undefined
  stationRegion.value = region
  stationRoute.value = path
  tab.value = '山海驿站'
}
function openAtelier(source?: string, work?: string) {
  openTrip(0, 'foot')
  atelierTarget.value = { source, work }
  stationSection.value = 'atelier'
}
const collectionActions = {
  'show-region': (region: number, path?: EncounterPath) => openMap(region, path, path ? 'explore' : 'resources'),
  'show-trip': openTrip,
  'show-garden': showGarden,
}
function routeTarget() {
  const query = route?.query
  practiceVisit.value = undefined
  if ((query?.practice === 'boss' || query?.practice === 'encounter') && typeof query.petId === 'string' && query.petId) {
    gathering.value = undefined
    mapPreview.value = undefined
    mapSection.value = undefined
    mapPath.value = undefined
    practiceVisit.value = { source: query.practice, petId: query.petId }
    tab.value = '大地图'
    return
  }
  if (query?.tab === 'valley' && (props.inTown || query.from === 'town')) {
    openMap(0, undefined, 'resources')
    return
  }
  if (query?.tab === 'sect') {
    tab.value = '宗门'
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
function openStock(pill: string, grade: number, realm = game.state?.realm, fromKiln = false) {
  if (realm === undefined) return
  stockTarget.value = { realm, pill, grade, fromKiln }
  tab.value = '行囊'
  void focusPanel('cultivation-stock-' + realm + '-' + pill + '-' + grade)
}
const playerLook = computed(() => game.state && playerLookFromGear(game.state.gear))
const locked = computed(() => game.busy || !!game.pending || game.loading || !!game.readError)
const pollInterval = 15_000
const huntInterval = 60_000
const trip = computed(() => game.state?.expedition)
const boss = computed(() => game.state?.world.monsters.find(m => m.target === 'elite'))
const tripRegion = computed(() => game.catalog?.world.regions.find(r => r.id === trip.value?.region))
const companion = computed(() => game.state?.world.companion)
const companionArt = computed(() => companion.value && petBattlePoster(companion.value.species))
const hpPercent = computed(() => {
  const s = game.state
  if (!s || s.maxHp <= 0) return 0
  return Math.max(0, Math.min(100, (s.hp / s.maxHp) * 100))
})
const trialReadyAlert = computed(() => {
  const s = game.state
  return !!s && !s.ascended && s.threshold > 0 && s.xp >= s.threshold && (s.trial?.readyAt ?? 0) <= s.serverNow
})
const gardenRipeAlert = computed(() => {
  const s = game.state
  return !!s?.journey?.plot && s.serverNow >= s.journey.plot.readyAt
})
const abodeBuffs = computed(() => {
  const buffs = game.state?.buffs
  if (!buffs) return []
  const list: { kind: 'buff-spirit' | 'buff-treasure' | 'buff-ward' | 'buff-forage'; text: string; title: string }[] = []
  if (buffs.spiritMs > 0) {
    const mins = Math.ceil(buffs.spiritMs / 60000)
    list.push({
      kind: 'buff-spirit',
      text: buffs.spiritRealmPercent ? `聚灵 +${buffs.spiritRealmPercent}%` : `修炼 +${buffs.spiritPct}%`,
      title: `聚灵丹 · 还需巡猎 ${mins} 分钟`,
    })
  }
  if (buffs.treasureMs > 0) {
    list.push({
      kind: 'buff-treasure',
      text: `寻珍 ${buffs.treasurePct}%`,
      title: `寻珍丹 · 剩余 ${(buffs.treasureMs / 3600000).toFixed(1)} 巡猎小时`,
    })
  }
  if (buffs.wardPercent) {
    list.push({ kind: 'buff-ward', text: `金甲 -${buffs.wardPercent}%`, title: `金甲丹 · 下次首领反击减伤 ${buffs.wardPercent}%` })
  }
  if (buffs.forageHerb) {
    list.push({ kind: 'buff-forage', text: `采芝 +${buffs.forageHerb}`, title: `采芝丹 · 下次有奖奇遇多采 ${buffs.forageHerb} 份灵植` })
  }
  return list
})
const backgroundInterval = computed(() => {
  if (tab.value === '山海驿站' || tab.value === '大地图' || tab.value === '宗门' || boss.value?.autoBattle) return pollInterval
  if (game.state?.hunting || (game.state?.formation?.mode === 'meditate' && !game.state.ascended && game.state.xp < game.state.threshold)) return huntInterval
  return 0
})
let timer: ReturnType<typeof setTimeout> | undefined
let readOnReconnect = false
let sparWasAway = false

function leaveWindow() {
  sparWasAway = workspace.value === '试剑台' || workspace.value === '修行功法'
}
function resumeSpar() {
  if (!sparWasAway || document.hidden) return
  sparWasAway = false
  if (workspace.value === '试剑台' || workspace.value === '修行功法') reconnect()
}
function refresh() {
  if (mounted.value && auth.isLoggedIn && !game.busy && !game.loading && !document.hidden) {
    // 已经打开的面板保留当前选择，重新读到状态后才恢复操作。
    void game.load({ background: !!game.state })
  }
}
function autoRefresh() {
  if (!game.pending) refresh()
}
function schedule() {
  clearTimeout(timer)
  const state = game.state
  if (!mounted.value || document.hidden || !auth.isLoggedIn || game.loading || game.busy) return
  if (readOnReconnect) {
    readOnReconnect = false
    refresh()
    return
  }
  if (!state || game.pending) return
  // 短时读错后从本次失败起等待，避免按旧快照中已到期的事件立即重试。
  if (game.readError) {
    if (backgroundInterval.value) timer = setTimeout(autoRefresh, backgroundInterval.value)
    return
  }
  const deadlines: number[] = []
  if (workspace.value === '洞府神器' && state.artifacts) {
    deadlines.push(state.artifacts.weekResetsAt, state.artifacts.nextBottleChargeAt)
    const day = 86_400_000
    deadlines.push(state.serverNow + day - (state.serverNow + 8 * 3_600_000) % day)
  }
  if (backgroundInterval.value) deadlines.push(state.serverNow + backgroundInterval.value)
  if (tab.value === '洞府' && state.formation && game.catalog?.formation && state.formation.level > 0) {
    if (state.formation.remainingMs && state.formation.mode !== 'idle' && !state.ascended && state.xp < state.threshold) {
      deadlines.push(state.serverNow + state.formation.remainingMs)
    }
    if (state.formation.remainingMs < game.catalog.formation.dailyMs) {
      const day = 86_400_000, offset = 8 * 3_600_000
      deadlines.push(state.serverNow + day - (state.serverNow + offset) % day)
    }
  }
  if (tab.value === '大地图' && boss.value?.autoBattle) deadlines.push(state.world.nextAttackAt)
  if (boss.value?.respawnAt && (game.state?.hunting || tab.value === '大地图')) deadlines.push(boss.value.respawnAt)
  if (tab.value === '洞府' || tab.value === '行囊') deadlines.push(state.trial.readyAt)
  if (tab.value === '洞府') deadlines.push(state.journey.plot?.readyAt ?? 0)
  if (tab.value === '山海驿站') deadlines.push(...state.journey.incoming.map(i => i.expiresAt), state.journey.outgoing?.expiresAt ?? 0)
  const next = Math.min(...deadlines.filter(t => t > state.serverNow))
  const estimatedNow = state.serverNow + Math.max(0, Date.now() - game.receivedAt)
  if (Number.isFinite(next)) timer = setTimeout(autoRefresh, Math.max(500, Math.min(2147483647, next - estimatedNow + 100)))
}
function reconnect() { readOnReconnect = true; schedule() }
function visibility() {
  if (document.hidden) {
    clearTimeout(timer)
    leaveWindow()
  } else if (readOnReconnect) {
    sparWasAway = false
    schedule()
  } else if (workspace.value === '试剑台' || workspace.value === '修行功法') {
    resumeSpar()
  } else {
    autoRefresh()
  }
}
watch(() => game.owner, () => {
  readOnReconnect = false
  sparWasAway = false
  gathering.value = undefined
  stockTarget.value = undefined
  mapPreview.value = undefined
  mapPath.value = undefined
  stationRegion.value = undefined
  stationRoute.value = undefined
  stationSection.value = undefined
  atelierTarget.value = undefined
  gardenRegion.value = undefined
  alchemyPill.value = 'qi'
  alchemyGrade.value = 0
  alchemyFormula.value = ''
  goHome()
  mapSection.value = undefined
  routeTarget()
  refresh()
}, { flush: 'post' })
watch(() => route?.fullPath, routeTarget)
watch(tab, name => {
  if (name !== '大地图' && !(name === '宗门' && (gathering.value?.target.from === '宗门丹坊' || gathering.value?.target.from === '宗门共建'))) gathering.value = undefined
  if (name !== '丹房') alchemyFormula.value = ''
  if (name !== '行囊') stockTarget.value = undefined
  if (name !== '山海驿站') {
    stationRegion.value = undefined
    stationRoute.value = undefined
    stationSection.value = undefined
    atelierTarget.value = undefined
  }
  if (name !== '大地图') { mapPreview.value = undefined; mapPath.value = undefined; mapSection.value = undefined; practiceVisit.value = undefined }
  if (name !== '洞府') homeTool.value = undefined
  if (game.state && (game.readError || Date.now() - game.receivedAt >= pollInterval)) autoRefresh()
})
watch([workspace, () => game.state, () => game.loading, () => game.busy, () => game.pending], schedule, { flush: 'post' })
onMounted(() => {
  mounted.value = true
  routeTarget()
  autoRefresh()
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('blur', leaveWindow)
  window.addEventListener('focus', resumeSpar)
  window.addEventListener('online', reconnect)
})
onBeforeUnmount(() => {
  mounted.value = false
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('blur', leaveWindow)
  window.removeEventListener('focus', resumeSpar)
  window.removeEventListener('online', reconnect)
})
</script>

<template>
  <section class="cultivation fp-page fp-page--wide fp-ui" aria-labelledby="cultivation-title">
    <header class="cult-header">
      <div class="cult-heading">
        <template v-if="!inTown"><RouterLink to="/games">鱼游</RouterLink><span aria-hidden="true">／</span><TownReturn page="valley" /><span aria-hidden="true">／</span></template>
        <h1 id="cultivation-title">灵宠修仙</h1>
      </div>
      <nav v-if="mounted && game.state && game.catalog" class="abode-links" aria-label="洞府">
        <button type="button" aria-haspopup="dialog" @click="enterWorkshop({ area: 'shop' })"><CultivationNavIcon kind="shop" />积分坊市</button>
        <button v-if="game.state.artifacts && game.catalog.artifacts" type="button" aria-haspopup="dialog" @click="openArtifact('bottle')"><CultivationNavIcon kind="artifact" />洞府神器</button>
        <button type="button" aria-haspopup="dialog" @click="openHomeTool('渡劫调息')"><CultivationNavIcon kind="trial" />渡劫调息<i v-if="trialReadyAlert" class="cult-alert-dot" aria-hidden="true"></i></button>
        <button type="button" aria-haspopup="dialog" title="挂画、灵宠与灵圃" @click="openHomeTool('洞府事务')"><CultivationNavIcon kind="affairs" />洞府事务<i v-if="gardenRipeAlert" class="cult-alert-dot" aria-hidden="true"></i></button>
        <button type="button" aria-haspopup="dialog" title="修行记录、九境历程与收藏" @click="openHomeTool('修行手记')"><CultivationNavIcon kind="journal" />修行手记</button>
        <button type="button" aria-haspopup="dialog" @click="openHomeTool('修为榜')"><CultivationNavIcon kind="ranking" />修为榜</button>
      </nav>
      <button v-if="mounted && auth.isLoggedIn" class="abode-refresh" :disabled="game.loading || game.busy" @click="refresh"><CultivationNavIcon kind="refresh" />刷新洞府</button>
    </header>
    <p v-if="mounted && auth.initialized && !auth.isLoggedIn"><RouterLink :to="{ path: '/login', query: { redirect: route?.fullPath ?? '/cultivation' } }">登录后进入洞府</RouterLink></p>
    <p v-else-if="!mounted || (!game.state && !game.readError)" role="status">正在读取洞府…</p>
    <template v-if="mounted && game.state && game.catalog">
      <div class="abode-home">
        <section class="abode-board" aria-label="人物修行状态">
          <div class="abode-scene">
            <img class="abode-painting" src="https://file.fishpi.cn/yui/files/2026/11/30/275022.webp" srcset="https://file.fishpi.cn/yui/files/2026/11/30/275018.webp 760w, https://file.fishpi.cn/yui/files/2026/11/30/275022.webp 1600w"
              sizes="(max-width: 1152px) 100vw, 1152px" width="1600" height="640" fetchpriority="high" alt="">
            <div class="abode-scene-copy">
              <div class="abode-realm">
                <span class="abode-seal">洞府</span>
                <h2>{{ game.state.ascended ? '飞升' : game.state.stageName }}</h2>
                <span v-if="game.state.path?.discipline" class="abode-path-badge">{{ pathName(game.state.path.discipline, game.state.path.oath) }}</span>
              </div>
              <p v-if="game.state.hunting && trip"><i class="abode-status-dot" aria-hidden="true"></i>{{ trip.companion ? trip.companion.name + '与你同行' : '独行历练' }}</p>
              <p v-else-if="game.state.formation?.mode === 'meditate'"><i class="abode-status-dot" aria-hidden="true"></i>洞府打坐中</p>
              <p v-else-if="game.state.world.companion"><i class="abode-status-dot" aria-hidden="true"></i>{{ game.state.world.companion.name }}在洞府陪伴你</p>
              <p v-else-if="game.state.world.companion === null">独自修行</p>
              <div class="abode-dispatch" aria-label="人物与历练">
                <button type="button" aria-haspopup="dialog" @click="enterWorkshop({ area: 'gear' })">人物装备</button>
                <span v-if="savedKilnTarget" class="kiln-reminder">
                  <button type="button" aria-haspopup="dialog" @click="showKilnRecipe(savedKilnTarget)">继续备料 · {{ cultivationPillName(game.catalog, savedKilnTarget.pill, savedKilnTarget.realm) }}</button>
                  <button type="button" aria-label="取消本炉备料" title="取消本炉备料" @click="game.setKilnPlan()">×</button>
                </span>
                <button v-if="trip && (game.state.hunting || trip.elapsedMs)" type="button" aria-haspopup="dialog" @click="openMap(trip.region, undefined, 'explore')">
                  {{ tripRegion?.name }} · {{ game.state.hunting ? '历练中' : '已暂停' }}
                </button>
                <button v-if="boss?.hp && boss.autoBattle !== undefined" type="button" aria-haspopup="dialog" @click="viewBoss">
                  {{ boss.autoBattle ? '首领交战中' : '首领' }} · {{ boss.name }}
                </button>
              </div>
            </div>
            <FormationPanel :variant="portraitVariant" compact :catalog="game.catalog" :player="game.state" :locked="locked" @open="openHomeTool('聚灵阵')" />
            <div class="abode-object abode-kiln">
              <img src="https://file.fishpi.cn/yui/files/2026/11/30/275068.webp" alt="" width="560" height="560">
              <button type="button" class="abode-object-action" aria-haspopup="dialog" aria-label="丹炉炼丹" @click="enterDestination('丹房')">
                <span>炼丹</span>
              </button>
            </div>
            <div class="abode-object abode-character">
              <MeditationDais v-if="game.state.formation?.mode === 'meditate'" :variant="portraitVariant" aria-hidden="true" :catalog="game.catalog" :gear="game.state.gear" :level="game.state.formation.level" />
              <CultivationLook v-else :variant="portraitVariant" marker aria-hidden="true" :catalog="game.catalog" :outfit="game.state.gear.equipped.outfit" :dye="game.state.gear.equipped.dye" :paper-doll="playerLook" :relic="game.state.gear.equipped.relic" />
              <button type="button" class="abode-object-action" aria-haspopup="dialog" aria-label="人物换装" @click="enterWorkshop({ area: 'wardrobe' })">
                <span>换装</span>
              </button>
            </div>
            <div v-if="companion && companionArt" class="abode-object abode-pet">
              <img :src="companionArt" alt="" width="140" height="140">
              <button type="button" class="abode-object-action" aria-haspopup="dialog" :aria-label="companion.name + '手记'" @click="openHomeTool('洞府灵宠', 'cultivation-pet-journal')">
                <span>灵宠</span>
              </button>
            </div>
          </div>
          <div class="abode-ledger">
            <dl class="abode-vitals">
              <div class="abode-vital-stones"><dt><MaterialIcon kind="stones" />灵石</dt><dd>{{ game.state.stones.toLocaleString() }}</dd></div>
              <div class="abode-vital-hp"><dt>气血</dt><dd>{{ game.state.hp.toLocaleString() }} <span>/ {{ game.state.maxHp.toLocaleString() }}</span></dd>
                <div class="abode-hp-bar" aria-hidden="true"><i :style="{ width: hpPercent + '%' }"></i></div>
              </div>
            </dl>
            <div class="cult-xp">
              <label for="cult-xp">本境修为 <span><b>{{ game.state.xp.toLocaleString() }}</b> / {{ game.state.threshold.toLocaleString() }}<em class="cult-xp-pct">{{ realmPercent(game.state.xp, game.state.threshold) }}</em></span></label>
              <progress id="cult-xp" :max="game.state.threshold" :value="game.state.xp"></progress>
            </div>
            <div v-if="abodeBuffs.length" class="abode-buffs" aria-label="当前丹药加持">
              <span v-for="buff in abodeBuffs" :key="buff.kind" class="abode-buff-chip" :title="buff.title">
                <CultivationNavIcon :kind="buff.kind" />{{ buff.text }}
              </span>
            </div>
          </div>
        </section>
        <nav class="cult-nav" aria-label="修仙玩法">
          <button v-for="place in destinations" :key="place.name" type="button" aria-haspopup="dialog" :aria-current="workspace === place.name ? 'page' : undefined"
            :title="place.hint" :class="{ 'scenic-door': 'scene' in place }" @click="enterDestination(place.name)">
            <span class="abode-door-art"><img :src="cultivationImage(place.art + '.webp')" alt="" width="96" height="80"></span>
            <span>{{ place.name }}</span>
            <i v-if="(place.name === '大地图' && boss?.hp && boss.hp > 0) || (place.name === '山海驿站' && game.state.journey?.incoming?.length)" class="cult-alert-dot" aria-hidden="true"></i>
          </button>
        </nav>
      </div>
      <dialog ref="dialog" class="cult-workspace" :class="{ 'artifact-workspace': workspace === '洞府神器' }" aria-labelledby="cult-workspace-title" @cancel.prevent="quickPage ? closeEncounter() : goHome()">
        <template v-if="workspace">
          <header class="workspace-head">
            <button v-if="previousWorkshop && (tab === '炼器坊' || workspace === '洞府神器')" class="workshop-back" type="button" @click="backToWorkshop">返回{{ previousWorkshop }}</button>
            <button v-if="tab === '大地图' && currentGathering && !quickPage" class="workshop-back" type="button" @click="returnFromGathering">返回{{ currentGathering.from }}</button>
            <h2 ref="workspaceHeading" id="cult-workspace-title" tabindex="-1" autofocus>{{ quickPage ? '奇遇画页' : workspace }}</h2>
            <div v-if="workspace === '洞府神器'" ref="workspaceTabsHost" class="workspace-tabs-host"></div>
            <small v-else-if="!quickPage && workspace !== '修为榜'" class="item-hint-instruction" aria-hidden="true">{{ hintInstructions[workspace] ?? '悬停物品看详情' }}</small>
            <button type="button" @click="goHome">返回洞府 <span aria-hidden="true">×</span></button>
          </header>
          <div v-if="quickPage" class="workspace-body">
            <CultivationAtlas :catalog="game.catalog" :player="game.state" :direct-page="quickPage" @back="closeEncounter" />
          </div>
          <div v-show="!quickPage" ref="workspaceBody" class="workspace-body" :key="game.owner">
            <template v-if="tab === '洞府'">
              <div v-if="journalSection" class="affairs-back">
                <button type="button" @click="openHomeTool('修行手记', 'journal-link-' + journalSection)">返回修行手记</button>
              </div>
              <div v-else-if="homeTool === '洞府灵宠' || homeTool === '洞府灵圃'" class="affairs-back">
                <button type="button" @click="openHomeTool('洞府事务', homeTool === '洞府灵圃' ? 'abode-open-garden' : 'abode-open-pet')">返回洞府事务</button>
              </div>
              <ArtifactPanel v-if="homeTool === '洞府神器'" :variant="portraitVariant" :catalog="game.catalog" :player="game.state" :locked="locked" :initial-artifact="artifactTarget"
                :initial-region="artifactRegion" :tabs-host="workspaceTabsHost" :converted="game.converted" @command="game.submit" @map="r => openMap(r, undefined, 'explore')" @fitting="openFitting" />
              <CultivationRanking v-else-if="homeTool === '修为榜'" />
              <FormationPanel v-else-if="homeTool === '聚灵阵'" :variant="portraitVariant" :catalog="game.catalog" :player="game.state" :locked="locked"
                @command="game.submit" @map="r => openMap(r, undefined, 'explore')" />
              <TrialPanel v-else-if="homeTool === '渡劫调息'" :catalog="game.catalog" :player="game.state" :received-at="game.receivedAt" :locked="locked" @command="game.submit"
                @inventory="openStock" @entry-recipe="openEntryRecipe" @cooldown-elapsed="!locked && autoRefresh()" @map="r => openMap(r, undefined, 'explore')" />
              <AbodeAffairsPanel v-else-if="homeTool === '洞府事务'" :catalog="game.catalog" :player="game.state" :locked="locked"
                @command="game.submit" @station="openTrip" @atelier="openAtelier" @garden="openHomeTool('洞府灵圃', 'cultivation-garden')"
                @companion="openHomeTool('洞府灵宠', 'cultivation-pet-journal')" />
              <template v-else-if="homeTool === '洞府灵宠'">
                <GroveCompanion v-if="game.state.world.groveJournal !== undefined" :world="game.state.world" :catalog="game.catalog" :realm="game.state.realm"
                  @visit="(r, path) => openMap(r, path, path ? 'explore' : undefined)" @read-encounter="openEncounter" />
                <p v-else>当前服务未提供洞府灵宠手记。</p>
              </template>
              <JourneyPanel v-else-if="homeTool === '洞府灵圃'" :initial-region="gardenRegion" garden @show-region="r => openMap(r, undefined, 'resources')" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
              <CultivationJournal v-else-if="homeTool === '修行手记' || homeTool === '修行记录'" :catalog="game.catalog" :player="game.state"
                :records="homeTool === '修行记录'" @open="openJournalSection">
                <CultivationAtlas current :catalog="game.catalog" :player="game.state" v-on="collectionActions" />
              </CultivationJournal>
              <RealmHistory v-else-if="homeTool === '九境历程'" open :catalog="game.catalog" :player="game.state" @collections="openJournalSection('九境见闻')" />
              <CultivationAtlas v-else-if="homeTool === '九境见闻'" :catalog="game.catalog" :player="game.state" v-on="collectionActions" />
              <RubbingPanel v-else-if="homeTool === '图录拓印'" open :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
              <section v-else-if="homeTool === '境界总览'" class="cult-panel realm-overview">
                <header class="realm-overview-head">
                  <div>
                    <h3>九境修行表</h3>
                    <p v-if="game.state.ascended">九境修为已圆满，每日新增自然修为 <strong>{{ game.state.daily }}</strong>。</p>
                    <p v-else>每日自然修为 <strong>{{ game.state.daily.toLocaleString() }}</strong> · 丹药加成已用 <strong>{{ realmPercent(game.state.bonusUsed, game.state.threshold) }}</strong>（上限 {{ realmPercent(game.state.bonusLimit, game.state.threshold) }}）</p>
                  </div>
                </header>
                <div class="realm-ladder" role="list" aria-label="九境阶梯">
                  <div v-for="r in game.catalog.realms" :key="r.id" role="listitem" class="realm-step"
                    :class="{ current: !game.state.ascended && r.id === game.state.realm, passed: game.state.ascended || r.id < game.state.realm }">
                    <div class="realm-step-head">
                      <strong>{{ r.name }}</strong>
                      <span v-if="!game.state.ascended && r.id === game.state.realm" class="realm-tag">当前</span>
                      <span v-else-if="game.state.ascended || r.id < game.state.realm" class="realm-tag passed">已破</span>
                      <span v-else class="realm-tag future">未至</span>
                    </div>
                    <dl>
                      <div><dt>层数</dt><dd>{{ r.stages }} 重</dd></div>
                      <div><dt>满境修为</dt><dd>{{ r.threshold.toLocaleString() }}</dd></div>
                      <div><dt>基础突破率</dt><dd>{{ r.base }}%</dd></div>
                    </dl>
                  </div>
                </div>
              </section>
            </template>
            <InventoryPanel v-else-if="tab === '行囊'" :catalog="game.catalog" :player="game.state" :locked="locked"
              :stock-realm="stockTarget?.realm" :pill="stockTarget?.pill" :grade="stockTarget?.grade" :from-kiln="stockTarget?.fromKiln" @command="game.submit"
              @trial="openHomeTool('渡劫调息', 'cultivation-trial')" @alchemy="enterDestination('丹房')" @show-region="r => openMap(r, undefined, 'resources')" />
            <AlchemyPanel v-else-if="tab === '丹房'" v-model:pill="alchemyPill" v-model:grade="alchemyGrade" v-model:formula="alchemyFormula"
              @artifact="openArtifact('bottle')"
              :refined="game.refined === resultBeforeTrialRecipe ? null : game.refined" :refining="game.refining" @show-stock="(r, pill, grade) => openStock(pill, grade, r, true)"
              :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" @show-region="gatherForKiln" />
            <EquipmentPanel v-else-if="tab === '炼器坊'" :variant="portraitVariant" ref="equipmentPanel" :key="equipment.area" :catalog="game.catalog" :player="game.state" :locked="locked" :account-id="auth.account?.oId"
              :area="equipment.area" :initial-item="equipment.item" :initial-mark="equipment.mark" :initial-slot="equipment.slot" :initial-forge-realm="equipment.forgeRealm"
              :initial-forge-task="equipment.forgeTask" :initial-identity="equipment.identity" :initial-piece-realm="equipment.pieceRealm" :forged-item="game.forgedItem"
              @command="game.submit" @draw="openDraw" @navigate="navigateEquipment" @gather="gatherForForge" @gather-piece="gatherForPiece"
              @gather-path="target => gather({ from: '修行功法', ...target })" />
            <JourneyPanel v-else-if="tab === '山海驿站'" :initial-region="stationRegion" :initial-route="stationRoute" :initial-section="stationSection" :initial-source="atelierTarget?.source" :initial-work="atelierTarget?.work" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
            <WorldPanel v-else :variant="portraitVariant" :practice-visit="practiceVisit" :initial-region="mapPreview" :initial-section="mapSection" :initial-path="mapPath" @show-trip="openTrip"
              :gathering="currentGathering" @show-region="gatherForGuild"
              @artifact="r => openArtifact('mirror', r)" @read-encounter="openEncounter"
              :catalog="game.catalog" :player="game.state" :locked="locked" :mode="tab" @command="worldCommand" />
          </div>
          <CultivationItemHint v-if="!interrupted && !quickPage" :key="game.owner + '/' + workspace" :host="workspaceBody" />
        </template>
      </dialog>
    </template>
    <CultivationFeedback v-if="mounted && auth.isLoggedIn" :host="workspace && game.state && game.catalog ? dialog : null"
      :inline="inTown && !(game.state && game.catalog)" :suspended="interrupted" @refresh="refresh" />
  </section>
</template>
<style src="@/components/cultivation/cultivation.css"></style>
