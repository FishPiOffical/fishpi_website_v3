<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import FpPagination from '@/components/FpPagination.vue'
import { formatDateTime } from '@/utils/time'
import { cultivationPillName, cultivationPillSections, inventoryPillName } from './inventoryPill'
import { itemHintAttributes } from './itemHint'
import PillIcon from './PillIcon.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput]; pick: [] }>()
type Stack = CultivationState['inventory'][number]
const directory = computed(() => props.catalog.artifacts)
const state = computed(() => props.player.artifacts)
const owned = computed(() => state.value?.owned.includes('bottle'))
const inputKey = (s: Stack) => [s.realm, s.pill, s.grade].join('/')
const realmName = (r: number) => props.catalog.realms.find(row => row.id === r)?.name
const stacks = computed(() => {
  const recipes = new Map(props.catalog.pills.map((p, i) => [p.id, i]))
  const choices = props.player.inventory.filter(s => s.quantity > 0 && (s.grade === 2 || s.grade === 3) && recipes.has(s.pill))
  if (!owned.value) {
    const keys = new Set(choices.map(inputKey))
    for (const pill of recipes.keys()) {
      for (const grade of [2, 3]) {
        const sample = { realm: props.player.realm, pill, grade, quantity: 0 }
        if (!keys.has(inputKey(sample))) choices.push(sample)
      }
    }
  }
  return choices.sort((a, b) => b.realm - a.realm || recipes.get(a.pill)! - recipes.get(b.pill)! || a.grade - b.grade)
})

const perPage = 4
const page = ref(1)
const pages = computed(() => Math.ceil(stacks.value.length / perPage))
const visible = computed(() => stacks.value.slice((page.value - 1) * perPage, page.value * perPage))
const picked = ref(stacks.value[0] ? inputKey(stacks.value[0]) : '')
const source = computed(() => visible.value.find(s => inputKey(s) === picked.value))
const realm = computed(() => props.catalog.realms.find(r => r.id === source.value?.realm))
const recipe = computed(() => props.catalog.pills.find(row => row.id === source.value?.pill))
const mixedRealms = computed(() => new Set(visible.value.map(s => s.realm)).size > 1)
watch(visible, list => {
  if (!list.some(s => inputKey(s) === picked.value)) picked.value = ''
})
watch(pages, count => { page.value = Math.max(1, Math.min(count, page.value)) })
function changePage(next: number) {
  picked.value = ''
  page.value = next
  emit('pick')
}
function pick(key: string) {
  picked.value = key
  emit('pick')
}

const charges = computed(() => source.value?.grade === 2 ? 2 : 1)
const cost = computed(() => realm.value && directory.value ? realm.value.stoneRate * directory.value.bottleFeeUnits : undefined)
const unavailable = computed(() => {
  if (!source.value || !source.value.quantity) return '请先选一枚原丹'
  if (cost.value === undefined) return '暂无点化费用'
  if ((state.value?.bottleCharges ?? 0) < charges.value) return '瓶息不足'
  if (props.player.stones < cost.value) return '灵石不足'
  return ''
})
const benefit = (grade: number) => source.value?.realm === 0 && source.value?.pill === 'entry'
  ? '首次筑基固定成功' : recipe.value?.effectLabels[grade]
const currentEffect = computed(() => {
  const s = source.value
  if (!s || !realm.value) return
  if (s.realm !== props.player.realm) return '成丹仅适用于' + realm.value.name + '境。'
  const preview = props.player.previews.find(p => p.pill === s.pill && p.grade === 4)
  // 库存校验针对服用，这里预览的是点化后的药效。渡劫用丹另有本关概率预览。
  if (preview?.reason && preview.reason !== '背包中没有这颗丹药' && s.pill !== 'guard' && s.pill !== 'violet') return preview.reason
  return preview?.detail
})
const tiles = computed(() => visible.value.map(s => ({
  s, key: inputKey(s), name: cultivationPillName(props.catalog, s.pill, s.realm),
  fullName: inventoryPillName(props.catalog, s), hint: itemHintAttributes(cultivationPillSections(props.catalog, s.pill, s.realm, s.grade)),
})))
function convert() {
  const s = source.value
  if (!s || props.locked || !owned.value || unavailable.value) return
  emit('command', { action: 'artifact-convert', realm: s.realm, pill: s.pill, grade: s.grade })
}
</script>

<template>
  <section v-if="directory && state" class="bottle-work" aria-labelledby="bottle-work-title">
    <header class="tray-title">
      <h3 id="bottle-work-title">{{ owned ? '我的丹匣' : '点化图鉴' }}</h3>
      <small v-if="visible.length && !mixedRealms">{{ realmName(visible[0]!.realm) }}阶</small>
    </header>
    <div v-if="tiles.length" class="source-grid" role="group" aria-label="选择原丹" data-hint-group>
      <button v-for="{ s, key, name, fullName, hint } in tiles" :key="key" type="button"
        :data-source-key="key" :data-item-name="fullName" v-bind="hint" data-dismiss-hint
        :aria-label="fullName + (s.quantity ? '，持有 ' + s.quantity + ' 枚' : '，预演')" :aria-pressed="key === picked" @click="pick(key)">
        <PillIcon :pill="s.pill" :grade="s.grade" />
        <span><strong>{{ name }}</strong>
          <small><template v-if="mixedRealms">{{ realmName(s.realm) }} · </template>{{ catalog.grades[s.grade] }}
            <template v-if="s.quantity"> ×{{ s.quantity.toLocaleString('zh-CN') }}</template><template v-else> · 预演</template>
          </small>
        </span>
      </button>
    </div>
    <p v-else class="tray-empty">丹匣里还没有上品或极品丹药。去丹房炼一枚，就能放入瓶中点化。</p>
    <FpPagination v-if="pages > 1" label="丹匣翻页" :page="page" :page-count="pages" @change="changePage" />

    <form v-if="owned || tiles.length" class="bottle-offer" aria-label="点化丹药" @submit.prevent="convert">
      <div v-if="source && realm && recipe" class="bottle-preview">
        <PillIcon :pill="source.pill" :grade="4" />
        <div><strong>神品{{ cultivationPillName(catalog, source.pill, source.realm) }}</strong>
          <div class="effect-compare"><span>{{ catalog.grades[source.grade] }} · {{ benefit(source.grade) }}</span>
            <span><i aria-hidden="true">→</i> 神品 · {{ benefit(4) }}</span></div>
        </div>
      </div>
      <p v-else-if="tiles.length" class="tray-empty">选一枚原丹，查看药效与点化消耗。</p>
      <small v-if="currentEffect" class="actual-effect">当前角色 · {{ currentEffect }}</small>
      <div v-if="owned" class="bottle-wallet">
        <span :title="'每 ' + directory.bottleChargeHours + ' 小时恢复一次瓶息'">瓶息 <b>{{ state.bottleCharges }}/{{ directory.bottleMaxCharges }}</b></span>
        <span>灵石 <b>{{ player.stones.toLocaleString('zh-CN') }}</b></span>
        <small v-if="state.nextBottleChargeAt">下次回息 {{ formatDateTime(state.nextBottleChargeAt) }}</small>
      </div>
      <button v-if="owned && source" type="submit" data-convert class="bottle-submit" :disabled="locked || !!unavailable">
        <strong>{{ unavailable || '点化一枚' }}</strong>
        <span v-if="cost !== undefined">{{ charges }} 次瓶息 · {{ cost.toLocaleString('zh-CN') }} 灵石</span>
      </button>
      <small v-else-if="cost !== undefined">点化一枚耗 {{ charges }} 次瓶息、{{ cost.toLocaleString('zh-CN') }} 灵石。</small>
    </form>
  </section>
</template>

<style scoped>
.bottle-work { min-width: 0; display: grid; align-content: start; gap: .55rem; color: var(--cult-ink); }
.tray-title { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; }
.tray-title h3 { margin: 0; font: 650 1.12rem/1.35 var(--cult-display); }
.bottle-work small, .tray-empty { color: var(--cult-reading); }
.source-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .38rem; }
.source-grid button { min-width: 0; display: flex; align-items: center; gap: .42rem; text-align: start; padding: .36rem .42rem; background: var(--cult-paper); border: 1px solid var(--cult-line); border-radius: .3rem; color: var(--cult-ink); --pill-size: 2.25rem; }
.source-grid button[aria-pressed="true"] { background: var(--fp-primary-soft); border-color: var(--cult-jade); box-shadow: inset 0 -2px var(--cult-jade); }
.source-grid button:focus-visible, .bottle-submit:focus-visible { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.source-grid strong, .bottle-preview strong { display: block; font: 650 1rem/1.35 var(--cult-display); }
.source-grid small { display: block; font-size: .77rem; }
.tray-empty { margin: 0; padding-block: .7rem; }
.bottle-work :deep(.fp-pagination) { display: flex; gap: .6rem; flex-wrap: wrap; justify-content: center; align-items: center; font-size: .8rem; }
.bottle-work :deep(.fp-pagination button) { padding: .15rem .5rem; min-height: 0; }
.bottle-offer { display: grid; gap: .42rem; border-top: 1px solid var(--cult-line); padding-top: .62rem; }
.bottle-preview { display: flex; align-items: center; gap: .45rem; --pill-size: 2.7rem; }
.effect-compare { display: flex; gap: .1rem .4rem; flex-wrap: wrap; font-size: .82rem; line-height: 1.45; }
.effect-compare i { color: var(--cult-jade); font-style: normal; }
.actual-effect { font-size: .8rem; line-height: 1.45; }
.bottle-wallet { display: flex; flex-wrap: wrap; align-items: baseline; gap: .15rem .85rem; color: var(--cult-reading); font-size: .8rem; }
.bottle-wallet b { color: var(--cult-ink); font-weight: 650; font-variant-numeric: tabular-nums; }
.bottle-submit { width: 100%; display: flex; align-items: baseline; justify-content: center; gap: .2rem .7rem; flex-wrap: wrap; padding: .45rem; border: 1px solid #3c6659; background: #265747; color: #fff5da; border-radius: .3rem; box-shadow: inset 0 0 0 2px #e4c97e22; }
.bottle-submit span { font-size: .81rem; }
@media (hover: hover) { .source-grid button:hover { border-color: var(--cult-jade); } .bottle-submit:not(:disabled):hover { background: #306854; } }
</style>
