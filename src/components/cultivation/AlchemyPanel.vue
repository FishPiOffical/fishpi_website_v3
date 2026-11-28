<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import MaterialCost from './MaterialCost.vue'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import { planAlchemyPreparation } from './alchemyPreparation'
import { materialDescription } from './materialDescription'

type Stack = CultivationState['inventory'][number]
type Recipe = CultivationCatalog['pills'][number]
const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean; mode: '丹房' | '行囊'
  refined?: Stack | null; refining?: boolean; stockRealm?: number
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-region': [region: number]; 'show-stock': [realm: number, pill: string, grade: number] }>()
const selected = defineModel<string>('pill', { required: true })
const grade = defineModel<number>('grade', { required: true })
const recipeGroup = useId(), stockGroup = useId()
const cost = ref<InstanceType<typeof MaterialCost> | null>(null)
const room = ref<'furnace' | 'supplies'>('furnace')
const selectedStock = ref('')
function stockKey(stack: Stack) {
  return [stack.realm, stack.pill, stack.grade].join('-')
}
const stack = computed(() => {
  const inventory = props.player.inventory
  return inventory.find(item => stockKey(item) === selectedStock.value)
    ?? inventory.find(item => item.realm === (props.stockRealm ?? props.player.realm) && item.pill === selected.value && item.grade === grade.value)
    ?? inventory[0]
})
watch([() => props.mode, () => props.stockRealm, selected, grade], () => {
  selectedStock.value = ''
  if (props.mode === '丹房') room.value = 'furnace'
})
const recipe = computed(() => props.catalog.pills.find(row => row.id === selected.value))
const guaranteedFoundation = computed(() => props.player.realm === 0 && props.player.trial.guaranteed)
const refinedStock = computed(() => {
  const result = props.refined
  return result && props.player.inventory.find(item => stockKey(item) === stockKey(result) && item.quantity > 0)
})
const refinedDetail = computed(() => {
  const result = props.refined
  if (!result) return ''
  if (result.pill === 'entry' && result.realm === 0) return '用于首次筑基，四种品质的成功率相同。'
  return props.catalog.pills.find(row => row.id === result.pill)?.effectLabels[result.grade] || '本炉实际炼成 ' + result.quantity + ' 枚。'
})
const supplies = computed(() => props.player.materials.find(row => row.realm === props.player.realm))
const region = computed(() => props.catalog.world.regions.find(row => row.id === props.player.realm))
const preparation = computed(() => recipe.value && planAlchemyPreparation(props.catalog, props.player, recipe.value, grade.value))
const chances = computed(() => props.catalog.odds[grade.value] ?? [])
const realmAt = (index: number) => props.catalog.realms.find(row => row.id === index)
function pillName(pill: string, realm: number) {
  return (pill === 'entry' && realmAt(realm)?.entryName) || props.catalog.pills.find(row => row.id === pill)?.name || pill
}
function stockName(item: Stack) {
  return (realmAt(item.realm)?.name ?? item.realm) + '阶 · ' + props.catalog.grades[item.grade] + pillName(item.pill, item.realm)
}
function recipeDetail(item: Recipe) {
  return item.id === 'entry' && guaranteedFoundation.value ? '首次筑基只需一枚筑基丹，下品即可开启。四种品质的成功率相同。' : item.description
}
function qualityDetail(item: Recipe, quality: number) {
  return item.id === 'entry' && guaranteedFoundation.value ? '开启筑基，成功率 ' + props.player.trial.chance + '%' : item.effectLabels[quality]
}
function stock(n: number) { return supplies.value?.catalysts[n] ?? 0 }
function effect(pill: string, grade: number) {
  return props.player.previews.find(row => row.pill === pill && row.grade === grade)
}
function protectionDetail(pill: string, grade: number) {
  const { trial } = props.player
  const option = trial.options.find(o => o.guard === pill && o.grade === grade)
  if (props.player.ascended) return '已飞升。'
  if (!option) return '本关护劫效果暂不可用。'
  if (!option.consumes) return '本关必成，保留这枚丹药。'
  return `本关成功率 ${trial.chance}% → ${option.chance}%，实际增加 ${option.chance - trial.chance} 个百分点。`
}
function inventoryDetail(item: Stack) {
  const definition = props.catalog.pills.find(row => row.id === item.pill)
  if (item.realm !== props.player.realm) return [definition?.effectLabels[item.grade], '适用于' + (realmAt(item.realm)?.name ?? item.realm) + '境'].filter(Boolean).join('。')
  if (['guard', 'violet'].includes(item.pill)) return [definition?.effectLabels[item.grade], protectionDetail(item.pill, item.grade), '在洞府渡劫时选择。'].filter(Boolean).join(' ')
  const preview = effect(item.pill, item.grade)
  return [preview?.detail, !preview?.usable && (preview?.reason || '当前未提供服用条件。')].filter(Boolean).join(' ')
}
function use(pill: string, realm: number, grade: number) { emit('command', { action: 'use', pill, realm, grade }) }
</script>

<template>
  <div v-if="mode === '丹房'" class="alchemy">
    <nav class="cult-tools" aria-label="丹房操作">
      <button type="button" :aria-pressed="room === 'furnace'" @click="room = 'furnace'">炼丹</button>
      <button type="button" :aria-pressed="room === 'supplies'" @click="room = 'supplies'">药材与合成</button>
    </nav>
    <section v-if="room === 'furnace'" class="cult-panel furnace">
      <div class="furnace-scroll">
        <div class="furnace-layout">
          <fieldset class="pill-shelf recipe-shelf">
            <legend>丹方</legend>
            <div class="pill-grid">
              <label v-for="item in catalog.pills" :key="item.id" class="pill-tile" :data-item-name="pillName(item.id, player.realm)">
                <input v-model="selected" :id="item.id === selected ? 'cultivation-recipe' : undefined"
                  type="radio" :name="recipeGroup" :value="item.id" :aria-description="recipeDetail(item)">
                <PillIcon :pill="item.id" />
                <span class="tile-name">{{ pillName(item.id, player.realm) }}</span>
              </label>
            </div>
          </fieldset>
          <section class="kiln" :class="{ 'kiln-active': refining }" aria-labelledby="cultivation-kiln">
            <header class="kiln-head"><h2 id="cultivation-kiln">个人丹炉</h2><span v-if="realmAt(player.realm)">{{ realmAt(player.realm)?.name }}阶</span></header>
            <div class="kiln-hearth"><img src="/images/cultivation/furnace.webp" alt="" width="560" height="560" decoding="async"></div>
            <div class="kiln-yield" :class="{ 'has-yield': refined }" :role="refined ? 'group' : undefined" :aria-label="refined ? '最近一炉' : undefined">
              <div class="yield-status" role="status" aria-atomic="true">
                <div v-if="refined" class="yield-item" tabindex="0" :data-item-name="stockName(refined)" :aria-description="refinedDetail">
                  <PillIcon :pill="refined.pill" :grade="refined.grade" />
                  <div><small>最近一炉</small><strong>{{ stockName(refined) }} ×{{ refined.quantity }}</strong></div>
                </div>
              </div>
              <button v-if="refinedStock" type="button" @click="emit('show-stock', refinedStock.realm, refinedStock.pill, refinedStock.grade)">查看行囊</button>
            </div>
          </section>
          <div v-if="recipe" class="recipe-work">
            <h3>{{ pillName(recipe.id, player.realm) }}</h3>
            <label class="catalyst-pick"><span>投入药引</span>
              <MaterialIcon kind="catalyst" :grade="grade" /><select v-model="grade" aria-label="投入药引"><option v-for="(name, i) in catalog.catalysts" :key="name" :value="i">{{ name }}（持有 {{ stock(i) }}）</option></select>
            </label>
            <h4>成丹概率</h4>
            <div class="quality-strip" role="group" aria-label="本炉成丹概率">
              <div v-for="(chance, i) in chances" :key="i" class="quality-result" tabindex="0"
                :data-item-name="catalog.grades[i] + pillName(recipe.id, player.realm)" :aria-description="qualityDetail(recipe, i)">
                <PillIcon :pill="recipe.id" :grade="i" /><span>{{ catalog.grades[i] }}</span><strong>{{ chance }}%</strong>
              </div>
            </div>
            <small v-if="chances.some(n => n > 0)">每炉一枚，保底{{ catalog.grades[chances.findIndex(n => n > 0)] }}。</small>
            <small v-if="recipe.id === 'entry' && guaranteedFoundation">首次筑基，下品即可开启。</small>
            <MaterialCost ref="cost" compact :catalog="catalog" :player="player" :realm="player.realm" :herb="recipe.herb" :beast="recipe.beast" :fee-units="recipe.feeUnits" :grade="grade" :catalysts="1">
              <details v-if="preparation" class="prep-detail"><summary>查看备料进度</summary>
                <p v-if="preparation.highestQuality !== null">计入可合成的药引，现有材料最高可保底<strong>{{ catalog.grades[preparation.highestQuality] }}</strong>。</p>
                <p v-if="preparation.hours === 0">{{ preparation.steps.length ? '原料已齐，合成所选药引后即可开炉。' : '所选药引已备好，可以直接开炉。' }}</p>
                <p v-else-if="preparation.hours !== null">最多再巡猎 <strong>{{ preparation.hours }} 个有效小时</strong>，就能备齐这一炉。</p>
                <p v-else>仅靠本境巡猎的保底掉落，暂时无法估算备齐时间。</p>
                <template v-if="preparation.hours || preparation.commonNeeded || preparation.steps.length">
                  <p v-if="preparation.commonNeeded">备齐所选药引还需{{ catalog.catalysts[0] }} {{ preparation.commonNeeded }} 份。</p>
                  <ol v-if="preparation.steps.length"><li v-for="step in preparation.steps" :key="step.fromGrade">{{ catalog.catalysts[step.fromGrade] }} → {{ catalog.catalysts[step.fromGrade + 1] }}，合成 {{ step.count }} 次</li></ol>
                  <small v-if="preparation.hours">按本境巡猎每整小时的固定产出估算，灵植、兽材、药引和灵石同时积累。单次离线最多累计 {{ catalog.offlineHours }} 小时。{{ player.hunting ? '' : '历练已暂停，可去大地图选择地点出发。' }}</small>
                </template>
              </details>
              <small v-else-if="supplies">本炉的备料时间暂时无法估算。</small>
            </MaterialCost>
          </div>
        </div>
      </div>
      <footer v-if="recipe" class="refine-action">
        <span v-if="cost && realmAt(player.realm)"><MaterialIcon kind="stones" /> 炉费 {{ cost.fee.toLocaleString('zh-CN') }} <small v-if="!cost.affordable">用料未齐</small></span>
        <button type="button" class="cult-primary" :disabled="refining || locked || !cost?.affordable"
          @click="emit('command', { action: 'refine', realm: player.realm, pill: selected, grade })">{{ refining ? '正在炼制…' : '开炉炼丹' }}</button>
      </footer>
    </section>
    <section v-else class="cult-panel supplies">
      <h2>同阶药材</h2>
      <p v-if="region">{{ region.source }}</p>
      <button v-if="region" type="button" @click="emit('show-region', region.id)">查看{{ region.name }}掉落</button>
      <div v-if="supplies" class="supply-stocks">
        <span tabindex="0" :data-item-name="realmAt(player.realm)?.herbName" :aria-description="materialDescription(catalog, 'herb', player.realm)"><MaterialIcon kind="herb" :realm="player.realm" /> {{ realmAt(player.realm)?.herbName }} × {{ supplies.herb }}</span>
        <span tabindex="0" :data-item-name="realmAt(player.realm)?.beastName" :aria-description="materialDescription(catalog, 'beast', player.realm)"><MaterialIcon kind="beast" :realm="player.realm" /> {{ realmAt(player.realm)?.beastName }} × {{ supplies.beast }}</span>
        <span v-if="supplies.legacyMain" tabindex="0" data-item-name="旧主材" :aria-description="materialDescription(catalog, 'legacy', player.realm)"><MaterialIcon kind="legacy" /> 旧主材 × {{ supplies.legacyMain }}</span>
      </div>
      <ul class="cult-list"><li v-for="(name, i) in catalog.catalysts" :key="name">
        <span tabindex="0" :data-item-name="name" :aria-description="materialDescription(catalog, 'catalyst', player.realm, i)"><MaterialIcon kind="catalyst" :grade="i" /> {{ name }} · {{ stock(i) }} 份</span>
        <button v-if="i + 1 < catalog.catalysts.length" :disabled="locked || stock(i) < catalog.synthesisRatio" @click="emit('command', { action: 'synthesize', realm: player.realm, grade: i })">{{ catalog.synthesisRatio }} 合 1 · {{ catalog.catalysts[i + 1] }}</button>
      </li></ul>
    </section>
  </div>
  <section v-else class="cult-panel pack">
    <header class="pack-head"><h2 id="cultivation-inventory" tabindex="-1">丹药行囊</h2>
      <span class="pack-food" tabindex="0" data-item-name="灵宠兽粮" :aria-description="materialDescription(catalog, 'food', player.realm)"><MaterialIcon kind="food" /> 灵宠兽粮 × <strong>{{ player.food }}</strong></span></header>
    <p v-if="!player.inventory.length">行囊里还没有丹药。可以去丹房选一张丹方开炉。</p>
    <div v-else-if="stack" class="pack-layout">
      <fieldset class="pill-shelf inventory-shelf"><legend>选择丹药</legend>
        <div class="pill-grid">
          <label v-for="item in player.inventory" :key="stockKey(item)" class="pill-tile" :data-item-name="stockName(item)">
            <input type="radio" :name="stockGroup" :value="stockKey(item)" :checked="stockKey(item) === stockKey(stack)"
              :aria-description="inventoryDetail(item)" @change="selectedStock = stockKey(item)">
            <PillIcon :pill="item.pill" :grade="item.grade" />
            <span class="tile-name">{{ pillName(item.pill, item.realm) }}</span>
            <span class="tile-meta">{{ realmAt(item.realm)?.name ?? item.realm }}阶 · {{ catalog.grades[item.grade] }}</span>
            <span class="tile-quantity">×{{ item.quantity }}</span>
          </label>
        </div>
      </fieldset>
      <article class="stock" :id="'cultivation-stock-' + stockKey(stack)" tabindex="-1">
        <PillIcon :pill="stack.pill" :grade="stack.grade" />
        <div><h3>{{ stockName(stack) }}</h3><small>持有 {{ stack.quantity }} 枚</small>
          <p>{{ inventoryDetail(stack) }}</p>
        </div>
        <button v-if="!['guard', 'violet'].includes(stack.pill)" :disabled="locked || stack.quantity <= 0 || stack.realm !== player.realm || !effect(stack.pill, stack.grade)?.usable" @click="use(stack.pill, stack.realm, stack.grade)">{{ stack.pill === 'entry' ? '开启突破' : '服用' }}</button>
      </article>
    </div>
  </section>
</template>
<style scoped>
.alchemy .furnace, .pack { container-type: inline-size; }
.furnace-layout, .pack-layout { display: grid; gap: .85rem; align-items: start; }
.kiln {
  position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; align-self: stretch;
  min-width: 0; border-radius: .6rem; color: #f3eacb; background:
  radial-gradient(ellipse at 49% 65%, #60755b 0, #334c40 39%, transparent 72%),
  linear-gradient(145deg, #203d36, #1e312b 68%, #394735);
}
.kiln-head { position: relative; z-index: 1; display: flex; align-items: baseline; justify-content: space-between; gap: .6rem; padding: .8rem 1rem 0; }
.kiln .kiln-head h2 { margin: 0; color: #fff5d7; font-size: 1.2rem; letter-spacing: .12em; }
.kiln-head span { color: #e1d2a6; font-size: .82rem; }
.kiln-hearth { position: relative; isolation: isolate; display: grid; place-items: center; flex: 1; min-height: 8rem; padding: .65rem; }
.kiln-hearth::before {
  content: ''; position: absolute; inline-size: 79%; aspect-ratio: 1; max-width: 14rem; border: 1px solid #d8c58a44;
  border-radius: 50%; box-shadow: 0 0 0 .4rem #d8c58a0a, inset 0 0 0 .65rem #d8c58a0b; z-index: -1;
}
.kiln-hearth::after { content: ''; position: absolute; width: 70%; height: 17%; bottom: 6%; z-index: -1; background: radial-gradient(ellipse, #110f08a6, transparent 69%); }
.kiln-hearth img { width: min(86%, 13rem); height: auto; aspect-ratio: 1; object-fit: contain; filter: drop-shadow(0 .5rem .45rem #111c1b7a); }
.kiln-active .kiln-hearth { background: radial-gradient(ellipse at 50% 79%, #f3b14d66, transparent 57%); }
.kiln-yield { position: relative; --pill-size: 2.6rem; }
.kiln-yield.has-yield { background: #162822bb; border-top: 1px solid #d8c58a55; padding: .55rem .8rem; }
.yield-item { display: grid; grid-template-columns: auto minmax(0,1fr); align-items: center; gap: .5rem; }
.yield-item:focus-visible { outline: 2px solid #dfd1b0; outline-offset: 2px; }
.kiln-yield small { color: #dfd1b0; font-size: .74rem; margin: 0; }
.kiln-yield strong { font-size: .92rem; }
.kiln-yield button { margin-inline-start: calc(var(--pill-size) + .5rem); padding: .05rem 0; color: #f4e3ad; font-size: .84rem; border: 0; background: transparent; text-decoration: underline; text-underline-offset: .18em; }
.pill-shelf { min-width: 0; margin: 0; padding: 0; border: 0; }
.pill-shelf legend { margin-bottom: .4rem; padding: 0; font-weight: 600; }
.pill-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .35rem; }
.pill-shelf .pill-tile {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .22rem;
  min-width: 0; margin: 0; padding: .45rem .12rem; border: 1px solid var(--cult-line); border-radius: .5rem; background: var(--fp-card);
  text-align: center; color: var(--cult-ink); cursor: pointer; --pill-size: clamp(2.35rem, 4.4vw, 3.2rem);
}
.pill-tile input { position: absolute; inset: 0; box-sizing: border-box; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.pill-tile:hover, .pill-tile:has(:checked) { background: var(--fp-primary-soft); border-color: var(--cult-jade); }
.pill-tile:has(:checked)::after { content: '✓'; position: absolute; pointer-events: none; inset: .12rem .2rem auto auto; font: bold .75rem/1 system-ui; color: var(--cult-jade); }
.pill-tile:has(:focus-visible) { outline: 2px solid var(--cult-jade); outline-offset: 1px; }
.tile-name { font-size: .88rem; line-height: 1.25; overflow-wrap: anywhere; }
.tile-meta, .tile-quantity { font-size: .74rem; color: var(--cult-reading); line-height: 1.2; }
.tile-quantity { font-variant-numeric: tabular-nums; font-weight: 650; }
.inventory-shelf .pill-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 5.7rem), 1fr)); max-block-size: min(42vh, 20rem); overflow: auto; overscroll-behavior: contain; padding: .15rem; }
.inventory-shelf .pill-tile { min-height: 44px; }
.recipe-work { min-width: 0; }
.recipe-work h3 { margin: 0 0 .45rem; font-size: 1.25rem; }
.recipe-work h4 { font-size: .88rem; font-weight: 650; margin: .6rem 0 .2rem; }
.alchemy .catalyst-pick { display: flex; align-items: center; gap: .4rem; margin: 0 0 .45rem; --material-size: 1.8rem; }
.catalyst-pick select { min-width: 0; flex: 1; }
.quality-strip { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: .32rem; }
.quality-result { display: grid; justify-items: center; gap: .12rem; font-size: .8rem; line-height: 1.25; --pill-size: clamp(2.25rem, 4vw, 2.9rem); }
.quality-result:focus-visible { outline: 2px solid var(--cult-jade); border-radius: .25rem; }
.quality-result strong { font-variant-numeric: tabular-nums; }
.refine-action { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: .35rem .9rem; border-top: 1px solid var(--cult-line); margin-top: .6rem; padding-top: .55rem; }
.refine-action > span { display: inline-flex; align-items: center; gap: .24rem; font-size: .85rem; }
.refine-action small { display: inline; }
.refine-action .cult-primary { min-width: 7rem; }
.prep-detail summary { padding-block: .25rem; }
.supply-stocks { display: flex; flex-wrap: wrap; gap: .7rem; padding-block: .55rem; --material-size: 2.3rem; }
.supplies .cult-list { --material-size: 2rem; }
.pack-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .25rem .5rem; padding-bottom: .65rem; margin-bottom: .75rem; border-bottom: 1px solid var(--cult-line); }
.pack-head h2 { margin: 0; }
.pack-food { --material-size: 1.85rem; font-size: .86rem; }
.stock { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: .5rem .85rem; border: 1px solid var(--cult-line); border-radius: .5rem; padding: .8rem; background: var(--fp-surface-subtle); --pill-size: 4rem; }
.stock > div { grid-column: 2; }
.stock h3, .stock p { margin: 0; }
.stock p { line-height: 1.45; font-size: .9rem; }
.stock button { grid-column: 2; justify-self: start; }
.stock:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: 2px; }
@container (min-width: 44rem) {
  .furnace-layout { grid-template-columns: minmax(0, .9fr) minmax(0, 1.04fr) minmax(0, 1.25fr); gap: clamp(.85rem, 1.8cqi, 1.2rem); }
}
@container (min-width: 34rem) and (max-width: 43.999rem) {
  .furnace-layout { grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); }
  .recipe-shelf { grid-column: 1 / -1; }
  .recipe-shelf .pill-grid { grid-template-columns: repeat(9,minmax(0,1fr)); }
  .recipe-shelf .pill-tile { --pill-size: 2.1rem; }
  .recipe-shelf .tile-name { font-size: .76rem; }
}
@container (min-width: 38rem) {
  .pack-layout { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 1.25rem; }
}
@container (max-width: 33.999rem) {
  .furnace-layout { gap: .55rem; }
  .kiln { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .kiln-head { justify-content: start; gap: .5rem; padding: .5rem .75rem; }
  .kiln-hearth { grid-row: 1 / span 2; grid-column: 2; min-height: 0; padding: .15rem .65rem; }
  .kiln-hearth img { width: 3.8rem; }
  .kiln-yield { grid-column: 1; --pill-size: 1.9rem; }
  .kiln-yield.has-yield { padding: .3rem .6rem; }
  .kiln-yield button { min-height: 2rem; }
  .recipe-shelf .pill-grid { grid-template-columns: repeat(5,minmax(0,1fr)); gap: .22rem; }
  .recipe-shelf .pill-tile { --pill-size: 2.15rem; min-height: 44px; padding: .22rem .05rem; }
  .recipe-shelf .tile-name { font-size: .74rem; }
  .quality-result { --pill-size: 2.15rem; }
  .recipe-work details { margin-block: .3rem; }
}
@media (max-width: 700px) {
  .alchemy:has(.furnace) { display: flex; flex-direction: column; min-height: 0; max-height: 100%; }
  .alchemy > .cult-tools { flex: none; }
  .alchemy .furnace { display: flex; flex-direction: column; min-height: 0; margin-bottom: 0; }
  .furnace-scroll { overflow: auto; min-height: 0; overscroll-behavior: contain; }
  .refine-action { flex: none; justify-content: space-between; }
}
@media (max-width: 420px) and (max-height: 740px) {
  .inventory-shelf .pill-grid { max-block-size: 34vh; }
}
@media (forced-colors: active) {
  .pill-tile:has(:checked) { outline: 2px solid Highlight; outline-offset: -2px; }
}
@media (pointer: coarse) {
  .alchemy :deep(button), .alchemy select, .pack :is(button, select) { min-block-size: 44px; }
}
</style>
