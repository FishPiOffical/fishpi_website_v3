<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import FpPagination from '@/components/FpPagination.vue'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import RecyclePanel from './RecyclePanel.vue'
import WorkshopTabs from './WorkshopTabs.vue'
import { inventoryPill, remainingPillQuota } from './inventoryPill'
import { itemHintAttributes } from './itemHint'
import { materialHintSections, reagentKinds, reagentName, type MaterialKind } from './materialDescription'
import { formatCultivationQuantity, realmPercent } from './quantity'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean
  stockRealm?: number; pill?: string; grade?: number; fromKiln?: boolean
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; trial: []; alchemy: []; 'show-region': [region: number] }>()
type Stack = CultivationState['inventory'][number]
type PillInfo = ReturnType<typeof inventoryPill>
type Material = { kind: MaterialKind; name: string; realm: number; quantity: number; grade?: number }
const keyOf = (stack: Stack) => [stack.realm, stack.pill, stack.grade].join('-')
const realmName = (realm: number) => props.catalog.realms.find(r => r.id === realm)?.name ?? '境阶 ' + realm
const filter = ref<number | 'all'>('all')
const remainingQuota = computed(() => remainingPillQuota(props.player))
const realmGroup = useId()
const shelves = ['丹药', '材料'] as const
const shelf = ref<typeof shelves[number]>('丹药')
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
const realmChoices = computed(() => {
  const ids = new Set([props.player.realm, ...props.player.inventory.filter(p => p.quantity > 0).map(p => p.realm),
    ...allMaterials.value.map(m => m.realm)])
  if (filter.value !== 'all') ids.add(filter.value)
  return [{ id: 'all' as const, name: '全部境阶' }, ...[...ids].sort((a, b) => a - b).map(id => ({ id, name: realmName(id) }))]
})
const materials = computed(() => allMaterials.value.filter(row => includesRealm(row.realm)))
const shelfLabels = computed(() => ({ 丹药: '丹药 · ' + pills.value.length + ' 组', 材料: '材料 · ' + materials.value.length + ' 组' }))
const materialRegion = computed(() => props.catalog.world.regions.find(r => r.id === (filter.value === 'all' ? props.player.realm : filter.value)))
const pillPages = computed(() => Math.ceil(pills.value.length / pillsPerPage))
const materialPages = computed(() => Math.ceil(materials.value.length / materialsPerPage))
watch(pillPages, count => { pillPage.value = Math.max(1, Math.min(pillPage.value, count)) })
watch(materialPages, count => { materialPage.value = Math.max(1, Math.min(materialPage.value, count)) })
const visiblePills = computed(() => pills.value.slice((pillPage.value - 1) * pillsPerPage, pillPage.value * pillsPerPage)
  .map(item => {
    const info = inventoryPill(props.catalog, props.player, item)
    const effect = info.benefit || [info.gradeEffect, info.reason].filter(Boolean).join('\n')
    const held = item.quantity >= 1000 ? '持有 ' + item.quantity.toLocaleString('zh-CN') + ' 枚' : ''
    const hint = itemHintAttributes([{ layout: 'item-summary', title: '药效', rows: [
      { text: [info.realmLabel, held].filter(Boolean).join(' · '), label: info.gradeLabel, grade: item.grade }, { text: effect },
    ] }], [effect, held].filter(Boolean).join('\n'))
    return { item, info, key: keyOf(item), hint }
  }))
const visibleMaterials = computed(() => materials.value.slice((materialPage.value - 1) * materialsPerPage, materialPage.value * materialsPerPage))

const picked = ref<{ key: string; preview: PillInfo; fromKiln: boolean }>()
const notice = ref('')
const recycling = ref(false)
const recycleButton = ref<HTMLButtonElement>()
function openRecycling() {
  picked.value = undefined
  notice.value = ''
  recycling.value = true
}
async function closeRecycling() {
  recycling.value = false
  await nextTick()
  recycleButton.value?.focus({ preventScroll: true })
}
watch(shelf, () => { picked.value = undefined; notice.value = '' }, { flush: 'sync' })
const detail = ref<HTMLElement>()
const active = computed(() => {
  const key = picked.value?.key
  return key ? pills.value.find(s => keyOf(s) === key) : undefined
})
const current = computed(() => active.value && inventoryPill(props.catalog, props.player, active.value))
const guard = computed(() => active.value?.pill === 'guard' || active.value?.pill === 'violet')
const trialOpened = computed(() => !props.player.ascended && props.player.trial.opened
  && props.player.threshold > 0 && props.player.xp === props.player.threshold)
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
function pick(stack: Stack, fromKiln = false) {
  notice.value = ''
  picked.value = { key: keyOf(stack), preview: inventoryPill(props.catalog, props.player, stack), fromKiln }
}
async function inspect(stack: Stack) {
  pick(stack, picked.value?.key === keyOf(stack) && picked.value.fromKiln)
  await nextTick()
  detail.value?.focus({ preventScroll: true })
}
// Direct links from the trial or kiln open the specified stack.
watch([() => props.stockRealm, () => props.pill, () => props.grade, () => props.fromKiln], ([realm, pill, grade, fromKiln]) => {
  picked.value = undefined
  notice.value = ''
  if (realm === undefined) return
  recycling.value = false
  shelf.value = '丹药'
  if (fromKiln || !includesRealm(realm)) changeFilter(realm)
  const index = pills.value.findIndex(s => s.realm === realm && s.pill === pill && s.grade === grade)
  const requested = pills.value[index]
  if (!requested) {
    if (!(realm === props.player.realm && pill === 'entry' && trialOpened.value)) notice.value = '这组丹药已不在行囊中。'
    return
  }
  pillPage.value = Math.floor(index / pillsPerPage) + 1
  pick(requested, fromKiln)
}, { immediate: true })
function changeFilter(value: number | 'all') {
  picked.value = undefined
  notice.value = ''
  pillPage.value = materialPage.value = 1
  filter.value = value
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
    <RecyclePanel v-if="recycling && catalog.recycle" :catalog="catalog" :player="player" :prices="catalog.recycle"
      :materials="allMaterials" :locked="locked" @back="closeRecycling" @command="emit('command', $event)" />
    <template v-else>
    <header class="pack-bar">
      <WorkshopTabs v-model="shelf" :options="shelves" :names="shelfLabels" label="行囊分柜" />
      <button v-if="trialOpened" type="button" class="cult-primary" :disabled="locked" @click="emit('trial')">{{ player.trial.readyAt > player.serverNow ? '返回渡劫调息' : '返回渡劫' }}</button>
      <div class="pack-wallet">
        <span tabindex="0" data-item-name="灵石" v-bind="itemHintAttributes(materialHintSections(catalog, 'stones', player.realm, undefined, player.stones))">
          <MaterialIcon kind="stones" />灵石 <b>{{ formatCultivationQuantity(player.stones) }}</b>
        </span>
        <span tabindex="0" data-item-name="灵宠兽粮" v-bind="itemHintAttributes(materialHintSections(catalog, 'food', player.realm, undefined, player.food))">
          <MaterialIcon kind="food" />兽粮 <b>{{ formatCultivationQuantity(player.food) }}</b>
        </span>
        <button v-if="catalog.recycle" ref="recycleButton" type="button" class="pack-recycle-entry" @click="openRecycling">回收旧物</button>
      </div>
    </header>
    <fieldset class="realm-filter">
      <legend>查看境阶</legend>
      <div class="realm-choices">
        <div v-for="realm in realmChoices" :key="realm.id" class="realm-choice">
          <input :id="realmGroup + '-' + realm.id" type="radio" :name="realmGroup" :value="realm.id"
            :checked="filter === realm.id" @change="changeFilter(realm.id)">
          <label :for="realmGroup + '-' + realm.id">{{ realm.name }}<small v-if="realm.id === player.realm">本境</small></label>
        </div>
      </div>
    </fieldset>
    <div class="pack-shelves">
      <section v-if="shelf === '丹药'" role="tabpanel" aria-label="丹药库存" id="cultivation-inventory" tabindex="-1" class="inventory-shelf">
        <p class="pack-quota">
          <strong>{{ realmName(player.realm) }} · 修为丹额度</strong>
          <span>剩余 <b>{{ realmPercent(remainingQuota, player.threshold) }}</b> / 本境上限 {{ realmPercent(player.bonusLimit, player.threshold) }}</span>
          <small v-if="player.ascended">已经飞升，服丹可增加的修为为 0</small>
          <small v-else-if="player.xp >= player.threshold">本境修为已满</small>
          <small v-else-if="remainingQuota === 0">本境额度已用尽</small>
          <small v-else-if="player.threshold - player.xp < remainingQuota">距本境圆满仅差 {{ realmPercent(player.threshold - player.xp, player.threshold) }}</small>
          <small v-else>聚气、聚灵及破障额外修为共用</small>
        </p>
        <div v-if="pills.length" class="pack-pills" data-hint-group>
          <button v-for="{ item, key, info, hint } in visiblePills" :key="key" type="button" :id="'pack-pick-' + key"
            :data-stock-key="key" :data-item-name="info.name" :data-grade="item.grade"
            v-bind="hint" data-dismiss-hint
            :aria-pressed="key === picked?.key" @click="inspect(item)">
            <div class="slot-art">
              <PillIcon :pill="item.pill" :grade="item.grade" />
              <b class="slot-qty">×{{ formatCultivationQuantity(item.quantity) }}</b>
            </div>
            <span class="stock-label"><strong>{{ info.name }}</strong> <small>{{ info.realmLabel }}</small></span>
            <span class="stock-meta">
              <small class="grade-pill" :data-grade="item.grade">{{ info.gradeLabel }}</small>
              <small v-if="item.pill === 'qi' && info.doses !== undefined">可服 {{ info.doses }} 枚</small>
              <small v-if="picked?.fromKiln && picked.key === key" class="kiln-seal">刚出炉</small>
            </span>
          </button>
        </div>
        <p v-else class="pack-empty">{{ filter === 'all' ? '行囊里还没有丹药。' : '这一境阶没有丹药。' }} <button type="button" @click="emit('alchemy')">去丹房</button></p>
        <FpPagination v-if="pillPages > 1" label="丹药翻页" :page="pillPage" :page-count="pillPages" @change="changePillPage" />
      </section>
      <section v-else role="tabpanel" aria-label="材料库存" class="material-shelf">
        <ul v-if="materials.length" class="pack-materials" data-hint-group>
          <li v-for="row in visibleMaterials" :key="[row.realm, row.kind, row.grade].join('-')" tabindex="0"
            :data-item-name="row.name" :data-grade="row.grade" v-bind="itemHintAttributes(materialHintSections(catalog, row.kind, row.realm, row.grade, row.quantity))">
            <MaterialIcon :kind="row.kind" :realm="row.realm" :grade="row.grade" />
            <span><strong>{{ row.name }}</strong><small>{{ realmName(row.realm) }}阶</small></span>
            <b>×{{ formatCultivationQuantity(row.quantity) }}</b>
          </li>
        </ul>
        <p v-else class="pack-empty">{{ filter === 'all' ? '行囊里还没有材料。' : '这一境阶没有材料。' }}</p>
        <FpPagination v-if="materialPages > 1" label="材料翻页" :page="materialPage" :page-count="materialPages" @change="materialPage = $event" />
        <div class="pack-destinations">
          <button v-if="materialRegion" type="button" @click="emit('show-region', materialRegion.id)">查看{{ materialRegion.name }}掉落</button>
          <button type="button" @click="emit('alchemy')">去丹房</button>
        </div>
      </section>
    </div>
    <article v-if="active && current && picked" ref="detail" :id="'cultivation-stock-' + picked.key" class="pack-preview"
      tabindex="-1" aria-labelledby="pack-preview-name" aria-describedby="pack-preview-effect">
      <PillIcon :pill="active.pill" :grade="active.grade" />
      <div class="pack-preview-copy"><h3 id="pack-preview-name">{{ current.fullName }}</h3>
        <p v-if="picked.fromKiln">行囊现存 {{ active.quantity.toLocaleString('zh-CN') }} 枚</p>
        <p v-if="current.doses !== undefined" class="pack-dose-count">{{ active.pill === 'qi' ? '按当前库存和药力，还可服' : '当前可服' }} <b>{{ current.doses }}</b> 枚<small v-if="active.pill === 'spirit'"> · 巡猎时生效，同一时间限一枚</small><small v-if="active.pill === 'barrier'"> · 每境限一枚，升层不占额度</small></p>
        <p id="pack-preview-effect"><strong>{{ guard ? '本关护劫' : '本次服用' }}</strong> {{ current.benefit }} {{ current.reason }}</p>
      </div>
      <div class="pack-actions">
        <button v-if="guard && active.realm === player.realm && current.benefit" type="button" @click="emit('trial')">前往渡劫调息</button>
        <button v-else type="button" class="cult-primary" :disabled="locked || !current.usable" @click="confirmUse">确认服用</button>
        <button type="button" class="pack-dismiss" @click="closeDetail">收起详情</button>
      </div>
    </article>
    <p v-if="notice" role="status">{{ notice }}</p>
    </template>
  </div>
</template>

<style scoped>
.inventory-workspace { container-type: inline-size; color: var(--cult-reading); }
.pack-bar, .pack-wallet, .pack-wallet > span { display: flex; align-items: center; }
.pack-bar { flex-wrap: wrap; justify-content: space-between; gap: .45rem .8rem; padding-block: .1rem .55rem; border-bottom: 1px solid var(--cult-line); }
.realm-filter { min-width: 0; max-width: 100%; margin: .55rem 0; padding: 0; border: 0; }
.realm-choices { display: flex; flex-wrap: wrap; gap: .22rem; }
.realm-choice { position: relative; }
.realm-filter legend, .realm-choice input { position: absolute; width: 1px; height: 1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); }
.realm-choice label { display: flex; align-items: center; gap: .25rem; margin: 0; padding: .36rem .5rem; border-radius: .32rem; color: var(--cult-reading); font-size: .9rem; line-height: 1.4; cursor: pointer; }
.realm-choice label:hover { color: var(--cult-ink); background: var(--fp-surface-subtle); }
.realm-choice input:checked + label { background: #285849; color: #fff6df; box-shadow: inset 0 -2px #bb9e63; font-weight: 650; }
.realm-choice input:focus-visible + label { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.realm-choice label small { margin: 0; padding-inline: .15rem; border: 1px solid currentColor; border-radius: .15rem; font-size: .65rem; font-weight: 400; line-height: 1.3; color: inherit; }
.pack-wallet { gap: .35rem .8rem; flex-wrap: wrap; color: var(--cult-ink); font-size: .86rem; }
.pack-wallet > span { gap: .35rem; --material-size: 1.8rem; }
.pack-recycle-entry { color: var(--cult-jade); }
.pack-wallet b, .pack-shelves b { font-variant-numeric: tabular-nums; }
.pack-bar .pack-wallet > span:hover, .pack-bar .pack-wallet > span:focus-visible { background: var(--fp-primary-soft); }
@media (forced-colors: active) {
  .realm-choice input:checked + label { outline: 1px solid Highlight; outline-offset: -1px; text-decoration: underline; }
}
.pack-shelves { margin-top: .55rem; }
.pack-quota { display: flex; flex-wrap: wrap; align-items: baseline; gap: .15rem .7rem; margin: 0 0 .55rem; padding: .35rem .6rem; border-inline-start: 2px solid var(--cult-gilt); background: var(--cult-paper-deep); color: var(--cult-reading); font-size: .85rem; }
.pack-quota strong { font-family: var(--cult-display); color: var(--cult-ink); }
.pack-quota b, .pack-dose-count b { color: var(--cult-jade); font-variant-numeric: tabular-nums; }
.pack-quota small, .pack-dose-count small { font-size: .78rem; }
.pack-shelves section { min-width: 0; }
.pack-pills { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .55rem; }
.pack-pills button {
  min-width: 0;
  display: grid;
  justify-items: center;
  align-content: start;
  gap: .25rem;
  padding: .58rem .42rem .5rem;
  text-align: center;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 42%, var(--cult-line));
  border-radius: .55rem;
  background: linear-gradient(180deg, var(--cult-paper-elevated), var(--cult-paper-deep));
  --pill-size: clamp(2.85rem, 5.2cqi, 3.6rem);
}
.pack-pills button[aria-pressed=true] {
  background: linear-gradient(180deg, var(--fp-primary-soft), var(--cult-paper-elevated));
  border-color: var(--cult-jade);
  box-shadow: inset 0 0 0 1px var(--cult-jade), 0 3px 10px rgba(24, 51, 43, .1);
}
.slot-art { position: relative; display: grid; place-items: center; }
.slot-qty {
  position: absolute;
  right: -.35rem;
  bottom: -.18rem;
  z-index: 3;
  padding: .05rem .36rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 60%, var(--cult-line));
  background: var(--cult-paper-elevated);
  color: var(--cult-ink);
  font-size: .72rem;
  line-height: 1.25;
  box-shadow: 0 1px 3px rgba(24, 48, 41, .16);
}
.stock-label, .stock-meta { display: flex; align-items: baseline; justify-content: center; flex-wrap: wrap; gap: .12rem .3rem; }
.stock-label small { white-space: nowrap; }
.stock-meta .kiln-seal {
  padding: .04rem .26rem;
  border: 1px solid currentColor;
  border-radius: .15rem;
  color: var(--cult-cinnabar);
  background: var(--cult-cinnabar-soft);
  font-family: var(--cult-display);
}
.grade-pill {
  padding: .04rem .38rem;
  border-radius: 999px;
  border: 1px solid currentColor;
  font-size: .7rem;
  font-weight: 650;
}
.grade-pill[data-grade="0"] { color: var(--grade-0); }
.grade-pill[data-grade="1"] { color: var(--grade-1); }
.grade-pill[data-grade="2"] { color: var(--grade-2); }
.grade-pill[data-grade="3"] { color: var(--grade-3); }
.grade-pill[data-grade="4"] { color: var(--grade-4); }
.pack-pills strong, .pack-materials strong { font: 650 .92rem/1.3 var(--cult-display); color: var(--cult-ink); overflow-wrap: anywhere; }
.pack-pills small, .pack-materials small { margin: 0; font-size: .75rem; line-height: 1.3; color: var(--cult-reading); }
.pack-materials { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 12.5rem), 1fr)); gap: .45rem; }
.pack-materials li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  column-gap: .5rem;
  align-items: center;
  padding: .48rem .58rem;
  border-radius: .48rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 36%, var(--cult-line));
  background: var(--cult-paper-elevated);
  --material-size: 2.2rem;
}
.pack-materials li > span { display: grid; min-width: 0; }
.pack-materials li b { font-size: .84rem; line-height: 1.25; color: var(--cult-ink); overflow-wrap: anywhere; }
.inventory-workspace :deep(.fp-pagination) { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .35rem; margin: .55rem 0 0; }
.inventory-workspace :deep(.fp-pagination button) { padding: .22rem .48rem; min-height: 0; font-size: .82rem; }
.inventory-workspace :deep(.page-label) { font-size: .78rem; }
.pack-empty { border-block: 1px solid var(--cult-line); padding: 1rem .2rem; }
.pack-empty button, .pack-actions .pack-dismiss { padding: .25rem; background: transparent; border: 0; text-decoration: underline; text-underline-offset: .18em; }
.pack-preview {
  margin-top: .85rem;
  padding: .8rem .95rem;
  background: linear-gradient(180deg, var(--fp-primary-soft), var(--cult-paper-elevated));
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-jade));
  border-inline-start: 4px solid var(--cult-jade);
  border-radius: .55rem;
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
  display: flex;
  align-items: center;
  gap: .75rem;
  --pill-size: 3.7rem;
}
.pack-preview-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pack-preview h3 { margin: 0; font: 650 1.08rem/1.4 var(--cult-display); color: var(--cult-ink); }
.pack-preview p { margin: .2rem 0 0; font-size: .9rem; line-height: 1.5; }
.pack-preview:focus-visible { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.pack-actions { display: grid; justify-items: center; flex: none; gap: .2rem; }
.pack-actions .pack-dismiss { color: var(--cult-reading); font-size: .8rem; }
.pack-destinations { display: flex; flex-wrap: wrap; gap: .65rem; margin-top: .7rem; }
.pack-destinations button { padding: .3rem .55rem; font-size: .85rem; }
@container (max-width: 45rem) {
  .pack-pills { grid-template-columns: repeat(3, minmax(0,1fr)); }
  .pack-materials { gap: .18rem; }
  .pack-materials li { --material-size: 1.65rem; }
}
@container (max-width: 34rem) {
  .pack-pills { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .pack-preview { flex-wrap: wrap; }
}
</style>
