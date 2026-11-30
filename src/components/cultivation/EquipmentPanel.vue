<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import type { CultivationCatalog, CultivationDrawGear, CultivationGearItem, CultivationInput, CultivationMark, CultivationOwnedGear, CultivationState } from '@/api/v3-cultivation'
import GearFittingMirror from './GearFittingMirror.vue'
import GearIcon from './GearIcon.vue'
import PaperDollWardrobe from './PaperDollWardrobe.vue'
import CultivationPathPanel from './CultivationPathPanel.vue'
import { disciplines, oaths, pathAllows, pathName, pieceLabel, qualityNames, type PathRefinement } from './pathDetails'
import SparPanel from './SparPanel.vue'
import PetSparPanel from './PetSparPanel.vue'
import { battleSlots, combatItem, gearEffect, gearForgeCost, gearHint, gearMarkCost, pieceIdentity, slotNames, type BattleSlot, type EquipmentArea, type ForgeTask, type GearGatheringPiece } from './gearDetails'
import WorkshopTabs from './WorkshopTabs.vue'
import MaterialCost from './MaterialCost.vue'
import MaterialIcon from './MaterialIcon.vue'

const props = defineProps<{
  area: EquipmentArea; catalog: CultivationCatalog; player: CultivationState; locked: boolean
  initialItem?: string; initialMark?: CultivationMark; initialSlot?: BattleSlot | ''; initialForgeRealm?: number; initialForgeTask?: ForgeTask; forgedItem?: string
  initialIdentity?: GearGatheringPiece['identity']; initialPieceRealm?: number
}>()
const emit = defineEmits<{
  command: [input: CultivationInput]
  gather: [item: string, realm: number]
  'gather-piece': [target: GearGatheringPiece]
  'gather-path': [target: PathRefinement]
  draw: [id: CultivationDrawGear]
  navigate: [area: EquipmentArea, item?: string, mark?: CultivationMark, slot?: BattleSlot]
}>()
const outfitSections = ['outfit', 'face'] as const
const outfitNames = { outfit: '换装', face: '捏脸' }
const outfitView = ref<typeof outfitSections[number]>('outfit')
const hasPath = computed(() => !!props.catalog.path && !!props.player.path)
const sparSections = computed(() => (['gear', 'pet', 'path'] as const)
  .filter(view => view === 'gear' || (view === 'pet' ? props.catalog.petSpecialties?.length : hasPath.value)))
const sparNames = { gear: '装备试打', pet: '灵宠试打', path: '路线试修' }
const sparView = ref<'gear' | 'pet' | 'path'>('gear')
const showOtherPaths = ref(false)
const pieceId = ref('')
const matchPieceBy = ref<GearGatheringPiece['identity']>()
const requestedMark = ref<CultivationMark>()
const reforgeFromRealm = ref<number>()
const forgeTask = ref<ForgeTask>('craft')
const forgeTasks = computed<ForgeTask[]>(() => props.catalog.gear.marks?.length || requestedMark.value
  ? ['craft', 'reforge', 'engrave'] : ['craft', 'reforge'])
const forgeNames = { craft: '打造新器', reforge: '重铸升阶', engrave: '镌刻器纹' }
const forgeShelves = { craft: '炼器图谱', reforge: '我的成品', engrave: '可配器纹的装备' }
const taskHeader = ref<HTMLElement | null>(null)
const pieceDetail = ref<HTMLElement | null>(null)
const selectedId = ref('')
const rackSlot = ref<BattleSlot | ''>('weapon')
const forgeRealm = ref(props.player.realm)
const quote = shallowRef<Pick<CultivationGearItem, 'id' | 'revision' | 'price'> | null>(null)
const cancelPayment = ref<HTMLButtonElement | null>(null)
const exchange = ref<HTMLButtonElement | null>(null)
const shelf = ref<HTMLElement | null>(null)
const wardrobe = ref<InstanceType<typeof PaperDollWardrobe> | null>(null)
let previewTrigger: HTMLButtonElement | null = null

const gear = computed(() => props.player.gear)
const directory = computed(() => props.catalog.gear.items)
const entry = (id?: string) => directory.value.find(i => i.id === id)
const held = (id: string) => gear.value.owned.find(i => i.id === id)
const tierName = (n: number) => props.catalog.realms.find(r => r.id === n)?.name
function pieceLevels(piece?: CultivationOwnedGear) {
  if (!piece) return []
  const tier = tierName(piece.realm)
  return [tier && tier + '阶', piece.grade !== undefined && qualityNames[piece.grade]].filter((name): name is string => !!name)
}
const equippedSlots = computed(() => battleSlots.filter(slot => gear.value.equipped[slot] !== undefined ||
  directory.value.some(i => i.slot === slot)).map(slot => {
  const id = gear.value.equipped[slot]
  const instanceId = gear.value.equippedInstances?.[slot] || id
  const piece = gear.value.owned.find(p => (p.instanceId || p.id) === instanceId)
  return { slot, id, item: entry(id), piece, levels: pieceLevels(piece), icon: entry(id) ?? directory.value.find(i => i.slot === slot) }
}))
const candidates = computed(() => {
  if (props.area === 'shop') return directory.value.filter(i => i.source === 'points')
  if (props.area !== 'forge' && props.area !== 'gear') return []
  return directory.value.filter(i => {
    if (!combatItem(i)) return false
    if (props.area === 'gear') return !!held(i.id)
    if (forgeTask.value === 'craft') return i.source === 'craft' && (showOtherPaths.value || pathAllows(i, props.player.path))
    if (!pathAllows(i, props.player.path)) return false
    if (forgeTask.value === 'reforge') return !!held(i.id)
    return (held(i.id) || i.source === 'craft') && i.minRealm <= props.player.realm && props.catalog.gear.marks?.some(m => m.slot === i.slot)
  })
})
const forgeSlots = computed(() => battleSlots.filter(slot => candidates.value.some(item => item.slot === slot)))
const items = computed(() => !rackSlot.value || props.area === 'shop' ? candidates.value : candidates.value.filter(i => i.slot === rackSlot.value))
const selected = computed(() => items.value.find(i => i.id === selectedId.value))
const pieces = computed(() => gear.value.owned.filter(i => i.id === selected.value?.id))
const forgedPiece = computed(() => props.forgedItem ? gear.value.owned.find(p => p.instanceId === props.forgedItem) : undefined)
const forgedDesign = computed(() => entry(forgedPiece.value?.id))
const wornPieceId = computed(() => {
  const slot = battleSlots.find(s => s === selected.value?.slot)
  return slot && (gear.value.equippedInstances?.[slot] || gear.value.equipped[slot])
})
const blueprint = computed(() => props.area === 'forge' && forgeTask.value === 'craft')
const exactPiece = computed(() => !!matchPieceBy.value && !blueprint.value
  && (props.area === 'gear' || props.area === 'forge'))
const owned = computed(() => {
  if (blueprint.value) return
  if (exactPiece.value) return pieces.value.find(p => matchPieceBy.value === 'instance'
    ? p.instanceId === pieceId.value : !p.instanceId && p.id === pieceId.value)
  return pieces.value.find(i => (i.instanceId || i.id) === pieceId.value)
    ?? pieces.value.find(i => (i.instanceId || i.id) === wornPieceId.value) ?? pieces.value[0]
})
const missingPiece = computed(() => exactPiece.value && !owned.value)
const viewingForged = computed(() => !!owned.value?.instanceId && owned.value.instanceId === props.forgedItem)
const forgedAffix = computed(() => selected.value?.affixes?.find(a => a.id === owned.value?.affix))
const commandItem = computed(() => missingPiece.value ? '' : owned.value?.instanceId || selected.value?.id || '')
const allowed = computed(() => !!selected.value && pathAllows(selected.value, props.player.path))
const attuned = computed(() => (gear.value.activeInstance || gear.value.active) === commandItem.value)
const markRecipe = computed(() => props.catalog.gear.marks?.find(row => row.slot === selected.value?.slot
  && (!requestedMark.value || row.id === requestedMark.value)))
const markCost = computed(() => markRecipe.value && gearMarkCost(props.catalog, props.player, markRecipe.value))
const markRegion = computed(() => props.catalog.world.regions.find(r => r.id === markRecipe.value?.realm))
const missingMark = computed(() => !!requestedMark.value && !props.catalog.gear.marks?.some(m => m.id === requestedMark.value))
const isWorn = computed(() => !!selected.value && wornPieceId.value === commandItem.value && !!owned.value)
const singleCrafted = computed(() => blueprint.value && !!pieces.value.length && !selected.value?.rolls?.length)
const reforgeChanged = computed(() => forgeTask.value === 'reforge' && reforgeFromRealm.value !== undefined
  && !!owned.value && reforgeFromRealm.value !== owned.value.realm)
const forgeable = computed(() => props.area === 'forge' && forgeTask.value !== 'engrave' && !missingPiece.value && !reforgeChanged.value && !singleCrafted.value && !!selected.value && (owned.value || selected.value.source === 'craft'))
const targetRealm = computed(() => owned.value ? owned.value.realm + 1 : selected.value?.forgeRealm ?? forgeRealm.value)
const targetTier = computed(() => tierName(targetRealm.value))
const forgeRegion = computed(() => props.catalog.world.regions.find(r => r.id === targetRealm.value))
const cost = computed(() => forgeable.value && targetTier.value ? gearForgeCost(props.catalog, props.player, targetRealm.value) : undefined)
const atForge = computed(() => allowed.value && forgeable.value && !!targetTier.value && targetRealm.value <= props.player.realm
  && !!selected.value && targetRealm.value >= selected.value.minRealm)
const pieceGathering = computed<GearGatheringPiece | undefined>(() => {
  const piece = owned.value
  if (props.area !== 'forge' || !piece || !allowed.value) return
  const target = { item: piece.id, piece: piece.instanceId || piece.id, identity: pieceIdentity(piece), pieceRealm: piece.realm, slot: rackSlot.value }
  if (forgeTask.value === 'reforge' && atForge.value && forgeRegion.value && cost.value && !cost.value.affordable) {
    return { ...target, task: 'reforge', realm: targetRealm.value }
  }
  const mark = markRecipe.value, materials = markCost.value
  if (forgeTask.value === 'engrave' && !piece.mark && mark && mark.realm <= props.player.realm
    && markRegion.value && materials?.tier && materials.stock && !materials.affordable) {
    return { ...target, task: 'engrave', realm: mark.realm, mark: mark.id }
  }
})
function getSelection() {
  return {
    item: props.area === 'wardrobe' ? wardrobe.value?.getSelection() : props.area === 'spar' ? props.initialItem : (missingPiece.value ? pieceId.value : commandItem.value) || undefined,
    identity: (props.area === 'forge' || props.area === 'gear') && !blueprint.value
      ? matchPieceBy.value ?? (owned.value && pieceIdentity(owned.value)) : undefined,
    pieceRealm: reforgeFromRealm.value,
    mark: props.area === 'forge' && forgeTask.value === 'engrave' ? requestedMark.value ?? markRecipe.value?.id : props.initialMark,
    slot: rackSlot.value, forgeRealm: forgeRealm.value, forgeTask: props.area === 'forge' ? forgeTask.value : undefined,
  }
}
defineExpose({ getSelection })
const rackItems = computed(() => items.value.map(i => {
  const equipped = equippedSlots.value.find(s => s.id === i.id)?.piece
  const piece = blueprint.value ? undefined
    : selected.value?.id === i.id ? owned.value : equipped ?? held(i.id)
  const worn = props.area === 'gear' || props.area === 'forge' ? !!piece && piece === equipped : gear.value.equipped[i.slot] === i.id
  return { item: i, grade: piece?.grade, levels: props.area === 'gear' ? pieceLevels(piece) : [], hint: gearHint(props.catalog, props.player, i, piece),
    status: blueprint.value ? (tierName(i.minRealm) ? tierName(i.minRealm) + '解锁' : '图纸') : worn ? '已装备' : held(i.id) ? '已拥有' : i.source === 'points' ? i.price.toLocaleString('zh-CN') + ' 积分' : '未持有' }
}))
function resetPreview() {
  pieceId.value = ''; matchPieceBy.value = undefined; requestedMark.value = undefined; reforgeFromRealm.value = undefined
  selectedId.value = ''; quote.value = null; previewTrigger = null
}
function preferredItem(slot: BattleSlot) {
  return items.value.find(i => i.id === gear.value.equipped[slot]) ?? items.value.find(i => i.slot === slot && held(i.id))
    ?? items.value.find(i => i.slot === slot)
}
function undoPreview(event: MouseEvent) {
  const trigger = previewTrigger ?? shelf.value?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
  resetPreview()
  if (event.detail === 0) trigger?.focus({ preventScroll: true })
}
watch([() => props.area, () => props.initialItem, () => props.initialSlot, () => props.initialForgeRealm,
  () => props.initialForgeTask, () => props.initialIdentity, () => props.initialMark, () => props.initialPieceRealm],
([area, id, slot, realm, task, identity, mark, pieceRealm]) => {
  resetPreview()
  const instance = id && gear.value.owned.find(row => identity === 'legacy' ? !row.instanceId && row.id === id : row.instanceId === id)
  const initial = entry(instance ? instance.id : identity ? undefined : id)
  const unavailableId = !!id && !initial
  if (identity && task === 'engrave') requestedMark.value = mark
  if (identity && task === 'reforge') reforgeFromRealm.value = pieceRealm
  forgeTask.value = task && forgeTasks.value.includes(task) ? task : unavailableId || (initial && held(initial.id)) ? 'reforge' : 'craft'
  pieceId.value = id ?? ''
  if (identity) matchPieceBy.value = identity
  else if (instance || unavailableId || (id && id === props.forgedItem)) matchPieceBy.value = 'instance'
  else if (id && gear.value.owned.some(p => !p.instanceId && p.id === id)) matchPieceBy.value = 'legacy'
  const initialSlot = slot ?? battleSlots.find(key => key === initial?.slot)
  if (area === 'gear') {
    rackSlot.value = initialSlot ?? battleSlots.find(key => gear.value.equipped[key])
      ?? battleSlots.find(key => directory.value.some(i => i.slot === key && held(i.id))) ?? 'weapon'
  } else {
    rackSlot.value = area === 'forge' && initialSlot ? initialSlot : ''
  }
  forgeRealm.value = realm !== undefined && props.catalog.realms.some(row => row.id === realm)
    && realm <= props.player.realm && realm >= (initial?.minRealm ?? 0) ? realm : props.player.realm
  if (unavailableId && (area === 'gear' || area === 'forge')) return
  selectedId.value = items.value.find(i => i.id === initial?.id)?.id
    ?? (rackSlot.value ? preferredItem(rackSlot.value)?.id : items.value[0]?.id) ?? ''
}, { flush: 'sync', immediate: true })
watch([() => selected.value?.id, () => selected.value?.price, () => selected.value?.revision,
  () => gear.value.points, () => selected.value && buyReason(selected.value)], () => { quote.value = null }, { flush: 'sync' })
function select(i: CultivationGearItem, event: MouseEvent) {
  pieceId.value = ''
  matchPieceBy.value = undefined
  requestedMark.value = undefined
  reforgeFromRealm.value = undefined
  quote.value = null
  previewTrigger = event.currentTarget as HTMLButtonElement
  if (blueprint.value) forgeRealm.value = Math.min(props.player.realm, Math.max(i.minRealm, forgeRealm.value))
  selectedId.value = i.id
}
function selectSlot(slot: BattleSlot | '', event: MouseEvent) {
  resetPreview()
  rackSlot.value = slot
  const current = slot ? preferredItem(slot) : items.value[0]
  if (current) select(current, event)
}
function selectPiece(piece: CultivationOwnedGear) {
  reforgeFromRealm.value = undefined
  pieceId.value = piece.instanceId || piece.id
  matchPieceBy.value = pieceIdentity(piece)
}
function chooseForge(task: ForgeTask) {
  if (task === forgeTask.value || !forgeTasks.value.includes(task)) return
  const previous = selected.value?.id
  const piece = owned.value?.instanceId || (exactPiece.value ? pieceId.value : '')
  const matching = owned.value?.instanceId ? 'instance' : matchPieceBy.value
  forgeTask.value = task
  resetPreview()
  if (rackSlot.value && !forgeSlots.value.includes(rackSlot.value)) rackSlot.value = ''
  selectedId.value = items.value.find(i => i.id === previous)?.id ?? items.value[0]?.id ?? ''
  pieceId.value = piece
  matchPieceBy.value = piece ? matching : undefined
  if (blueprint.value && selected.value) forgeRealm.value = Math.min(props.player.realm, Math.max(selected.value.minRealm, forgeRealm.value))
}
async function openForgeTask(task: ForgeTask) {
  chooseForge(task)
  await nextTick()
  taskHeader.value?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus({ preventScroll: true })
}
async function inspectForged() {
  const piece = forgedPiece.value, design = forgedDesign.value
  if (props.locked || !piece?.instanceId || !design) return
  chooseForge('reforge')
  rackSlot.value = battleSlots.find(slot => slot === design.slot) ?? ''
  selectedId.value = design.id
  pieceId.value = piece.instanceId
  matchPieceBy.value = 'instance'
  await nextTick()
  if (owned.value?.instanceId === piece.instanceId) {
    pieceDetail.value?.focus({ preventScroll: true })
    pieceDetail.value?.scrollIntoView?.({ block: 'nearest' })
  }
}
watch(forgeTasks, tasks => { if (!tasks.includes(forgeTask.value)) chooseForge('craft') })
function tryBattle(i: CultivationGearItem, mark?: CultivationMark) {
  if (missingPiece.value) return
  emit('navigate', 'spar', selected.value?.id === i.id ? commandItem.value : i.id, mark)
}
function engrave() {
  const recipe = markRecipe.value
  if (props.area !== 'forge' || forgeTask.value !== 'engrave' || props.locked || !allowed.value || !selected.value || !owned.value || owned.value.mark || !recipe || !markCost.value?.affordable) return
  emit('command', { action: 'gear-engrave', item: commandItem.value, mark: recipe.id })
}
function buyReason(i: CultivationGearItem) {
  if (held(i.id)) return '已拥有'
  if (i.minRealm > props.player.realm) return '境界未解锁'
  if (i.requires && !held(i.requires)) return '需先拥有' + (entry(i.requires)?.name ?? i.requires)
  return gear.value.points < i.price ? '积分不足' : ''
}
async function confirmPrice(i: CultivationGearItem) {
  if (props.area !== 'shop' || props.locked || buyReason(i)) return
  quote.value = { id: i.id, revision: i.revision, price: i.price }
  await nextTick()
  cancelPayment.value?.focus({ preventScroll: true })
}
async function cancelPrice() {
  quote.value = null
  await nextTick()
  exchange.value?.focus({ preventScroll: true })
}
function buy() {
  const q = quote.value
  const current = selected.value
  if (props.area !== 'shop' || props.locked || !q || !current || current.source !== 'points' || current.id !== q.id || buyReason(current)
    || current.revision !== q.revision || current.price !== q.price) return
  quote.value = null
  emit('command', { action: 'gear-buy', item: q.id, revision: q.revision, price: q.price })
}
function forge() {
  if (props.locked || !selected.value || !atForge.value || !cost.value?.affordable) return
  emit('command', { action: owned.value ? 'gear-reforge' : 'gear-forge', item: commandItem.value, realm: targetRealm.value })
}
function equip(i: CultivationGearItem) {
  if (props.area !== 'gear' || props.locked || !owned.value || !allowed.value || !combatItem(i)) return
  emit('command', { action: 'gear-equip', slot: i.slot, item: isWorn.value ? '' : commandItem.value })
}
</script>

<template>
  <div class="equipment-workspace" :data-area="area">
    <header v-if="area === 'forge' || area === 'wardrobe' || (area === 'spar' && sparSections.length > 1)" ref="taskHeader" class="equipment-head">
      <WorkshopTabs v-if="area === 'forge'" :model-value="forgeTask" :options="forgeTasks" :names="forgeNames" label="炼器工序" @update:model-value="chooseForge" />
      <WorkshopTabs v-else-if="area === 'wardrobe'" v-model="outfitView" :options="outfitSections" :names="outfitNames" label="衣橱操作" />
      <WorkshopTabs v-else v-model="sparView" :options="sparSections" :names="sparNames" label="试剑项目" />
      <div v-if="blueprint && forgedItem" class="last-forge" role="group" aria-label="最近一炉">
        <template v-if="forgedPiece && forgedDesign">
          <GearIcon :catalog="catalog" :item="forgedDesign" :grade="forgedPiece.grade" />
          <span>{{ forgedDesign.name }} <small>{{ pieceLevels(forgedPiece).join(' · ') }}</small></span>
          <button type="button" :disabled="locked" @click="inspectForged">查看本炉成品</button>
        </template>
        <span v-else-if="locked" role="status">正在核对本炉成品…</span>
        <span v-else role="status">{{ forgedPiece ? '本炉成品的图谱暂未收录。' : '装备库存中未找到本炉成品。' }}</span>
      </div>
    </header>

    <section v-if="area === 'forge' || area === 'gear' || area === 'shop'" class="equipment-bench" :class="'bench-' + area"
      :role="area === 'forge' ? 'tabpanel' : undefined" :aria-label="area === 'forge' ? forgeNames[forgeTask] : undefined">
      <div v-if="area === 'gear'" class="fitting-side" :class="{ 'six-slots': equippedSlots.length > 3 }">
        <GearFittingMirror :catalog="catalog" :gear="gear" />
        <p v-if="player.path?.discipline" class="figure-path">{{ player.stageName }} · {{ pathName(player.path.discipline, player.path.oath) }}</p>
        <div class="equipped-slots" role="group" aria-label="当前战斗装配">
          <button v-for="{ slot, id, item, piece, levels, icon } in equippedSlots" :key="slot" class="gear-socket" :class="{ empty: !id }" type="button"
            data-dismiss-hint :data-slot="slot" :data-item-name="item?.name" v-bind="item && gearHint(catalog, player, item, piece)"
            :aria-label="[slotNames[slot], item?.name ?? (id || '未装备'), ...levels].join(' · ')" :aria-pressed="rackSlot === slot" @click="selectSlot(slot, $event)">
            <GearIcon v-if="icon" :catalog="catalog" :item="icon" :grade="piece?.grade" /><b>{{ slotNames[slot] }}</b><small>{{ item?.name ?? (id || '空位') }}</small>
            <span v-if="levels.length" class="socket-levels"><span v-for="level in levels" :key="level">{{ level }}</span></span>
          </button>
        </div>
        <div class="figure-doors"><button v-if="hasPath" id="equipment-path" type="button" @click="emit('navigate', 'path')">{{ player.path?.discipline ? player.path.oath ? '修习功法' : '功法与立道' : '定主修' }}</button>
        <button id="equipment-wardrobe" type="button" class="mirror-door" @click="emit('navigate', 'wardrobe')">进入衣橱</button></div>
      </div>

      <div class="rack-side">
        <div class="rack-heading">
          <h2>{{ area === 'forge' ? forgeShelves[forgeTask] : area === 'shop' ? '直购器物' : rackSlot ? slotNames[rackSlot] : '我的装备' }}</h2>
          <span v-if="area === 'shop'" class="wallet">社区积分 <strong>{{ gear.points.toLocaleString('zh-CN') }}</strong></span>
          <button v-if="area === 'gear' && rackSlot" class="shelf-reset" type="button" @click="selectSlot('', $event)">查看全部</button>
        </div>
        <label v-if="blueprint && hasPath" class="route-filter"><input v-model="showOtherPaths" type="checkbox" @change="resetPreview(); selectedId = items[0]?.id ?? ''"> 查看其他路线图纸</label>
        <div v-if="area === 'forge' && (blueprint || rackSlot || candidates.length > 3)" class="slot-filter" role="group" aria-label="器物部位">
          <button type="button" :aria-pressed="!rackSlot" @click="selectSlot('', $event)">全部</button>
          <button v-for="slot in forgeSlots" :key="slot" type="button" :data-slot="slot" :aria-pressed="rackSlot === slot"
            @click="selectSlot(slot, $event)">{{ slotNames[slot] }}</button>
        </div>
        <div v-if="items.length" ref="shelf" class="item-rack" role="group" aria-label="选择器物">
          <button v-for="{ item: i, grade, levels, hint, status } in rackItems" :key="i.id" type="button" class="gear-tile" data-dismiss-hint :data-item-name="i.name" v-bind="hint"
            :aria-pressed="!missingPiece && selected?.id === i.id" @click="select(i, $event)">
            <GearIcon :catalog="catalog" :item="i" :grade="grade" />
            <span class="gear-caption"><span>{{ i.name }}</span><small v-for="level in levels" :key="level"> · {{ level }}</small></span>
            <small>{{ status }}</small>
          </button>
        </div>
        <p v-else class="empty-shelf">{{ area === 'gear' ? '这个部位还没有装备。' : area === 'forge' && forgeTask === 'reforge' ? '还没有可重铸的成品。' : '暂无可选器物。' }}</p>
        <div v-if="area === 'gear' && !items.length" class="bench-controls">
          <button id="equipment-forge" type="button" @click="emit('navigate', 'forge', undefined, undefined, rackSlot || undefined)">去炼器坊打造</button>
          <button id="equipment-try-empty" type="button" @click="emit('navigate', 'spar')">前往试剑台</button>
        </div>
      </div>
      <p v-if="missingPiece" role="status" class="empty-detail">{{ missingMark ? '原器纹的配方已不可用，请重新选择器物。' : '这件成品已不在当前库存中，请重新选择器物。' }}</p>
      <section v-else-if="selected" ref="pieceDetail" class="bench-actions" aria-label="当前器物" tabindex="-1">
        <GearFittingMirror v-if="area === 'shop' && !combatItem(selected)" class="shop-preview" :catalog="catalog" :gear="gear" :item="selected" />
        <div v-else-if="area !== 'gear'" class="blueprint-art" :class="{ 'forge-hearth': area === 'forge' }" role="group" tabindex="0" :aria-label="selected.name" :data-item-name="selected.name"
          v-bind="gearHint(catalog, player, selected, owned)">
          <img v-if="area === 'forge'" class="forge-hearth-bg" src="https://file.fishpi.cn/yui/files/2026/11/30/275067.webp" alt="" width="900" height="600">
          <GearIcon :catalog="catalog" :item="selected" :grade="owned?.grade" />
        </div>
        <div class="chosen-heading">
          <h3 :id="blueprint ? 'cultivation-forge-blueprint' : area === 'forge' && owned ? 'cultivation-forge-piece' : undefined" tabindex="-1">{{ selected.name }}</h3>
          <small v-for="level in combatItem(selected) ? pieceLevels(owned) : []" :key="level">{{ level }}</small>
          <button v-if="area === 'shop' && !combatItem(selected)" type="button" class="untry" @click="undoPreview">还原试穿</button>
        </div>
        <p v-if="selected.discipline" class="route-label">{{ disciplines[selected.discipline] }}{{ selected.oath ? ' · ' + oaths[selected.oath] : '' }} · {{ tierName(selected.minRealm) }}可用</p>
        <div v-if="pieces.length > 1 && !blueprint && (area === 'forge' || area === 'gear')" class="piece-list" role="group" aria-label="同名成品">
          <button v-for="(piece, index) in pieces" :key="piece.instanceId || piece.id" type="button" data-dismiss-hint
            :data-item-name="selected.name" v-bind="gearHint(catalog, player, selected, piece)"
            :aria-pressed="owned === piece" @click="selectPiece(piece)">
            {{ index + 1 }} · {{ tierName(piece.realm) }} · {{ pieceLabel(piece,selected) || '原有成品' }}{{ (piece.instanceId || piece.id) === wornPieceId ? ' · 在穿' : '' }}
          </button>
        </div>
        <details v-if="blueprint && selected.rolls?.length" class="roll-preview"><summary>出炉品质与词缀</summary>
          <table class="roll-table" aria-label="出炉品质"><thead><tr>
            <th scope="col">品质</th>
            <th v-for="r in selected.rolls" :key="r.grade" scope="col"><span class="roll-grade" :data-grade="r.grade">{{ qualityNames[r.grade] }}</span></th>
          </tr></thead><tbody>
            <tr><th scope="row">出炉概率</th><td v-for="r in selected.rolls" :key="r.grade" class="roll-chance">{{ r.chance }}%</td></tr>
            <tr><th scope="row">主属性</th><td v-for="r in selected.rolls" :key="r.grade" class="roll-range">{{ r.min }}～{{ r.max }}%</td></tr>
          </tbody></table>
          <template v-if="selected.affixes?.length">
            <p>上品、极品随机附一条词缀</p>
            <ul class="roll-affixes"><li v-for="a in selected.affixes" :key="a.id">
              <b>{{ a.name }}</b><span>{{ a.chance }}%</span><span>{{ a.description }}</span>
            </li></ul>
          </template>
        </details>
        <form v-if="quote?.id === selected.id" class="purchase" aria-label="确认积分兑换" @submit.prevent="buy">
          <p>永久兑换{{ selected.name }}，支付 {{ quote.price }} 积分，余额将为 {{ gear.points - quote.price }}。</p>
          <button type="submit" class="cult-primary" :disabled="locked || !!buyReason(selected)">确认支付 {{ quote.price }} 积分</button>
          <button ref="cancelPayment" type="button" @click="cancelPrice">取消</button>
        </form>
        <template v-else>
          <p v-if="combatItem(selected) && !(area === 'forge' && forgeTask === 'engrave')" class="selection-effect">{{ gearEffect(catalog, selected, owned) }}</p>
          <p v-if="area === 'forge' && forgeTask === 'reforge' && viewingForged && owned" class="forged-affix">
            <small>本炉成品</small>
            <template v-if="owned.affix"><strong>{{ forgedAffix?.name || owned.affix }}</strong> {{ forgedAffix?.description || '词条效果未收录。' }}</template>
            <span v-else-if="selected.rolls?.length">{{ owned.affix === '' ? '无附加词条' : '词条未记录' }}</span>
          </p>
          <section v-if="cost" class="forge-cost" aria-label="炼器用料">
            <MaterialCost compact :catalog="catalog" :player="player" :realm="targetRealm"
              :herb="catalog.gear.herb" :beast="catalog.gear.beast" :fee-units="catalog.gear.feeUnits" />
          </section>
          <div class="bench-controls">
            <template v-if="reforgeChanged && owned && reforgeFromRealm !== undefined">
              <span role="status">备料时为{{ tierName(reforgeFromRealm) }}阶，这件成品现为{{ tierName(owned.realm) }}阶。</span>
              <button v-if="targetTier && targetRealm <= player.realm" type="button" @click="reforgeFromRealm = owned.realm">查看下一阶重铸</button>
              <small v-else>{{ targetTier ? '人物达到' + targetTier + '后可继续重铸。' : '已达最高境阶。' }}</small>
            </template>
            <template v-if="forgeable">
              <label v-if="!owned && selected.forgeRealm === undefined && selected.minRealm <= player.realm">打造境阶
                <select v-model="forgeRealm">
                  <option v-for="r in catalog.realms.filter(r => r.id >= selected!.minRealm && r.id <= player.realm)" :key="r.id" :value="r.id">{{ r.name }}</option>
                </select>
              </label>
              <button v-if="atForge" type="button" class="cult-primary" :disabled="locked || !cost?.affordable" @click="forge">{{ owned ? '重铸' : '打造' }}{{ targetTier }}阶{{ selected.name }}</button>
              <button v-if="blueprint && atForge && cost && !cost.affordable && forgeRegion" type="button"
                @click="emit('gather', selected.id, targetRealm)">去{{ forgeRegion.name }}备料</button>
              <button v-if="pieceGathering?.task === 'reforge' && forgeRegion" type="button"
                @click="pieceGathering && emit('gather-piece', pieceGathering)">去{{ forgeRegion.name }}备料</button>
            </template>
            <button v-if="area === 'shop' && selected.source === 'points' && !owned" ref="exchange" type="button" class="cult-primary"
              :disabled="locked || !!buyReason(selected)" @click="confirmPrice(selected)">{{ buyReason(selected) || '兑换 · ' + selected.price.toLocaleString('zh-CN') + ' 积分' }}</button>
            <button v-if="area === 'gear' && owned" type="button" class="cult-primary" :disabled="locked" @click="equip(selected)">{{ isWorn ? '卸下' : gear.equipped[selected.slot] ? '换上' : '装备' }}{{ selected.name }}</button>
            <button v-if="area === 'gear' && selected.technique && isWorn && owned" type="button" :disabled="locked"
              @click="owned && !locked && emit('command', { action: 'gear-attune', item: attuned ? '' : commandItem })">{{ attuned ? '关闭战技' : '激活战技' }}</button>
            <button v-if="singleCrafted && (!forgedPiece || forgedPiece.id !== selected.id)" type="button" @click="openForgeTask('reforge')">查看已有成品</button>
            <button v-if="allowed && combatItem(selected) && selected.minRealm <= player.realm && !(area === 'forge' && forgeTask === 'engrave')" id="equipment-try" type="button" @click="tryBattle(selected)">去试剑台试打</button>
            <button v-if="area !== 'gear' && owned" id="equipment-wear" type="button"
              @click="owned && emit('navigate', combatItem(selected) ? 'gear' : 'wardrobe', commandItem)">{{ combatItem(selected) ? '去人物装配' : '去衣橱换装' }}</button>
          </div>
          <small v-if="forgeable && !atForge">{{ !allowed ? '仅限对应修行路线。' : owned && !targetTier ? '已达最高境阶。' : '达到' + (tierName(Math.max(targetRealm, selected.minRealm)) ?? '相应境阶') + '后可继续。' }}</small>
          <small v-else-if="atForge && !cost">当前境阶的用料信息缺失，请刷新洞府。</small>
          <section v-if="area === 'forge' && forgeTask === 'engrave' && markRecipe && markCost" class="engraving" aria-label="青竹谷刻纹">
            <header><h4 :data-item-name="markRecipe.name" :data-item-detail="markRecipe.description" tabindex="0">{{ markRecipe.name }}纹</h4>
              <small>{{ owned?.mark === markRecipe.id ? '已刻入 · 重铸保留' : '青竹谷器纹' }}</small>
              <button id="equipment-try-mark" type="button" @click="tryBattle(selected, markRecipe.id)">试打刻纹前后</button>
            </header>
            <p>{{ markRecipe.description }}</p>
            <div v-if="!owned?.mark" class="engraving-cost">
              <span v-for="r in markCost.reagents" :key="r.kind" :class="{ short: r.held < r.amount }">
                <MaterialIcon :kind="r.kind" /> {{ r.name }} <b>{{ r.held }}/{{ r.amount }}</b>
              </span>
              <button v-if="owned" type="button" class="cult-primary" :disabled="locked || !markCost.affordable" @click="engrave">{{ !markCost.affordable ? '材料不足' : '消耗材料刻纹' }}</button>
              <button v-else type="button" @click="openForgeTask('craft')">先打造{{ selected.name }}</button>
              <button v-if="pieceGathering?.task === 'engrave' && markRegion" type="button"
                @click="pieceGathering && emit('gather-piece', pieceGathering)">去{{ markRegion.name }}备料</button>
            </div>
          </section>
          <p v-else-if="area === 'forge' && forgeTask === 'engrave' && requestedMark && !markRecipe" role="status">原器纹的配方已不可用，请重新选择器物。</p>
        </template>
      </section>
      <GearFittingMirror v-else-if="area === 'shop'" :catalog="catalog" :gear="gear" />
      <div v-else-if="area === 'forge' && forgeTask === 'reforge'" class="empty-detail"><button type="button" @click="openForgeTask('craft')">去选打造图纸</button></div>
    </section>
    <CultivationPathPanel v-if="area === 'path' && hasPath" :catalog="catalog" :player="player" :locked="locked"
      @command="emit('command',$event)" @gather="emit('gather-path', $event)" />
    <PaperDollWardrobe v-if="area === 'wardrobe'" ref="wardrobe" role="tabpanel" :aria-label="outfitNames[outfitView]" :view="outfitView" :initial-item="initialItem"
      :catalog="catalog" :gear="gear" :locked="locked" @command="emit('command', $event)" @draw-outfit="emit('draw', 'bamboo-traveler')" />
    <template v-if="area === 'spar'">
      <SparPanel v-show="sparView === 'gear'" :role="sparSections.length > 1 ? 'tabpanel' : undefined" :aria-label="sparNames.gear"
        :catalog="catalog" :player="player" :initial="initialItem ?? ''" :initial-identity="initialIdentity" :initial-mark="initialMark" />
      <CultivationPathPanel v-if="sparView === 'path' && hasPath" practice-only role="tabpanel" :aria-label="sparNames.path" :catalog="catalog" :player="player" :locked="locked" />
      <PetSparPanel v-if="catalog.petSpecialties?.length" v-show="sparView === 'pet'" role="tabpanel" :aria-label="sparNames.pet" :catalog="catalog" :player="player" />
    </template>
  </div>
</template>

<style scoped>
.figure-doors button { background: #faf6e7; color:#304b3f }
.figure-path { text-align:center; color:var(--cult-jade); margin:.4rem 0 }
.piece-list { display:flex; flex-wrap:wrap; gap:.35rem; margin:.45rem 0; max-height:8rem; overflow:auto }
.piece-list button[aria-pressed=true] { border-color:var(--cult-jade); background:var(--fp-primary-soft) }
.roll-preview { margin:.4rem 0; font-size:.86rem }
.roll-preview summary { cursor:pointer }
.roll-table { margin:.4rem 0; font-variant-numeric:tabular-nums }
.roll-table :is(th,td) { padding:.15rem .2rem; font-size:.84rem; text-align:center; white-space:nowrap }
.roll-table th:first-child { text-align:start; color:var(--cult-reading) }
.roll-grade::before { content:''; display:inline-block; width:.44rem; height:.44rem; border-radius:50%; margin-inline-end:.22rem; background:var(--grade-color) }
.roll-grade[data-grade="0"] { --grade-color:#92a6ba }
.roll-grade[data-grade="1"] { --grade-color:#27af83 }
.roll-grade[data-grade="2"] { --grade-color:#ad72e5 }
.roll-grade[data-grade="3"] { --grade-color:#ecab30 }
.roll-preview p { margin:.45rem 0 .2rem; color:var(--cult-reading) }
.roll-affixes { list-style:none; padding:0; margin:0 }
.roll-affixes li { display:grid; grid-template-columns:auto auto 1fr; gap:.45rem; align-items:baseline; margin:.18rem 0 }
.route-filter,.route-label { font-size:.85rem; color:var(--cult-reading) }
.equipment-workspace .route-filter { display:flex; align-items:center; gap:.4rem; margin-bottom:.4rem }
.equipment-workspace { container-type: inline-size; }
.equipment-head, .rack-heading, .chosen-heading, .bench-controls { display: flex; align-items: center; flex-wrap: wrap; gap: .42rem .6rem; }
.equipment-head { padding-bottom: .65rem; }
.last-forge { display: flex; align-items: center; flex-wrap: wrap; gap: .3rem .5rem; margin-inline-start: auto; color: var(--cult-ink); --gear-width: 2.2rem; }
.last-forge small { color: var(--cult-reading); }
.last-forge button { padding: .28rem .5rem; }
.forged-affix { display: flex; align-items: baseline; flex-wrap: wrap; gap: .2rem .45rem; margin: .4rem 0; font-size: .88rem; color: var(--cult-reading); }
.forged-affix small { margin: 0; padding: .04rem .24rem; border: 1px solid currentColor; border-radius: .14rem; color: var(--cult-cinnabar); font-family: var(--cult-display); }
.wallet { color: var(--cult-reading); font-variant-numeric: tabular-nums; }
.wallet strong { color: var(--cult-ink); }
.equipment-bench { display: grid; grid-template-columns: minmax(0, 1.04fr) minmax(0,1fr); align-items: start; gap: clamp(.85rem, 2vw, 1.5rem); }
.fitting-side, .rack-side, .bench-actions { min-width: 0; }
.bench-gear { grid-template-rows: auto 1fr; row-gap: .7rem; }
.bench-gear .fitting-side { grid-row: span 2; }
.bench-gear .bench-actions { grid-column: 2; }
.equipment-bench:not(.bench-gear) { grid-template-columns: minmax(0, .95fr) minmax(0, 1.05fr); }
.equipment-bench:not(.bench-gear) .bench-actions { border-block-start: 0; border-inline-start: 1px solid var(--cult-line); margin: 0; padding: 0 0 0 clamp(.8rem, 2vw, 1.35rem); }
.slot-filter { display: flex; flex-wrap: wrap; gap: .25rem; padding-bottom: .65rem; }
.slot-filter button { padding: .2rem .48rem; font-size: .84rem; border-radius: .25rem; }
.slot-filter button[aria-pressed=true] { color: var(--cult-jade); border-color: var(--cult-jade); background: var(--fp-primary-soft); }
.blueprint-art {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  place-items: center;
  min-height: 7.4rem;
  border-radius: .55rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 42%, var(--cult-line));
  background: radial-gradient(ellipse at center, var(--fp-primary-soft), var(--cult-paper-deep) 74%);
  --gear-width: clamp(6rem, 12cqw, 7.8rem);
}
.blueprint-art.forge-hearth { min-height: 9.2rem; justify-items: end; padding-inline-end: clamp(1rem, 4cqw, 2.25rem); }
.forge-hearth-bg { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; object-position: 25% 58%; }
.blueprint-art.forge-hearth::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(90deg, rgba(250, 246, 234, .06) 0%, rgba(250, 246, 234, .36) 54%, rgba(250, 246, 234, .78) 100%);
}
.blueprint-art.forge-hearth :deep(.gear-icon) { filter: drop-shadow(0 6px 10px rgba(24, 48, 41, .28)); }
.bench-actions .shop-preview { height: clamp(8rem, 28dvh, 13.5rem); margin-bottom: .6rem; }
.forge-cost :deep(.ingredient-tray li) { display:inline-flex; gap:.2rem; min-inline-size:0; padding:.1rem .3rem; --material-size:1.4rem }
.forge-cost :deep(.cost-shortfall) { margin:.35rem 0; padding:.15rem .45rem; font-size:.86rem }
.empty-detail, .empty-shelf { color: var(--cult-reading); }
.figure-doors {display:flex; gap:.4rem; justify-content:center;}
.fitting-side .figure-doors { position: absolute; inset: auto auto .65rem 50%; transform: translateX(-50%); z-index: 1; white-space: nowrap; background: #faf6e7f2; color: #304b3f; }
.fitting-side:not(.six-slots) .figure-doors { position: static; transform: none; margin-top: .5rem; }
.fitting-side { position: relative; }
.equipped-slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .35rem; margin-top: .45rem; }
.equipped-slots .gear-socket { display: grid; justify-items: center; align-content: center; text-align: center; min-height: 3.2rem; padding: .25rem; line-height: 1.15; font-size: .82rem; color: var(--cult-ink); border: 1px solid var(--cult-line); border-radius: .35rem; --gear-width: 2.25rem; }
.equipped-slots small, .gear-tile small { display: block; margin: 0; color: var(--cult-reading); font-size: .76rem; font-weight: 400; }
.six-slots :deep(.gear-mirror) { height: clamp(18.5rem,49dvh,24rem); }
.six-slots :deep(.gear-mirror figcaption) { inset: .6rem auto auto 50%; transform: translateX(-50%); white-space: nowrap; }
.six-slots :deep(.gear-figure) { max-width: 71%; height: auto; width: 71%; max-height: 82%; align-self: center; margin: .8rem 0 0; }
.six-slots .equipped-slots {
  position: absolute; inset: .8rem .65rem; margin: 0; pointer-events: none; align-content: center;
  grid-auto-flow: column; grid-template-columns: repeat(2, minmax(0,1fr)); grid-template-rows: repeat(3, auto); gap: .5rem;
}
.six-slots .gear-socket { pointer-events: auto; justify-self: start; width: clamp(3.55rem,7.8cqw,4.7rem); min-height: 4.6rem; background: #faf7eaf5; color: #29483d; border-color: #b8b99c; box-shadow: 0 2px 6px #263c2b21; }
.six-slots .gear-socket:nth-child(n+4) { justify-self: end; }
.six-slots .gear-socket small { color: #556454; margin-top: .12rem; }
.socket-levels { display:flex; flex-wrap:wrap; justify-content:center; gap:0 .24em; color:var(--cult-reading); font-size:.72rem; }
.socket-levels span, .gear-caption small { white-space:nowrap; }
.gear-socket.empty :deep(.gear-icon) { filter: grayscale(.85); opacity: .55; }
.equipped-slots .gear-socket[aria-pressed=true] { outline: 2px solid #9e7942; outline-offset: -2px; background: #f4ead0; color: #384a35; }
.equipped-slots .gear-socket:focus-visible { outline: 3px solid var(--cult-jade); outline-offset: 1px; }
.rack-heading { justify-content: space-between; padding-bottom: .55rem; }
.rack-heading h2, .chosen-heading h3 { margin: 0; }
.rack-heading .shelf-reset { border: 0; color: var(--cult-jade); background: transparent; padding: .3rem 0 .3rem .5rem; font-size: .84rem; }
.item-rack { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .45rem; max-height: max(10rem, min(22rem, 40dvh)); overflow-y: auto; padding: 2px; }
.bench-forge .item-rack { max-height: max(10rem, min(24rem, 45dvh)); }
.item-rack .gear-tile {
  position: relative;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: .15rem;
  padding: .42rem .25rem;
  line-height: 1.35;
  border-radius: .5rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 36%, var(--cult-line));
  background: linear-gradient(180deg, var(--cult-paper-elevated), var(--cult-paper-deep));
  --gear-width: 3.7rem;
}
.gear-tile span { max-width: 100%; overflow-wrap: anywhere; }
.gear-caption { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:center; column-gap:.2em; }
.item-rack .gear-tile:hover { border-color: var(--cult-jade); }
.item-rack .gear-tile[aria-pressed=true] { border-color: var(--cult-jade); box-shadow: inset 0 0 0 1px var(--cult-jade); background: var(--fp-primary-soft); }
.bench-actions { padding-top: .65rem; margin-top: .65rem; border-top: 1px solid var(--cult-line); }
.chosen-heading { margin-bottom: .45rem; }
.selection-effect { color: var(--cult-reading); font-size: .88rem; }
.untry { margin-inline-start: auto; }
.chosen-heading .untry { border: 0; padding: .25rem 0; background: transparent; color: var(--cult-jade); }
.bench-controls label { display: flex; align-items: center; gap: .3rem; margin: 0; font-size: .86rem; }
.bench-controls select { padding: .35rem; }
.bench-controls button, .purchase button { padding: .4rem .65rem; }
.purchase p { margin: .2rem 0 .5rem; }
.engraving { margin-top: .6rem; padding: .6rem .75rem; border-inline-start: 2px solid #9a7a48; background: var(--fp-surface-subtle); }
.engraving header, .engraving-cost { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .6rem; }
.engraving h4 { margin: 0; font: 600 1.15rem var(--cult-display); }
.engraving p { margin: .25rem 0; font-size: .85rem; }
.engraving small { margin: 0; }
.engraving button { margin-inline-start: auto; padding: .25rem .45rem; }
.engraving-cost button + button { margin-inline-start: 0; }
.engraving-cost span { white-space: nowrap; font-size: .82rem; }
.engraving-cost .short { color: var(--fp-danger, #993f34); }
@container (max-width: 47rem) {
  .equipment-bench { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); }
  .item-rack .gear-tile { --gear-width: 3rem; }
}
@container (max-width: 34rem) {
  .equipment-bench, .equipment-bench:not(.bench-gear) { grid-template-columns: minmax(0, 1fr); }
  .bench-gear .fitting-side, .bench-gear .bench-actions { grid-area: auto; }
  .equipment-bench:not(.bench-gear) .bench-actions { border-inline-start: 0; padding: .65rem 0 0; border-block-start: 1px solid var(--cult-line); }
}
</style>
