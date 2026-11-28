<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import MaterialCost from './MaterialCost.vue'
import PillIcon from './PillIcon.vue'
import { planAlchemyPreparation } from './alchemyPreparation'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; mode: '丹房' | '行囊' }>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-region': [region: number] }>()
const selected = defineModel<string>('pill', { required: true })
const grade = defineModel<number>('grade', { required: true })
const room = ref<'furnace' | 'supplies'>('furnace')
const selectedStock = ref('')
function stockKey(stack: CultivationState['inventory'][number]) {
  return [stack.realm, stack.pill, stack.grade].join('-')
}
const stack = computed(() => {
  const inventory = props.player.inventory
  return inventory.find(item => stockKey(item) === selectedStock.value)
    ?? inventory.find(item => item.realm === props.player.realm && item.pill === selected.value && item.grade === grade.value)
    ?? inventory[0]
})
watch([() => props.mode, selected, grade], () => {
  selectedStock.value = ''
  if (props.mode === '丹房') room.value = 'furnace'
})
const recipe = computed(() => props.catalog.pills.find(row => row.id === selected.value))
const firstFoundation = computed(() => recipe.value?.id === 'entry' && props.player.realm === 0 && props.player.trial.guaranteed)
const supplies = computed(() => props.player.materials.find(row => row.realm === props.player.realm))
const region = computed(() => props.catalog.world.regions.find(row => row.id === props.player.realm))
const preparation = computed(() => recipe.value && planAlchemyPreparation(props.catalog, props.player, recipe.value, grade.value))
const chances = computed(() => props.catalog.odds[grade.value] ?? [])
const realmAt = (index: number) => props.catalog.realms.find(row => row.id === index)
function pillName(pill: string, realm: number) {
  return (pill === 'entry' && realmAt(realm)?.entryName) || props.catalog.pills.find(row => row.id === pill)?.name || pill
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
function use(pill: string, realm: number, grade: number) { emit('command', { action: 'use', pill, realm, grade }) }
</script>

<template>
  <div v-if="mode === '丹房'" class="alchemy">
    <nav class="cult-tools" aria-label="丹房操作">
      <button type="button" :aria-pressed="room === 'furnace'" @click="room = 'furnace'">炼丹</button>
      <button type="button" :aria-pressed="room === 'supplies'" @click="room = 'supplies'">药材与合成</button>
    </nav>
    <section v-if="room === 'furnace'" class="cult-panel furnace">
      <header class="furnace-head">
        <div><h2>个人丹炉</h2><p v-if="realmAt(player.realm)">{{ realmAt(player.realm)?.name }}阶 · {{ pillName(selected, player.realm) }}</p></div>
        <img src="/images/cultivation/furnace.webp" alt="" width="120" height="96" decoding="async">
      </header>
      <div class="furnace-layout">
        <div class="recipe-selectors">
          <label>丹方<select id="cultivation-recipe" v-model="selected"><option v-for="item in catalog.pills" :key="item.id" :value="item.id">{{ pillName(item.id, player.realm) }}</option></select></label>
          <label v-if="recipe">投入药引<select v-model="grade"><option v-for="(name, i) in catalog.catalysts" :key="name" :value="i">{{ name }}（持有 {{ stock(i) }}）</option></select></label>
        </div>
        <div v-if="recipe" class="recipe-info">
          <p>{{ firstFoundation ? '首次筑基只需一枚筑基丹，下品即可开启。四种品质的成功率相同。' : recipe.description }}</p>
          <ul class="cult-odds odds" aria-label="本炉成丹概率">
            <li v-for="(chance, i) in chances" :key="i">{{ catalog.grades[i] }} <strong>{{ chance }}%</strong><span aria-hidden="true"><i :style="{ width: chance + '%' }"></i></span></li>
          </ul>
          <small v-if="chances.some(n => n > 0)">每炉一枚，保底{{ catalog.grades[chances.findIndex(n => n > 0)] }}。</small>
          <details class="effects-detail"><summary>查看四品药效</summary>
            <div class="cult-scroll" tabindex="0" role="region" aria-label="各品质药效"><table class="pill-effects">
              <caption>{{ realmAt(player.realm)?.name }}阶 · {{ pillName(recipe.id, player.realm) }}药效</caption>
              <thead><tr><th scope="col">品质</th><th scope="col">药效</th></tr></thead>
              <tbody><tr v-for="(name, i) in catalog.grades" :key="name"><th scope="row"><span class="grade-label"><PillIcon :pill="recipe.id" :grade="i" />{{ name }}</span></th>
                <td>{{ firstFoundation ? '开启筑基，成功率 ' + player.trial.chance + '%' : recipe.effectLabels[i] }}</td>
              </tr></tbody>
            </table></div>
          </details>
        </div>
        <div v-if="recipe" class="recipe-cost">
          <MaterialCost :catalog="catalog" :player="player" :realm="player.realm" :herb="recipe.herb" :beast="recipe.beast" :fee-units="recipe.feeUnits" :grade="grade" :catalysts="1" v-slot="{ affordable }">
            <button class="cult-primary" :disabled="locked || !affordable" @click="emit('command', { action: 'refine', realm: player.realm, pill: selected, grade })">开炉炼丹</button>
            <template v-if="preparation">
              <p v-if="preparation.highestQuality !== null">计入可合成的药引，现有材料最高可保底<strong>{{ catalog.grades[preparation.highestQuality] }}</strong>。</p>
              <p v-if="preparation.hours === 0">{{ preparation.steps.length ? '原料已齐，合成所选药引后即可开炉。' : '所选药引已备好，可以直接开炉。' }}</p>
              <p v-else-if="preparation.hours !== null">最多再巡猎 <strong>{{ preparation.hours }} 个有效小时</strong>，就能备齐这一炉。</p>
              <p v-else>仅靠本境巡猎的保底掉落，暂时无法估算备齐时间。</p>
              <details v-if="preparation.hours || preparation.commonNeeded || preparation.steps.length">
                <summary>查看备料步骤</summary>
                <p v-if="preparation.commonNeeded">备齐所选药引还需{{ catalog.catalysts[0] }} {{ preparation.commonNeeded }} 份。</p>
                <ol v-if="preparation.steps.length"><li v-for="step in preparation.steps" :key="step.fromGrade">{{ catalog.catalysts[step.fromGrade] }} → {{ catalog.catalysts[step.fromGrade + 1] }}，合成 {{ step.count }} 次</li></ol>
                <small v-if="preparation.hours">按本境巡猎每整小时的固定产出估算，灵植、兽材、药引和灵石同时积累。单次离线最多累计 {{ catalog.offlineHours }} 小时。{{ player.hunting ? '' : '历练已暂停，可去大地图选择地点出发。' }}</small>
              </details>
            </template>
            <small v-else-if="supplies">本炉的备料时间暂时无法估算。</small>
          </MaterialCost>
        </div>
      </div>
    </section>
    <section v-else class="cult-panel supplies">
      <h2>同阶药材</h2>
      <p v-if="region">{{ region.source }}</p>
      <button v-if="region" type="button" @click="emit('show-region', region.id)">查看{{ region.name }}掉落</button>
      <p v-if="supplies">{{ realmAt(player.realm)?.herbName }} {{ supplies.herb }} 份 · {{ realmAt(player.realm)?.beastName }} {{ supplies.beast }} 份</p>
      <ul class="cult-list"><li v-for="(name, i) in catalog.catalysts" :key="name">
        <span>{{ name }} · {{ stock(i) }} 份</span>
        <button v-if="i + 1 < catalog.catalysts.length" :disabled="locked || stock(i) < catalog.synthesisRatio" @click="emit('command', { action: 'synthesize', realm: player.realm, grade: i })">{{ catalog.synthesisRatio }} 合 1 · {{ catalog.catalysts[i + 1] }}</button>
      </li></ul>
    </section>
  </div>
  <section v-else class="cult-panel pack">
    <h2 id="cultivation-inventory" tabindex="-1">丹药行囊</h2>
    <p>灵宠兽粮 <strong>{{ player.food }}</strong> 份。带宠物出战时可选喂食。</p>
    <p v-if="!player.inventory.length">行囊里还没有丹药。可以去丹房选一张丹方开炉。</p>
    <template v-else-if="stack">
      <label>选择丹药<select name="inventory-stack" :value="stockKey(stack)" @change="selectedStock = ($event.target as HTMLSelectElement).value">
        <option v-for="item in player.inventory" :key="stockKey(item)" :value="stockKey(item)">{{ realmAt(item.realm)?.name }}阶 · {{ catalog.grades[item.grade] }}{{ pillName(item.pill, item.realm) }} × {{ item.quantity }}</option>
      </select></label>
      <article class="stock" :id="'cultivation-stock-' + stockKey(stack)" tabindex="-1">
        <PillIcon :pill="stack.pill" :grade="stack.grade" />
        <div><strong>{{ realmAt(stack.realm)?.name }}阶 · {{ catalog.grades[stack.grade] }}{{ pillName(stack.pill, stack.realm) }}</strong> × {{ stack.quantity }}
          <template v-if="stack.realm !== player.realm">
            <small>{{ catalog.pills.find(p => p.id === stack.pill)?.effectLabels[stack.grade] }}</small>
            <small>适用于{{ realmAt(stack.realm)?.name }}境</small>
          </template>
          <template v-else-if="['guard', 'violet'].includes(stack.pill)">
            <small>{{ catalog.pills.find(p => p.id === stack.pill)?.effectLabels[stack.grade] }}</small>
            <small>{{ protectionDetail(stack.pill, stack.grade) }}在洞府渡劫时选择。</small>
          </template>
          <template v-else><small>{{ effect(stack.pill, stack.grade)?.detail }}</small>
            <small v-if="!effect(stack.pill, stack.grade)?.usable">{{ effect(stack.pill, stack.grade)?.reason }}</small></template>
        </div>
        <button v-if="!['guard', 'violet'].includes(stack.pill)" :disabled="locked || stack.realm !== player.realm || !effect(stack.pill, stack.grade)?.usable" @click="use(stack.pill, stack.realm, stack.grade)">{{ stack.pill === 'entry' ? '开启突破' : '服用' }}</button>
      </article>
    </template>
  </section>
</template>
<style scoped>
.furnace-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; border-block-end: 1px solid var(--fp-border); margin-bottom: .75rem; }
.furnace-head img { width: 5rem; height: 3.75rem; object-fit: contain; }
.furnace-head h2, .furnace-head p { margin: 0; }
.furnace-head p { font-size: .88rem; color: var(--fp-muted); }
.furnace { container-type: inline-size; }
.furnace-layout { display: grid; gap: 0 1.5rem; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
.recipe-selectors { display: flex; flex-wrap: wrap; gap: .35rem .65rem; }
.recipe-selectors label { flex: 1 1 8rem; min-width: 0; font-weight: 600; }
.recipe-info { grid-column: 1; }
.recipe-info p { margin-top: 0; }
.recipe-cost { grid-column: 2; grid-row: 1 / span 2; }
.recipe-cost :deep(.cult-cost) { margin-top: 0; }
.recipe-cost :deep(:is(td, th)) { padding-block: .25rem; }
.recipe-cost :deep(.cult-primary) { width: 100%; }
.effects-detail summary { padding-block: .4rem; }
.grade-label { display: inline-flex; align-items: center; gap: .55rem; white-space: nowrap; }
.pill-effects { --pill-size: 1.9rem; }
.alchemy .odds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .65rem; font-size: .85rem; }
.odds strong { display: block; font-variant-numeric: tabular-nums; }
.odds span { display: block; height: .2rem; background: var(--fp-border); margin-block: .25rem; }
.odds i { display: block; height: 100%; background: var(--cult-jade); }
.stock { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: .6rem 1rem; border-top: 1px solid var(--fp-border); padding-block: 1rem; --pill-size: 3.5rem; }
.stock > div { grid-column: 2; }
.stock button { grid-column: 2; justify-self: start; }
.stock:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: 2px; }
@container (max-width: 34rem) {
  .furnace-layout { display: block; }
  .recipe-info p { font-size: .9rem; }
  .recipe-info details { margin: 0; }
}
@media (max-width: 420px) and (max-height: 740px) {
  .recipe-cost :deep(.cult-primary) { position: sticky; bottom: 0; z-index: 1; min-height: 44px; }
}
@media (pointer: coarse) {
  .alchemy :deep(button), .alchemy select, .pack :is(button, select) { min-block-size: 44px; }
}
</style>
