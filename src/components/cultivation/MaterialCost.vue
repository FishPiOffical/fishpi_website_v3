<script setup lang="ts">
import { computed } from 'vue'
import MaterialIcon from './MaterialIcon.vue'
import { materialDescription } from './materialDescription'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; realm: number
  herb: number; beast: number; feeUnits: number; grade?: number; catalysts?: number; compact?: boolean
}>()
const tier = computed(() => props.catalog.realms.find(r => r.id === props.realm))
const stock = computed(() => props.player.materials.find(r => r.realm === props.realm))
const fee = computed(() => props.feeUnits * (tier.value?.stoneRate ?? 0))
const short = computed(() => Math.max(0, props.herb - (stock.value?.herb ?? 0)) + Math.max(0, props.beast - (stock.value?.beast ?? 0)))
const credit = computed(() => Math.min(short.value, stock.value?.legacyMain ?? 0))
const herbsAndFeeReady = computed(() => !!tier.value && !!stock.value && short.value <= credit.value && props.player.stones >= fee.value)
const catalystStock = computed(() => props.grade === undefined ? 0 : stock.value?.catalysts[props.grade] ?? 0)
const affordable = computed(() => herbsAndFeeReady.value && catalystStock.value >= (props.catalysts ?? 0))
const ingredients = computed(() => {
  if (!tier.value || !stock.value) return []
  const rows = [
    { kind: 'herb' as const, name: tier.value.herbName, amount: props.herb, held: stock.value.herb },
    { kind: 'beast' as const, name: tier.value.beastName, amount: props.beast, held: stock.value.beast },
    { kind: 'catalyst' as const, name: props.catalog.catalysts[props.grade ?? 0], amount: props.grade === undefined ? 0 : props.catalysts ?? 0, held: catalystStock.value },
    { kind: 'stones' as const, name: '灵石', amount: fee.value, held: props.player.stones },
  ]
  return rows.filter(row => row.amount || row.kind === 'stones').map(row => ({
    ...row, detail: materialDescription(props.catalog, row.kind, props.realm, props.grade) + '\n本次需要 ' +
      row.amount.toLocaleString('zh-CN') + '，现有 ' + row.held.toLocaleString('zh-CN') + '。'
  }))
})
defineExpose({ affordable, fee })
</script>
<template>
  <div v-if="tier && stock" class="material-cost">
    <ul v-if="compact" class="ingredient-tray" aria-label="本炉用料">
      <li v-for="row in ingredients" :key="row.kind" tabindex="0" :data-item-name="row.name" :aria-description="row.detail">
        <MaterialIcon :kind="row.kind" :realm="realm" :grade="grade" /><span class="ingredient-name">{{ row.name }}</span><b>×{{ row.amount.toLocaleString('zh-CN') }}</b>
      </li>
    </ul>
    <table v-else class="cult-cost">
      <caption>本次用料</caption>
      <thead><tr><th scope="col">物品</th><th scope="col">消耗</th><th scope="col">持有</th></tr></thead>
      <tbody><tr v-for="row in ingredients" :key="row.kind">
        <th scope="row"><span tabindex="0" :data-item-name="row.name" :aria-description="row.detail"><MaterialIcon :kind="row.kind" :realm="realm" :grade="grade" /> {{ row.name }}</span></th><td>{{ row.amount.toLocaleString('zh-CN') }}</td><td>{{ row.held.toLocaleString('zh-CN') }}</td>
      </tr></tbody>
    </table>
  </div>
  <p v-else role="alert">当前境阶的用料信息缺失，请刷新洞府。</p>
  <small v-if="stock?.legacyMain"><MaterialIcon kind="legacy" /> 本境另有旧主材 {{ stock.legacyMain }} 份，可逐份抵扣缺少的灵植或兽材。本次抵扣 {{ credit }} 份。</small>
  <p v-if="stock && tier && !affordable" class="cost-shortfall">还缺
    <template v-if="short > credit"><template v-if="credit">灵植或兽材合计 {{ short - credit }} 份</template><template v-else>
      <span v-if="herb > stock.herb">{{ tier.herbName }} {{ herb - stock.herb }} 份 </span><span v-if="beast > stock.beast">{{ tier.beastName }} {{ beast - stock.beast }} 份</span>
    </template> </template>
    <span v-if="grade !== undefined && (catalysts ?? 0) > catalystStock">{{ catalog.catalysts[grade] }} {{ (catalysts ?? 0) - catalystStock }} 份 </span>
    <span v-if="player.stones < fee">灵石 {{ (fee - player.stones).toLocaleString('zh-CN') }} 枚</span>
  </p>
  <slot :affordable="affordable" :herbs-and-fee-ready="herbsAndFeeReady" />
</template>
<style scoped>
.ingredient-tray { display: flex; flex-wrap: wrap; gap: .45rem; list-style: none; margin: .5rem 0; padding: 0; }
.ingredient-tray li { position: relative; display: grid; place-items: center; min-width: 3.1rem; min-height: 3.3rem; padding: .2rem .35rem .65rem; border-radius: .35rem; border: 1px solid var(--cult-line); background: var(--fp-surface-subtle); --material-size: 2.25rem; }
.ingredient-tray b { position: absolute; right: .2rem; bottom: .08rem; font-size: .74rem; line-height: 1; font-variant-numeric: tabular-nums; }
.ingredient-name { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
.cult-cost caption { color: var(--fp-title); font-weight: 650; }
.cult-cost :is(td, thead th):not(:first-child) { text-align: end; }
.cost-shortfall { margin-block: .7rem; border-inline-start: 3px solid #ab824c; padding: .5rem .75rem; background: color-mix(in srgb, #ab824c 10%, transparent); }
</style>
