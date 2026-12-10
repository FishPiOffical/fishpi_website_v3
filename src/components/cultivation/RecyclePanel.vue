<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationGearItem, CultivationRecycle, CultivationState } from '@/api/v3-cultivation'
import FpPagination from '@/components/FpPagination.vue'
import GearIcon from './GearIcon.vue'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import WorkshopTabs from './WorkshopTabs.vue'
import { cultivationPillName } from './inventoryPill'
import type { MaterialKind } from './materialDescription'
import { qualityNames } from './pathDetails'

type Material = { kind: MaterialKind; name: string; realm: number; quantity: number; grade?: number }
const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; materials: Material[]; locked: boolean
  prices: NonNullable<CultivationCatalog['recycle']>
}>()
const emit = defineEmits<{ back: []; command: [input: CultivationRecycle] }>()
const label = useId()
const heading = ref<HTMLElement>()
onMounted(() => heading.value?.focus({ preventScroll: true }))
const page = ref(1)
const quantities = ref<Record<string, string | number>>({})
const reviewed = ref('')
const notice = ref('')
const pageSize = 6
const amount = (n: number) => n.toLocaleString('zh-CN')
const categories = ['丹药和材料', '装备'] as const
const category = ref<typeof categories[number]>('丹药和材料')
watch(category, () => { page.value = 1 })
type Row = {
  key: string; realm: number; item: string; grade: number; name: string; detail: string
  maximum: number; held: number; price: number; material?: MaterialKind
  gear?: { instanceId: string; blueprint: CultivationGearItem; grade?: number }
}

const rows = computed(() => {
  const prices = new Map(props.prices.realms.map(row => [row.realm, row.prices]))
  const result: Row[] = []
  function add(realm: number, item: string, grade: number, held: number, name: string, material?: MaterialKind) {
    const price = prices.get(realm)?.[item]?.[grade]
    if (realm >= props.player.realm || held <= 0 || !price) return
    const realmName = props.catalog.realms.find(row => row.id === realm)?.name ?? `境阶 ${realm}`
    const detail = !material ? `${realmName}阶 · ${props.catalog.grades[grade]}` : `${realmName}阶`
    result.push({ key: `${realm}-${item}-${grade}`, realm, item, grade, held, name, detail, price, material,
      maximum: Math.min(held, props.prices.maxQuantity) })
  }
  for (const pill of props.player.inventory) {
    if (pill.grade < 4) add(pill.realm, pill.pill, pill.grade, pill.quantity, cultivationPillName(props.catalog, pill.pill, pill.realm))
  }
  for (const material of props.materials) {
    if (material.kind !== 'grit' && material.kind !== 'marrow') {
      add(material.realm, material.kind, material.grade ?? 0, material.quantity, material.name, material.kind)
    }
  }
  if (props.prices.equipment) {
    const blueprints = new Map(props.catalog.gear.items.map(item => [item.id, item]))
    const ordinal = new Map<string, number>()
    const counts = new Map<string, number>()
    for (const piece of props.player.gear.owned) counts.set(piece.id, (counts.get(piece.id) ?? 0) + 1)
    for (const piece of props.player.gear.owned) {
      const index = (ordinal.get(piece.id) ?? 0) + 1
      ordinal.set(piece.id, index)
      const blueprint = blueprints.get(piece.id)
      if (!blueprint || !piece.instanceId || !piece.recycleStones) continue
      const realmName = props.catalog.realms.find(row => row.id === piece.realm)?.name ?? `境阶 ${piece.realm}`
      const gradeName = piece.grade === undefined ? '品级未记录' : qualityNames[piece.grade] ?? '品级未记录'
      const affix = piece.affix ? blueprint.affixes?.find(a => a.id === piece.affix)?.name ?? piece.affix
        : piece.affix === '' ? '无词条' : '词条未记录'
      const name = counts.get(piece.id)! > 1 ? `${blueprint.name} · 第 ${index} 件` : blueprint.name
      result.push({ key: `gear-${piece.instanceId}`, realm: piece.realm, item: piece.id, grade: piece.grade ?? 0,
        name, detail: `${realmName}阶 · ${gradeName} · ${affix}`, price: piece.recycleStones, maximum: 1, held: 1,
        gear: { instanceId: piece.instanceId, blueprint, grade: piece.grade } })
    }
  }
  return result.sort((a, b) => b.realm - a.realm || a.item.localeCompare(b.item) || a.grade - b.grade)
})
const categoryRows = computed(() => rows.value.filter(row => !!row.gear === (category.value === '装备')))
const pageCount = computed(() => Math.max(1, Math.ceil(categoryRows.value.length / pageSize)))
watch(pageCount, count => { if (page.value > count) page.value = count })
const currentRows = computed(() => categoryRows.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const selection = computed(() => rows.value.flatMap(row => {
  const quantity = quantities.value[row.key]
  return typeof quantity === 'number' && quantity > 0 && Number.isSafeInteger(quantity) && quantity <= row.maximum
    ? [{ row, quantity }] : []
}))
const stones = computed(() => selection.value.reduce((sum, { row, quantity }) => sum + row.price * quantity, 0))
const valid = computed(() => Object.values(quantities.value).filter(q => q !== 0 && q !== '').length === selection.value.length
  && selection.value.length <= props.prices.maxGroups && Number.isSafeInteger(stones.value))
const order = computed<CultivationRecycle>(() => ({ action: 'recycle', stones: stones.value,
  items: selection.value.map(({ row, quantity }) => row.gear ? { instanceId: row.gear.instanceId }
    : { realm: row.realm, item: row.item, grade: row.grade, quantity }) }))
const signature = computed(() => JSON.stringify(order.value))

async function showReview(open: boolean) {
  reviewed.value = open ? signature.value : ''
  await nextTick()
  heading.value?.focus({ preventScroll: true })
}
watch(rows, current => {
  const byKey = new Map(current.map(row => [row.key, row]))
  let changed = false
  for (const [key, quantity] of Object.entries(quantities.value)) {
    const row = byKey.get(key)
    if (!row || (typeof quantity === 'number' && quantity > row.maximum)) {
      changed = changed || !!quantity
      delete quantities.value[key]
    }
  }
  if (changed || (reviewed.value && reviewed.value !== signature.value)) {
    notice.value = '库存或报价已更新，请重新确认。'
    if (reviewed.value) void showReview(false)
  }
})

function submit() {
  if (props.locked) return
  if (!valid.value || !stones.value) {
    notice.value = !stones.value ? '请先填写要回收的数量。'
      : `请检查各组数量。一次最多回收 ${props.prices.maxGroups} 组。`
    return
  }
  notice.value = ''
  if (!reviewed.value) return showReview(true)
  if (reviewed.value !== signature.value) {
    notice.value = '库存或报价已更新，请重新确认。'
    return showReview(false)
  }
  emit('command', order.value)
  emit('back')
}
</script>

<template>
  <form class="pack-recycle" :aria-labelledby="label" @submit.prevent="submit">
    <header class="recycle-head">
      <div>
        <h3 :id="label" ref="heading" tabindex="-1">{{ reviewed ? '确认回收' : '回收旧物' }}</h3>
        <p v-if="!reviewed && category === '装备'">可回收闲置、未刻纹的打造装备。</p>
        <p v-else-if="!reviewed">选择已经跨过的境阶物品。神品丹和刻纹稀有材料保留。</p>
      </div>
      <button type="button" class="recycle-link" @click="reviewed ? showReview(false) : emit('back')">
        {{ reviewed ? '返回修改' : '返回行囊' }}
      </button>
    </header>

    <ul v-if="reviewed" class="recycle-stock recycle-confirm">
      <li v-for="{ row, quantity } in selection" :key="row.key" class="recycle-row">
        <GearIcon v-if="row.gear" :catalog="catalog" :item="row.gear.blueprint" :grade="row.gear.grade" />
        <MaterialIcon v-else-if="row.material" :kind="row.material" :realm="row.realm" :grade="row.grade" />
        <PillIcon v-else :pill="row.item" :grade="row.grade" />
        <span class="recycle-name"><strong>{{ row.name }}</strong><small>{{ row.detail }}</small></span>
        <span>×{{ amount(quantity) }}</span>
        <strong class="recycle-value">+{{ amount(quantity * row.price) }} 灵石</strong>
      </li>
    </ul>
    <template v-else>
      <WorkshopTabs v-if="prices.equipment" v-model="category" :options="categories" label="回收物品分类" class="recycle-categories" />
      <div v-if="categoryRows.length" role="group" :aria-label="category" class="recycle-stock">
        <div v-for="row in currentRows" :key="row.key" class="recycle-row" :class="{ 'recycle-gear': row.gear }">
          <GearIcon v-if="row.gear" :catalog="catalog" :item="row.gear.blueprint" :grade="row.gear.grade" />
          <MaterialIcon v-else-if="row.material" :kind="row.material" :realm="row.realm" :grade="row.grade" />
          <PillIcon v-else :pill="row.item" :grade="row.grade" />
          <label :for="label + '-' + row.key" class="recycle-name">
            <strong>{{ row.name }}</strong><small>{{ row.detail }}<template v-if="!row.gear"> · 持有 {{ amount(row.held) }}</template></small>
          </label>
          <small class="recycle-value">{{ row.gear ? '' : row.material ? '每份' : '每枚' }} {{ amount(row.price) }} 灵石</small>
          <div v-if="row.gear" class="recycle-check">
            <input :id="label + '-' + row.key" v-model="quantities[row.key]" type="checkbox" :true-value="1" :false-value="0"
              :name="row.key" :disabled="locked" @change="notice = ''">
          </div>
          <div v-else class="recycle-quantity">
            <input :id="label + '-' + row.key" v-model.number="quantities[row.key]" :name="row.key" type="number" inputmode="numeric"
              placeholder="0" min="0" :max="row.maximum" step="1" :disabled="locked" @input="notice = ''">
            <button type="button" :aria-label="'选满' + row.detail + row.name" :disabled="locked" @click="quantities[row.key] = row.maximum; notice = ''">选满</button>
          </div>
        </div>
      </div>
      <p v-else class="recycle-empty">{{ category === '装备' ? '行囊里暂无可回收的装备。' : '行囊里暂无可回收的旧物。' }}</p>
      <FpPagination v-if="pageCount > 1" label="回收物品翻页" :page="page" :page-count="pageCount" @change="page = $event" />
    </template>
    <p v-if="notice" role="alert" class="recycle-notice">{{ notice }}</p>
    <footer v-if="rows.length" class="recycle-foot">
      <div role="status" class="recycle-total">
        <MaterialIcon kind="stones" />
        <span><small>已选 {{ selection.length }} 组 · 预计获得</small><strong>{{ amount(stones) }} 灵石</strong></span>
      </div>
      <button type="submit" class="cult-primary" :disabled="locked || !selection.length">
        {{ reviewed ? '确认回收，领取灵石' : '查看回收清单' }}
      </button>
    </footer>
  </form>
</template>

<style scoped>
.pack-recycle { color: var(--cult-reading); }
.recycle-head, .recycle-foot, .recycle-total, .recycle-quantity { display: flex; align-items: center; gap: .65rem; }
.recycle-head, .recycle-foot { justify-content: space-between; flex-wrap: wrap; }
.recycle-head { padding-block-end: .7rem; }
.recycle-head h3 { margin: 0; color: var(--cult-ink); font-family: var(--cult-display); font-size: 1.34rem; }
.recycle-head p, .recycle-empty { margin: .2rem 0 0; font-size: .85rem; }
.recycle-link { color: var(--cult-jade); }
.recycle-stock { list-style: none; margin: 0; padding: 0; border-block-start: 1px solid var(--cult-line); max-height: min(48vh, 25rem); overflow: auto; }
.recycle-row { display: grid; align-items: center; grid-template-columns: 2.8rem minmax(7rem, 1fr) auto auto; gap: .65rem;
  padding: .28rem .5rem; border-block-end: 1px solid var(--cult-line); --pill-size: 2.5rem; --material-size: 2.5rem; --gear-width: 2.5rem; }
.recycle-row:focus-within { background: var(--cult-paper-deep); }
.recycle-categories { margin-block-end: .55rem; }
.recycle-gear .recycle-name { cursor: pointer; padding-block: .3rem; }
.recycle-check { display: grid; place-items: center; inline-size: 2.65rem; min-block-size: 2.65rem; }
.recycle-check input { inline-size: 1.2rem; block-size: 1.2rem; accent-color: var(--cult-jade); }
.recycle-name, .recycle-total span { display: grid; gap: .1rem; }
.recycle-name strong { color: var(--cult-ink); font-family: var(--cult-display); }
.recycle-name small, .recycle-value, .recycle-total small { font-size: .78rem; }
.recycle-value, .recycle-total strong { color: var(--cult-jade); font-variant-numeric: tabular-nums; white-space: nowrap; }
.recycle-quantity { gap: .35rem; }
.recycle-quantity input { box-sizing: border-box; width: 6rem; min-height: 2.25rem; padding: .25rem .4rem; border-radius: .35rem;
  border: 1px solid var(--cult-jade); color: var(--cult-ink); background: var(--cult-paper-elevated); font: inherit; font-size: 1rem; }
.recycle-quantity button { min-height: 2.25rem; padding: .2rem .45rem; color: var(--cult-jade); white-space: nowrap; }
.recycle-foot { margin-block-start: .7rem; padding: .5rem .65rem; background: var(--cult-paper-deep); border-inline-start: 2px solid var(--cult-gilt); }
.recycle-total { --material-size: 2.2rem; }
.recycle-notice { margin-block: .5rem; }
@container (max-width: 33rem) {
  .recycle-row { grid-template-columns: 2.45rem minmax(0, 1fr) auto; gap: .2rem .45rem; }
  .recycle-stock:not(.recycle-confirm) .recycle-value { grid-column: 2; grid-row: 2; }
  .recycle-quantity, .recycle-check { grid-column: 3; grid-row: 1 / span 2; }
  .recycle-quantity input { width: 4.2rem; }
  .recycle-confirm .recycle-value { grid-column: 2 / -1; }
}
@media (pointer: coarse) {
  .recycle-quantity input, .recycle-quantity button, .recycle-foot button, .recycle-link { min-height: 3rem; }
}
</style>
