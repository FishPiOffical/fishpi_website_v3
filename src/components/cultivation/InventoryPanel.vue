<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import FpPagination from '@/components/FpPagination.vue'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import { cultivationPillSections, inventoryPill } from './inventoryPill'
import { itemHintAttributes } from './itemHint'
import { materialHintSections, reagentKinds, reagentName, type MaterialKind } from './materialDescription'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean
  stockRealm?: number; pill?: string; grade?: number
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; trial: []; alchemy: [] }>()
type Stack = CultivationState['inventory'][number]
type PillInfo = ReturnType<typeof inventoryPill>
type Material = { kind: MaterialKind; name: string; realm: number; quantity: number; grade?: number }
const keyOf = (stack: Stack) => [stack.realm, stack.pill, stack.grade].join('-')
const realmName = (realm: number) => props.catalog.realms.find(r => r.id === realm)?.name ?? '境阶 ' + realm
const qualityName = (grade: number) => props.catalog.grades[grade] ?? '品质 ' + grade
const filter = ref<number | 'all'>('all')
const pillPage = ref(1), materialPage = ref(1)
const pillsPerPage = 8, materialsPerPage = 6
const includesRealm = (realm: number) => filter.value === 'all' || realm === filter.value
function realmOrder(a: number, b: number) {
  if (a === b) return 0
  return a === props.player.realm ? -1 : b === props.player.realm ? 1 : b - a
}
const pills = computed(() => {
  const order = new Map(props.catalog.pills.map((p, i) => [p.id, i]))
  return props.player.inventory.filter(s => s.quantity > 0 && includesRealm(s.realm))
    .sort((a, b) => realmOrder(a.realm, b.realm) || (order.get(a.pill) ?? order.size) - (order.get(b.pill) ?? order.size)
      || a.pill.localeCompare(b.pill) || a.grade - b.grade)
})
const allMaterials = computed(() => {
  const rows: Material[] = []
  for (const stock of props.player.materials) {
    const r = props.catalog.realms.find(r => r.id === stock.realm)
    if (stock.herb > 0) rows.push({ kind: 'herb', realm: stock.realm, name: r?.herbName || '灵植', quantity: stock.herb })
    if (stock.beast > 0) rows.push({ kind: 'beast', realm: stock.realm, name: r?.beastName || '兽材', quantity: stock.beast })
    for (const kind of reagentKinds) {
      const quantity = stock.reagents?.[kind] ?? 0
      if (quantity > 0) rows.push({ kind, realm: stock.realm, name: reagentName(props.catalog, stock.realm, kind), quantity })
    }
    stock.catalysts.forEach((quantity, grade) => {
      if (quantity > 0) rows.push({ kind: 'catalyst', realm: stock.realm, grade, quantity, name: props.catalog.catalysts[grade] || '药引 ' + grade })
    })
    if (stock.legacyMain > 0) rows.push({ kind: 'legacy', realm: stock.realm, name: '旧主材', quantity: stock.legacyMain })
  }
  return rows.sort((a, b) => realmOrder(a.realm, b.realm))
})
const realms = computed(() => [...new Set([props.player.realm, ...props.player.inventory.filter(p => p.quantity > 0).map(p => p.realm),
  ...allMaterials.value.map(m => m.realm), ...(filter.value === 'all' ? [] : [filter.value])])].sort((a, b) => a - b))
const materials = computed(() => allMaterials.value.filter(row => includesRealm(row.realm)))
const pillPages = computed(() => Math.ceil(pills.value.length / pillsPerPage))
const materialPages = computed(() => Math.ceil(materials.value.length / materialsPerPage))
watch(pillPages, count => { pillPage.value = Math.max(1, Math.min(pillPage.value, count)) })
watch(materialPages, count => { materialPage.value = Math.max(1, Math.min(materialPage.value, count)) })
const visiblePills = computed(() => pills.value.slice((pillPage.value - 1) * pillsPerPage, pillPage.value * pillsPerPage)
  .map(item => {
    const info = inventoryPill(props.catalog, props.player, item)
    const sections = cultivationPillSections(props.catalog, item.pill, item.realm, item.grade)
    if (info.benefit) sections.push({ title: '本次药效', rows: [{ text: info.benefit }] })
    if (info.reason) sections.push({ title: info.benefit ? '服用方式' : '当前状态', rows: [{ text: info.reason }] })
    return { item, info, key: keyOf(item), hint: itemHintAttributes(sections) }
  }))
const visibleMaterials = computed(() => materials.value.slice((materialPage.value - 1) * materialsPerPage, materialPage.value * materialsPerPage))

const picked = ref<{ key: string; preview: PillInfo }>()
const notice = ref('')
const detail = ref<HTMLElement>()
const active = computed(() => {
  const key = picked.value?.key
  return key ? pills.value.find(s => keyOf(s) === key) : undefined
})
const current = computed(() => active.value && inventoryPill(props.catalog, props.player, active.value))
const guard = computed(() => active.value?.pill === 'guard' || active.value?.pill === 'violet')
function stillMatches(info: PillInfo, previous: PillInfo) {
  return info.usable === previous.usable && info.actual === previous.actual && info.benefit === previous.benefit && info.reason === previous.reason
}
watch(current, info => {
  if (!picked.value) return
  if (!info || !stillMatches(info, picked.value.preview)) {
    notice.value = info ? '药效或服用条件已变化，请重新选择丹药查看。' : '这组丹药已不在行囊中。'
    picked.value = undefined
  }
})
function pick(stack: Stack) {
  notice.value = ''
  picked.value = { key: keyOf(stack), preview: inventoryPill(props.catalog, props.player, stack) }
}
async function inspect(stack: Stack) {
  pick(stack)
  await nextTick()
  detail.value?.focus({ preventScroll: true })
}
// Direct links from the trial or kiln open the specified stack.
watch([() => props.stockRealm, () => props.pill, () => props.grade], ([realm, pill, grade]) => {
  if (realm === undefined) return
  const index = pills.value.findIndex(s => s.realm === realm && s.pill === pill && s.grade === grade)
  const requested = pills.value[index]
  if (!requested) { picked.value = undefined; notice.value = '这组丹药已不在行囊中。'; return }
  pillPage.value = Math.floor(index / pillsPerPage) + 1
  pick(requested)
}, { immediate: true })
function changeFilter(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  picked.value = undefined
  notice.value = ''
  pillPage.value = materialPage.value = 1
  filter.value = value === 'all' ? 'all' : Number(value)
}
function changePillPage(page: number) {
  picked.value = undefined
  notice.value = ''
  pillPage.value = page
}
async function closeDetail() {
  const key = picked.value?.key
  const trigger = document.getElementById('pack-pick-' + key)
  const heading = document.getElementById('cultivation-inventory')
  picked.value = undefined
  await nextTick()
  const target = trigger?.isConnected ? trigger : heading
  if (target?.isConnected) target.focus({ preventScroll: true })
}
function confirmUse() {
  const stack = active.value, info = current.value
  if (props.locked || !stack || !info?.usable || !picked.value || !stillMatches(info, picked.value.preview)) return
  void closeDetail()
  emit('command', { action: 'use', realm: stack.realm, pill: stack.pill, grade: stack.grade })
}
</script>

<template>
  <div class="inventory-workspace">
    <header class="pack-bar">
      <label>查看境阶
        <select name="realm" :value="filter" @change="changeFilter"><option value="all">全部境阶</option>
          <option v-for="r in realms" :key="r" :value="r">{{ realmName(r) }}</option>
        </select>
      </label>
      <div class="pack-wallet">
        <span tabindex="0" data-item-name="灵石" v-bind="itemHintAttributes(materialHintSections(catalog, 'stones', player.realm, undefined, player.stones))">
          <MaterialIcon kind="stones" />灵石 <b>{{ player.stones.toLocaleString('zh-CN') }}</b>
        </span>
        <span tabindex="0" data-item-name="灵宠兽粮" v-bind="itemHintAttributes(materialHintSections(catalog, 'food', player.realm, undefined, player.food))">
          <MaterialIcon kind="food" />兽粮 <b>{{ player.food.toLocaleString('zh-CN') }}</b>
        </span>
      </div>
    </header>
    <div class="pack-shelves">
      <section aria-label="丹药库存" class="inventory-shelf">
        <header><h2 id="cultivation-inventory" tabindex="-1">丹药</h2><small>{{ pills.length }} 组</small></header>
        <div v-if="pills.length" class="pack-pills" data-hint-group>
          <button v-for="{ item, key, info, hint } in visiblePills" :key="key" type="button" :id="'pack-pick-' + key"
            :data-stock-key="key" :data-item-name="info.fullName"
            v-bind="hint" data-dismiss-hint
            :aria-pressed="key === picked?.key" @click="inspect(item)">
            <span class="pill-figure"><PillIcon :pill="item.pill" :grade="item.grade" /></span>
            <b class="stock-count">×{{ item.quantity.toLocaleString('zh-CN') }}</b>
            <strong>{{ info.name }}</strong><small>{{ realmName(item.realm) }} · {{ qualityName(item.grade) }}</small>
          </button>
        </div>
        <p v-else class="pack-empty">{{ filter === 'all' ? '行囊里还没有丹药。' : '这一境阶没有丹药。' }} <button type="button" @click="emit('alchemy')">去丹房</button></p>
        <FpPagination v-if="pillPages > 1" label="丹药翻页" :page="pillPage" :page-count="pillPages" @change="changePillPage" />
      </section>
      <section aria-label="材料库存" class="material-shelf">
        <header><h2>材料</h2><small>{{ materials.length }} 组</small></header>
        <ul v-if="materials.length" class="pack-materials" data-hint-group>
          <li v-for="row in visibleMaterials" :key="[row.realm, row.kind, row.grade].join('-')" tabindex="0"
            :data-item-name="row.name" v-bind="itemHintAttributes(materialHintSections(catalog, row.kind, row.realm, row.grade, row.quantity))">
            <MaterialIcon :kind="row.kind" :realm="row.realm" :grade="row.grade" />
            <span><strong>{{ row.name }}</strong><small>{{ realmName(row.realm) }}阶</small></span>
            <b>×{{ row.quantity.toLocaleString('zh-CN') }}</b>
          </li>
        </ul>
        <p v-else class="pack-empty">{{ filter === 'all' ? '行囊里还没有材料。' : '这一境阶没有材料。' }}</p>
        <FpPagination v-if="materialPages > 1" label="材料翻页" :page="materialPage" :page-count="materialPages" @change="materialPage = $event" />
      </section>
    </div>
    <article v-if="active && current && picked" ref="detail" :id="'cultivation-stock-' + picked.key" class="pack-preview"
      tabindex="-1" aria-labelledby="pack-preview-name" aria-describedby="pack-preview-effect">
      <PillIcon :pill="active.pill" :grade="active.grade" />
      <div class="pack-preview-copy"><h3 id="pack-preview-name">{{ current.fullName }}</h3>
        <p id="pack-preview-effect"><strong>{{ guard ? '本关护劫' : '本次服用' }}</strong> {{ current.benefit }} {{ current.reason }}</p>
      </div>
      <div class="pack-actions">
        <button v-if="guard && active.realm === player.realm && current.benefit" type="button" @click="emit('trial')">前往渡劫调息</button>
        <button v-else type="button" class="cult-primary" :disabled="locked || !current.usable" @click="confirmUse">确认服用</button>
        <button type="button" class="pack-dismiss" @click="closeDetail">收起详情</button>
      </div>
    </article>
    <p v-if="notice" role="status">{{ notice }}</p>
  </div>
</template>

<style scoped>
.inventory-workspace { container-type: inline-size; color: var(--cult-reading); }
.pack-bar, .pack-wallet, .pack-wallet > span, .pack-bar label, .pack-shelves section > header { display: flex; align-items: center; }
.pack-bar { flex-wrap: wrap; justify-content: space-between; gap: .4rem 1rem; padding: .6rem .85rem; border-radius: .45rem; background: #27473c; color: #fbf5df; }
.pack-bar label { gap: .55rem; margin: 0; font-size: .9rem; }
.pack-bar select { padding: .28rem .45rem; }
.pack-wallet { gap: .65rem 1.1rem; flex-wrap: wrap; }
.pack-wallet > span { gap: .35rem; --material-size: 1.8rem; }
.pack-wallet b, .pack-shelves b { font-variant-numeric: tabular-nums; }
.pack-bar .pack-wallet > span:hover, .pack-bar .pack-wallet > span:focus-visible { color: #fbf5df; background: #3f6254; outline-color: #ecdca8; }
.pack-shelves { display: grid; grid-template-columns: 1.15fr 1fr; align-items: start; gap: clamp(.8rem, 2.5cqi, 1.65rem); margin-top: .8rem; }
.pack-shelves section { min-width: 0; }
.pack-shelves section > header { justify-content: space-between; margin-bottom: .5rem; }
.pack-shelves h2 { margin: 0; font: 650 1.17rem/1.45 var(--cult-display); color: var(--cult-ink); }
.pack-shelves header small { margin: 0; }
.material-shelf { padding-inline-start: clamp(.65rem, 1.7cqi, 1.15rem); border-inline-start: 1px solid var(--cult-line); }
.pack-pills { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .38rem; }
.pack-pills button { position: relative; min-width: 0; display: grid; justify-items: center; align-content: start; gap: .18rem; padding: .3rem .1rem .4rem; border-color: var(--cult-line); background: var(--fp-surface-subtle); }
.pack-pills button[aria-pressed=true] { background: var(--fp-primary-soft); border-color: var(--cult-jade); box-shadow: inset 0 0 0 1px var(--cult-jade); }
.pill-figure { display: grid; place-items: center; --pill-size: clamp(2.65rem, 6.75cqi, 4rem); min-height: var(--pill-size); }
.pack-pills strong, .pack-materials strong { font: 650 .94rem/1.3 var(--cult-display); color: var(--cult-ink); overflow-wrap: anywhere; }
.pack-pills small, .pack-materials small { margin: 0; font-size: .76rem; line-height: 1.3; color: var(--cult-reading); }
.pack-pills .stock-count { justify-self: end; padding-inline: .25rem; margin-top: -.65rem; z-index: 1; max-width: 100%; overflow-wrap: anywhere; font-size: .76rem; line-height: 1.15; color: var(--cult-ink); background: var(--cult-paper); border-radius: .25rem; }
.pack-materials { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .25rem .55rem; }
.pack-materials li { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: .35rem; align-items: center; padding: .25rem .15rem; border-bottom: 1px solid var(--cult-line); --material-size: 2.05rem; }
.pack-materials li > img { grid-row: 1 / 3; }
.pack-materials li > span, .pack-materials li > b { grid-column: 2; }
.pack-materials li b { font-size: .81rem; line-height: 1.25; overflow-wrap: anywhere; }
.inventory-workspace :deep(.fp-pagination) { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .35rem; margin: .45rem 0 0; }
.inventory-workspace :deep(.fp-pagination button) { padding: .22rem .42rem; min-height: 0; font-size: .82rem; }
.inventory-workspace :deep(.page-label) { font-size: .78rem; }
.pack-empty { border-block: 1px solid var(--cult-line); padding: 1rem .2rem; }
.pack-empty button, .pack-actions .pack-dismiss { padding: .25rem; background: transparent; border: 0; text-decoration: underline; text-underline-offset: .18em; }
.pack-preview { margin-top: .82rem; padding: .7rem .85rem; background: var(--fp-primary-soft); border-inline-start: 3px solid var(--cult-jade); border-radius: .35rem; display: flex; align-items: center; gap: .7rem; --pill-size: 3.5rem; }
.pack-preview-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pack-preview h3 { margin: 0; font: 650 1.08rem/1.4 var(--cult-display); color: var(--cult-ink); }
.pack-preview p { margin: .2rem 0 0; font-size: .9rem; line-height: 1.5; }
.pack-preview:focus-visible { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.pack-actions { display: grid; justify-items: center; flex: none; gap: .2rem; }
.pack-actions .pack-dismiss { color: var(--cult-reading); font-size: .8rem; }
@container (max-width: 45rem) {
  .pack-shelves { grid-template-columns: 1.15fr 1fr; gap: .65rem; }
  .pack-materials { gap: .18rem; }
  .pack-materials li { --material-size: 1.65rem; }
}
@container (max-width: 34rem) {
  .pack-shelves { grid-template-columns: minmax(0,1fr); }
  .material-shelf { border: 0; padding: 0; }
  .pack-preview { flex-wrap: wrap; }
}
</style>
