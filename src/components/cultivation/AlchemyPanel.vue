<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import AlchemyKiln from './AlchemyKiln.vue'
import MaterialCost from './MaterialCost.vue'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import { cultivationPillSections, cultivationPillName, inventoryPillName } from './inventoryPill'
import { itemHintAttributes } from './itemHint'
import { materialHintSections, reagentKinds, type KilnRecipe, type MaterialKind } from './materialDescription'
import { formatCultivationQuantity } from './quantity'

type Stack = CultivationState['inventory'][number]
const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean
  refined?: Stack | null; refining?: boolean
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; artifact: []; 'show-region': [choice: KilnRecipe]; 'show-stock': [realm: number, pill: string, grade: number] }>()
const selected = defineModel<string>('pill', { required: true })
const grade = defineModel<number>('grade', { required: true })
watch(grade, value => { if (!props.catalog.catalysts[value]) grade.value = 0 }, { immediate: true })
const recipeGroup = useId()
const cost = ref<InstanceType<typeof MaterialCost> | null>(null)
const room = ref<'furnace' | 'catalysts' | 'materials'>('furnace')
const recipe = computed(() => props.catalog.pills.find(row => row.id === selected.value))
const pillFamilies = [
  { name: '修为', ids: ['qi', 'spirit', 'barrier'] },
  { name: '渡劫', ids: ['entry', 'guard', 'violet', 'recovery'] },
  { name: '历练', ids: ['heal', 'treasure', 'mend', 'ward', 'forage'] },
]
const familyOf = (id: string) => pillFamilies.find(f => f.ids.includes(id))?.name ?? '其他'
const families = computed(() => [...new Set(props.catalog.pills.map(row => familyOf(row.id)))])
const activeFamily = computed(() => recipe.value ? familyOf(recipe.value.id) : families.value[0])
const shownRecipes = computed(() => props.catalog.pills.filter(row => familyOf(row.id) === activeFamily.value))
function chooseFamily(name: string) {
  if (name === activeFamily.value) return
  const first = props.catalog.pills.find(row => familyOf(row.id) === name)
  if (first) selected.value = first.id
}
const formulaId = defineModel<string>('formula', { default: '' })
const variant = computed(() => recipe.value?.variants?.find(row => row.id === formulaId.value))
const formula = computed(() => variant.value ?? recipe.value)
watch([selected, () => props.player.realm], () => { formulaId.value = '' }, { flush: 'sync' })
watch(variant, current => { if (!current) formulaId.value = '' })
const guaranteedFoundation = computed(() => props.player.realm === 0 && props.player.trial.guaranteed)
const refinedStock = computed(() => {
  const result = props.refined
  return result && props.player.inventory.find(item => item.realm === result.realm && item.pill === result.pill && item.grade === result.grade && item.quantity > 0)
})
const supplies = computed(() => props.player.materials.find(row => row.realm === props.player.realm))
const region = computed(() => props.catalog.world.regions.find(row => row.id === props.player.realm))
const chances = computed(() => props.catalog.odds[grade.value] ?? [])
const realmAt = (index: number) => props.catalog.realms.find(row => row.id === index)
const pillName = (pill: string, realm: number) => cultivationPillName(props.catalog, pill, realm)
const stockName = (item: Stack) => inventoryPillName(props.catalog, item)
function pillHint(pill: string, realm: number, grade?: number) {
  return itemHintAttributes(cultivationPillSections(props.catalog, pill, realm, grade))
}
function stock(n: number) { return supplies.value?.catalysts[n] ?? 0 }
function supplyHint(kind: MaterialKind, held?: number, grade?: number) {
  return itemHintAttributes(materialHintSections(props.catalog, kind, props.player.realm, grade, held))
}
const choice = computed<KilnRecipe | undefined>(() => {
  if (!recipe.value || (formulaId.value && !variant.value) || !props.catalog.catalysts[grade.value]) return
  return { realm: props.player.realm, pill: recipe.value.id, grade: grade.value, ...(variant.value ? { recipe: variant.value.id } : {}) }
})
function refine() {
  if (props.locked || props.refining || !cost.value?.affordable || !choice.value) return
  emit('command', { action: 'refine', ...choice.value })
}
</script>

<template>
  <div class="alchemy">
    <nav class="cult-tools" aria-label="丹房操作">
      <button type="button" :aria-pressed="room === 'furnace'" @click="room = 'furnace'">丹炉</button>
      <button type="button" :aria-pressed="room === 'catalysts'" @click="room = 'catalysts'">合成药引</button>
      <button type="button" :aria-pressed="room === 'materials'" @click="room = 'materials'">查看药材</button>
      <button v-if="catalog.artifacts && player.artifacts" type="button" class="bottle-link" @click="emit('artifact')">丹瓶点化 ›</button>
    </nav>
    <section v-if="room === 'furnace'" class="cult-panel furnace">
      <div class="furnace-scroll">
        <div class="furnace-layout">
          <fieldset class="pill-shelf recipe-shelf">
            <legend>丹方</legend>
            <div v-if="families.length > 1" role="group" aria-label="丹方用途" class="recipe-families">
              <button v-for="family in families" :key="family" type="button" :aria-pressed="family === activeFamily"
                @click="chooseFamily(family)">{{ family }}</button>
            </div>
            <div class="pill-grid">
              <label v-for="item in shownRecipes" :key="item.id" class="pill-tile" :data-item-name="pillName(item.id, player.realm)">
                <input v-model="selected"
                  type="radio" :name="recipeGroup" :value="item.id" v-bind="pillHint(item.id, player.realm)">
                <PillIcon :pill="item.id" />
                <span class="tile-name">{{ pillName(item.id, player.realm) }}</span>
              </label>
            </div>
          </fieldset>
          <section class="kiln" aria-labelledby="cultivation-kiln">
            <header class="kiln-head"><h2 id="cultivation-kiln">个人丹炉</h2><span v-if="realmAt(player.realm)">{{ realmAt(player.realm)?.name }}阶</span></header>
            <div class="kiln-hearth"><AlchemyKiln :refining="refining" :refined="refined" /></div>
            <div class="kiln-yield" :class="{ 'has-yield': refined }" :role="refined ? 'group' : undefined" :aria-label="refined ? '最近一炉' : undefined">
              <div class="yield-status" role="status" aria-atomic="true">
                <div v-if="refined" class="yield-item" tabindex="0" :data-item-name="stockName(refined)"
                  v-bind="pillHint(refined.pill, refined.realm, refined.grade)">
                  <PillIcon :pill="refined.pill" :grade="refined.grade" />
                  <div><small>最近一炉</small><strong>{{ stockName(refined) }} ×{{ refined.quantity }}</strong></div>
                </div>
              </div>
              <button v-if="refinedStock" type="button" :disabled="locked" @click="emit('show-stock', refinedStock.realm, refinedStock.pill, refinedStock.grade)">查看行囊</button>
            </div>
          </section>
          <div v-if="recipe && formula" class="recipe-work" data-hint-group="beside">
            <h3 id="cultivation-kiln-recipe" tabindex="-1">{{ pillName(recipe.id, player.realm) }}</h3>
            <label v-if="recipe.variants?.length" class="formula-pick"><span>配方</span>
              <select v-model="formulaId" aria-label="选择配方"><option value="">原方</option><option v-for="v in recipe.variants" :key="v.id" :value="v.id">{{ v.name }}</option></select>
            </label>
            <label class="catalyst-pick"><span>投入药引</span>
              <MaterialIcon kind="catalyst" :grade="grade" /><select v-model="grade" aria-label="投入药引"><option v-for="(name, i) in catalog.catalysts" :key="name" :value="i">{{ name }}（持有 {{ stock(i) }}）</option></select>
            </label>
            <div class="catalyst-slots" role="group" aria-label="快捷选择药引">
              <button v-for="(name, i) in catalog.catalysts" :key="name" type="button" :aria-pressed="grade === i"
                :class="{ empty: stock(i) === 0 }" @click="grade = i">
                <MaterialIcon kind="catalyst" :grade="i" />
                <span>{{ name.replace('药引', '') }}</span>
                <b>×{{ formatCultivationQuantity(stock(i)) }}</b>
              </button>
            </div>
            <h4>成丹概率</h4>
            <div class="quality-strip" role="group" aria-label="本炉成丹概率" data-hint-group="beside">
              <div v-for="(chance, i) in chances" :key="i" class="quality-result" tabindex="0"
                :class="{ zero: chance === 0 }"
                :data-item-name="catalog.grades[i] + pillName(recipe.id, player.realm)" v-bind="pillHint(recipe.id, player.realm, i)">
                <PillIcon :pill="recipe.id" :grade="i" /><span>{{ catalog.grades[i] }}</span><strong>{{ chance }}%</strong>
                <span class="quality-bar" aria-hidden="true"><i :style="{ width: chance + '%' }"></i></span>
              </div>
            </div>
            <small v-if="chances.some(n => n > 0)">每炉一枚，保底{{ catalog.grades[chances.findIndex(n => n > 0)] }}。</small>
            <small v-if="recipe.id === 'entry' && guaranteedFoundation">首次筑基，下品即可开启。</small>
            <MaterialCost ref="cost" compact :catalog="catalog" :player="player" :realm="player.realm"
              :herb="formula.herb" :beast="formula.beast" :fee-units="formula.feeUnits" :reagents="formula.reagents" :grade="grade" :catalysts="1" />
          </div>
        </div>
      </div>
      <footer v-if="recipe" class="refine-action">
        <span v-if="cost && realmAt(player.realm)"><MaterialIcon kind="stones" /> 炉费 {{ cost.fee.toLocaleString('zh-CN') }} <small v-if="!cost.affordable">用料未齐</small></span>
        <button type="button" class="cult-primary" :disabled="refining || locked || !cost?.affordable"
          @click="refine">{{ refining ? '正在炼制…' : '开炉炼丹' }}</button>
        <button v-if="cost && !cost.affordable && choice && region" type="button" @click="emit('show-region', choice)">去{{ region.name }}备料</button>
      </footer>
    </section>
    <section v-else-if="room === 'materials'" class="cult-panel supplies">
      <div class="supplies-head">
        <div>
          <h2>同阶药材</h2>
          <p v-if="region">{{ region.source }}</p>
        </div>
        <button v-if="region && choice" type="button" @click="emit('show-region', choice)">查看{{ region.name }}掉落</button>
      </div>
      <div v-if="supplies" class="supply-stocks">
        <span class="supply-card" tabindex="0" :data-item-name="realmAt(player.realm)?.herbName" v-bind="supplyHint('herb', supplies.herb)"><MaterialIcon kind="herb" :realm="player.realm" /><div><small>{{ realmAt(player.realm)?.herbName }}</small><b>×{{ formatCultivationQuantity(supplies.herb) }}</b></div></span>
        <span class="supply-card" tabindex="0" :data-item-name="realmAt(player.realm)?.beastName" v-bind="supplyHint('beast', supplies.beast)"><MaterialIcon kind="beast" :realm="player.realm" /><div><small>{{ realmAt(player.realm)?.beastName }}</small><b>×{{ formatCultivationQuantity(supplies.beast) }}</b></div></span>
        <template v-for="kind in reagentKinds" :key="kind"><span v-if="realmAt(player.realm)?.reagents?.[kind] && supplies.reagents" class="supply-card" tabindex="0"
          :data-item-name="realmAt(player.realm)?.reagents?.[kind]" v-bind="supplyHint(kind, supplies.reagents[kind] ?? 0)">
          <MaterialIcon :kind="kind" :realm="player.realm" /><div><small>{{ realmAt(player.realm)?.reagents?.[kind] }}</small><b>×{{ formatCultivationQuantity(supplies.reagents[kind] ?? 0) }}</b></div></span></template>
        <span v-if="supplies.legacyMain" class="supply-card" tabindex="0" data-item-name="旧主材" v-bind="supplyHint('legacy', supplies.legacyMain)"><MaterialIcon kind="legacy" /><div><small>旧主材</small><b>×{{ formatCultivationQuantity(supplies.legacyMain) }}</b></div></span>
      </div>
    </section>
    <section v-else class="cult-panel supplies">
      <h2>同阶药引</h2>
      <ul class="catalyst-synth-grid"><li v-for="(name, i) in catalog.catalysts" :key="name">
        <span class="synth-item" tabindex="0" :data-item-name="name" v-bind="supplyHint('catalyst', supplies?.catalysts[i], i)">
          <MaterialIcon kind="catalyst" :grade="i" />
          <div><strong>{{ name }}</strong><small>持有 {{ stock(i) }} 份</small></div>
        </span>
        <button v-if="i + 1 < catalog.catalysts.length" :disabled="locked || stock(i) < catalog.synthesisRatio" @click="emit('command', { action: 'synthesize', realm: player.realm, grade: i })">{{ catalog.synthesisRatio }} 合 1 · {{ catalog.catalysts[i + 1] }}</button>
      </li></ul>
    </section>
  </div>
</template>
<style scoped>
.alchemy .furnace { container-type: inline-size; }
.alchemy .bottle-link { margin-inline-start: auto; color: var(--cult-jade); }
.recipe-families { display: flex; flex-wrap: wrap; gap: .22rem; margin: 0 0 .4rem; }
.recipe-families button { padding: .25rem .48rem; font-size: .82rem; border-color: transparent; background: transparent; }
.recipe-families button[aria-pressed=true] { color: var(--cult-ink); border-color: var(--cult-line); background: var(--fp-primary-soft); font-weight: 650; }
.furnace-layout { display: grid; gap: .85rem; align-items: start; }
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
.kiln-hearth > .kiln-stage { width: min(86%, 13rem); filter: drop-shadow(0 .5rem .45rem #111c1b7a); }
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
.recipe-work { min-width: 0; }
.formula-pick { display: flex; align-items: center; gap: .5rem; margin-block: .3rem; }
.formula-pick select { min-width: 0; flex: 1; }
.recipe-work h3 { margin: 0 0 .45rem; font-size: 1.25rem; }
.recipe-work h4 { font-size: .88rem; font-weight: 650; margin: .6rem 0 .2rem; }
.alchemy .catalyst-pick { display: flex; align-items: center; gap: .4rem; margin: 0 0 .4rem; --material-size: 1.8rem; }
.catalyst-pick select { min-width: 0; flex: 1; }
.catalyst-slots { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .3rem; margin-bottom: .5rem; }
.catalyst-slots button {
  display: grid;
  justify-items: center;
  gap: .1rem;
  padding: .28rem .15rem;
  font-size: .74rem;
  line-height: 1.2;
  --material-size: 1.55rem;
}
.catalyst-slots button.empty { opacity: .68; }
.catalyst-slots button[aria-pressed="true"] {
  border-color: var(--cult-jade);
  background: var(--fp-primary-soft);
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.catalyst-slots b { font-size: .72rem; color: var(--cult-ink); font-variant-numeric: tabular-nums; }
.quality-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .38rem; }
.quality-result {
  display: grid;
  justify-items: center;
  gap: .15rem;
  padding: .35rem .2rem .28rem;
  border-radius: .42rem;
  border: 1px solid var(--cult-line);
  background: var(--cult-paper-elevated);
  font-size: .78rem;
  line-height: 1.2;
  --pill-size: clamp(2.35rem, 4vw, 2.95rem);
}
.quality-result.zero { opacity: .52; }
.quality-result:focus-visible { outline: 2px solid var(--cult-jade); border-radius: .35rem; }
.quality-result strong { font-variant-numeric: tabular-nums; color: var(--cult-ink); }
.quality-bar { width: 88%; height: .24rem; border-radius: 999px; background: var(--cult-paper-deep); overflow: hidden; }
.quality-bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--cult-jade), var(--cult-gilt)); }
.refine-action { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: .35rem .9rem; border-top: 1px solid var(--cult-line); margin-top: .6rem; padding-top: .55rem; }
.refine-action > span { display: inline-flex; align-items: center; gap: .24rem; font-size: .85rem; }
.refine-action small { display: inline; }
.refine-action .cult-primary { min-width: 7rem; }
.supplies-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: .6rem; margin-bottom: .65rem; }
.supplies-head h2 { margin: 0 0 .25rem; }
.supplies-head p { margin: 0; color: var(--cult-reading); }
.supply-stocks { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: .55rem; padding-block: .35rem; --material-size: 2.35rem; }
.supply-card {
  display: flex;
  align-items: center;
  gap: .55rem;
  padding: .55rem .65rem;
  border-radius: .5rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 38%, var(--cult-line));
  background: var(--cult-paper-elevated);
}
.supply-card small { margin: 0; }
.supply-card b { font-size: .92rem; color: var(--cult-ink); font-variant-numeric: tabular-nums; }
.catalyst-synth-grid {
  list-style: none;
  margin: .5rem 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: .6rem;
  --material-size: 2.2rem;
}
.catalyst-synth-grid li {
  display: grid;
  gap: .55rem;
  padding: .65rem .75rem;
  border-radius: .5rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 38%, var(--cult-line));
  background: var(--cult-paper-elevated);
}
.synth-item { display: flex; align-items: center; gap: .55rem; }
.synth-item strong { color: var(--cult-ink); font-family: var(--cult-display); }
.synth-item small { margin: .1rem 0 0; }
@container (min-width: 34rem) {
  .kiln-yield { box-sizing: border-box; min-height: 5.25rem; }
}
@container (min-width: 44rem) {
  .furnace-layout { grid-template-columns: minmax(0, .9fr) minmax(0, 1.04fr) minmax(0, 1.25fr); gap: clamp(.85rem, 1.8cqi, 1.2rem); }
}
@container (min-width: 34rem) and (max-width: 43.999rem) {
  .furnace-layout { grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); }
  .recipe-shelf { grid-column: 1 / -1; }
  .recipe-shelf .pill-grid { grid-template-columns: repeat(auto-fit,minmax(3.2rem,1fr)); }
  .recipe-shelf .pill-tile { --pill-size: 2.1rem; }
  .recipe-shelf .tile-name { font-size: .76rem; }
}
@container (max-width: 33.999rem) {
  .furnace-layout { gap: .55rem; }
  .kiln { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .kiln-head { justify-content: start; gap: .5rem; padding: .5rem .75rem; }
  .kiln-hearth { grid-row: 1 / span 2; grid-column: 2; min-height: 0; padding: .15rem .65rem; }
  .kiln-hearth > .kiln-stage { width: 3.8rem; }
  .kiln-yield { grid-column: 1; --pill-size: 1.9rem; }
  .kiln-yield.has-yield { padding: .3rem .6rem; }
  .kiln-yield button { min-height: 2rem; }
  .recipe-shelf .pill-grid { grid-template-columns: repeat(5,minmax(0,1fr)); gap: .22rem; }
  .recipe-shelf .pill-tile { --pill-size: 2.15rem; min-height: 44px; padding: .22rem .05rem; }
  .recipe-shelf .tile-name { font-size: .74rem; }
  .quality-result { --pill-size: 2.15rem; }
}
@media (max-width: 700px) {
  .alchemy:has(.furnace) { display: flex; flex-direction: column; min-height: 0; max-height: 100%; }
  .alchemy > .cult-tools { flex: none; }
  .alchemy .furnace { display: flex; flex-direction: column; min-height: 0; margin-bottom: 0; }
  .furnace-scroll { overflow: auto; min-height: 0; overscroll-behavior: contain; }
  .refine-action { flex: none; justify-content: space-between; }
}
@media (forced-colors: active) {
  .pill-tile:has(:checked) { outline: 2px solid Highlight; outline-offset: -2px; }
}
@media (pointer: coarse) {
  .alchemy :deep(button), .alchemy select { min-block-size: 44px; }
}
</style>
