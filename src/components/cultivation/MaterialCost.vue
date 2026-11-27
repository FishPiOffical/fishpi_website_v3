<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; realm: number
  herb: number; beast: number; feeUnits: number; grade?: number; catalysts?: number
}>()
const tier = computed(() => props.catalog.realms.find(r => r.id === props.realm))
const stock = computed(() => props.player.materials.find(r => r.realm === props.realm))
const fee = computed(() => props.feeUnits * (tier.value?.stoneRate ?? 0))
const short = computed(() => Math.max(0, props.herb - (stock.value?.herb ?? 0)) + Math.max(0, props.beast - (stock.value?.beast ?? 0)))
const credit = computed(() => Math.min(short.value, stock.value?.legacyMain ?? 0))
const herbsAndFeeReady = computed(() => !!tier.value && !!stock.value && short.value <= credit.value && props.player.stones >= fee.value)
const catalystStock = computed(() => props.grade === undefined ? 0 : stock.value?.catalysts[props.grade] ?? 0)
const affordable = computed(() => herbsAndFeeReady.value && catalystStock.value >= (props.catalysts ?? 0))
</script>
<template>
  <table v-if="tier && stock" class="cult-cost">
    <caption>本次用料</caption>
    <thead><tr><th scope="col">物品</th><th scope="col">消耗</th><th scope="col">持有</th></tr></thead>
    <tbody>
      <tr v-if="herb"><th scope="row">{{ tier.herbName }}</th><td>{{ herb }}</td><td>{{ stock.herb }}</td></tr>
      <tr v-if="beast"><th scope="row">{{ tier.beastName }}</th><td>{{ beast }}</td><td>{{ stock.beast }}</td></tr>
      <tr v-if="grade !== undefined && catalysts"><th scope="row">{{ catalog.catalysts[grade] }}</th><td>{{ catalysts }}</td><td>{{ catalystStock }}</td></tr>
      <tr><th scope="row">灵石</th><td>{{ fee.toLocaleString('zh-CN') }}</td><td>{{ player.stones.toLocaleString('zh-CN') }}</td></tr>
    </tbody>
  </table>
  <p v-else role="alert">当前境阶的用料信息缺失，请刷新洞府。</p>
  <small v-if="stock?.legacyMain">本境另有旧主材 {{ stock.legacyMain }} 份，可逐份抵扣缺少的灵植或兽材。本次抵扣 {{ credit }} 份。</small>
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
.cult-cost caption { color: var(--fp-title); font-weight: 650; }
.cult-cost :is(td, thead th):not(:first-child) { text-align: end; }
.cost-shortfall { margin-block: .7rem; border-inline-start: 3px solid #ab824c; padding: .5rem .75rem; background: color-mix(in srgb, #ab824c 10%, transparent); }
</style>
