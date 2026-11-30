<script setup lang="ts">
import { computed } from 'vue'
import MaterialIcon from './MaterialIcon.vue'
import { craftMaterialCost, materialHintSections } from './materialDescription'
import { itemHintAttributes } from './itemHint'
import { formatCultivationQuantity } from './quantity'
import type { CultivationCatalog, CultivationReagents, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; realm: number
  herb: number; beast: number; reagents?: CultivationReagents; grade?: number; catalysts?: number; compact?: boolean; ingredientLabel?: string
} & ({ feeUnits: number; stones?: undefined } | { stones: number; feeUnits?: undefined })>()
const cost = computed(() => craftMaterialCost(props.catalog, props.player, props.realm, props))
const fee = computed(() => cost.value.fee)
const catalystStock = computed(() => props.grade === undefined ? 0 : cost.value.stock?.catalysts[props.grade] ?? 0)
const affordable = computed(() => cost.value.affordable && catalystStock.value >= (props.catalysts ?? 0))
const ingredients = computed(() => {
  const { tier, stock } = cost.value
  if (!tier || !stock) return []
  const rows = [
    { kind: 'herb' as const, name: tier.herbName, amount: props.herb, held: stock.herb },
    { kind: 'beast' as const, name: tier.beastName, amount: props.beast, held: stock.beast },
    ...cost.value.reagents,
    { kind: 'catalyst' as const, name: props.catalog.catalysts[props.grade ?? 0], amount: props.grade === undefined ? 0 : props.catalysts ?? 0, held: catalystStock.value },
    { kind: 'stones' as const, name: '灵石', amount: fee.value, held: props.player.stones },
  ]
  return rows.filter(row => row.amount || row.kind === 'stones').map(row => {
    const hint = itemHintAttributes([
      ...materialHintSections(props.catalog, row.kind, props.realm, props.grade),
      { title: props.ingredientLabel ?? (props.compact ? '本炉用量' : '本次用量'), rows: [
        { label: '需要', text: row.amount.toLocaleString('zh-CN') },
        { label: '持有', text: row.held.toLocaleString('zh-CN') },
      ] },
    ])
    return { ...row, hint }
  })
})
defineExpose({ affordable, fee })
</script>
<template>
  <div v-if="cost.tier && cost.stock" class="material-cost">
    <ul v-if="compact" class="ingredient-tray" :aria-label="ingredientLabel ?? '本炉用料'">
      <li v-for="row in ingredients" :key="row.kind" :class="{ short: row.held < row.amount }" tabindex="0" :data-item-name="row.name" v-bind="row.hint">
        <MaterialIcon :kind="row.kind" :realm="realm" :grade="grade" /><span class="ingredient-name">{{ row.name }}</span><b>×{{ formatCultivationQuantity(row.amount) }}</b>
      </li>
    </ul>
    <table v-else class="cult-cost">
      <caption>本次用料</caption>
      <thead><tr><th scope="col">物品</th><th scope="col">消耗</th><th scope="col">持有</th></tr></thead>
      <tbody><tr v-for="row in ingredients" :key="row.kind">
        <th scope="row"><span tabindex="0" :data-item-name="row.name" v-bind="row.hint"><MaterialIcon :kind="row.kind" :realm="realm" :grade="grade" /> {{ row.name }}</span></th><td>{{ row.amount.toLocaleString('zh-CN') }}</td><td>{{ row.held.toLocaleString('zh-CN') }}</td>
      </tr></tbody>
    </table>
  </div>
  <p v-else role="alert">当前境阶的用料信息缺失，请刷新洞府。</p>
  <small v-if="cost.stock?.legacyMain"><MaterialIcon kind="legacy" /> 本境另有旧主材 {{ cost.stock.legacyMain }} 份，可逐份抵扣缺少的灵植或兽材。本次抵扣 {{ cost.credit }} 份。</small>
  <p v-if="cost.stock && cost.tier && !affordable" class="cost-shortfall">还缺
    <template v-if="cost.short > cost.credit"><template v-if="cost.credit && herb > cost.stock.herb && beast > cost.stock.beast">灵植或兽材合计 {{ cost.short - cost.credit }} 份</template><template v-else>
      <span v-if="herb > cost.stock.herb">{{ cost.tier.herbName }} {{ herb - cost.stock.herb - cost.credit }} 份 </span><span v-if="beast > cost.stock.beast">{{ cost.tier.beastName }} {{ beast - cost.stock.beast - cost.credit }} 份</span>
    </template> </template>
    <template v-for="row in cost.reagents" :key="row.kind"><span v-if="row.amount > row.held">{{ row.name }} {{ row.amount - row.held }} 份 </span></template>
    <span v-if="grade !== undefined && (catalysts ?? 0) > catalystStock">{{ catalog.catalysts[grade] }} {{ (catalysts ?? 0) - catalystStock }} 份 </span>
    <span v-if="player.stones < fee">灵石 {{ (fee - player.stones).toLocaleString('zh-CN') }} 枚</span>
  </p>
  <slot :affordable="affordable" :herbs-and-fee-ready="cost.affordable" :has-stock="!!cost.stock" />
</template>
<style scoped>
.ingredient-tray { display: flex; flex-wrap: wrap; gap: .45rem; list-style: none; margin: .5rem 0; padding: 0; }
.ingredient-tray li {
  position: relative; display: grid; flex: none; place-items: center; align-content: center; row-gap: .28rem;
  min-inline-size: 2.8rem; padding: .28rem .42rem .3rem; box-sizing: border-box;
  border-radius: .42rem; border: 1px solid color-mix(in srgb, var(--cult-gilt) 36%, var(--cult-line)); background: var(--cult-paper-elevated); --material-size: 1.95rem;
}
.ingredient-tray li.short {
  border-color: color-mix(in srgb, var(--cult-cinnabar) 62%, var(--cult-line));
  background: var(--cult-cinnabar-soft);
}
.ingredient-tray li.short b { color: var(--cult-cinnabar); }
.ingredient-tray b { white-space: nowrap; font-size: .78rem; line-height: 1.2; font-variant-numeric: tabular-nums; }
.ingredient-name { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
.cult-cost caption { color: var(--fp-title); font-weight: 650; }
.cult-cost :is(td, thead th):not(:first-child) { text-align: end; }
.cost-shortfall { margin-block: .7rem; border-inline-start: 3px solid #ab824c; padding: .5rem .75rem; background: color-mix(in srgb, #ab824c 10%, transparent); }
.cost-shortfall > span { display: inline-block; margin-inline-end: .45em; }
</style>
