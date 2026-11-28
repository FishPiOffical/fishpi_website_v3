<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
import MaterialIcon from './MaterialIcon.vue'
import { materialDescription } from './materialDescription'
import { regionLootItems, type RegionReward } from './monsterDrops'

const props = defineProps<{
  catalog: CultivationCatalog
  regionId: number
  reward: RegionReward
  ledger?: boolean
  source?: string
}>()
const items = computed(() => regionLootItems(props.catalog, props.regionId, props.reward).map(row => ({
  ...row,
  detail: [props.source, row.kind === 'herb' && props.reward.forageHerb ? '其中 ' + props.reward.forageHerb + ' 份由采芝丹额外获得。' : '',
    materialDescription(props.catalog, row.kind, props.regionId, row.kind === 'catalyst' ? row.grade : undefined)].filter(Boolean).join('\n'),
})))
</script>

<template>
  <span v-if="items.length" class="region-loot" :class="{ 'loot-ledger': ledger }" role="list" aria-label="物品">
    <span v-for="row in items" :key="row.kind === 'catalyst' ? row.kind + row.grade : row.kind" role="listitem" tabindex="0"
      :data-item-name="row.name" :aria-description="row.detail">
      <MaterialIcon :kind="row.kind" :realm="regionId" :grade="row.kind === 'catalyst' ? row.grade : undefined" />
      <span>{{ row.name }}</span> <span class="loot-amount">× {{ row.count.toLocaleString('zh-CN') }}</span>
    </span>
  </span>
  <span v-else-if="ledger">无基础掉落</span>
</template>

<style scoped>
.region-loot, .region-loot > span { display: inline-flex; flex-wrap: wrap; align-items: center; }
.region-loot { gap: .2rem .75rem; vertical-align: middle; }
.region-loot > span { gap: .2rem; }
.loot-amount { white-space: nowrap; font-variant-numeric: tabular-nums; }
.loot-ledger { display: grid; gap: 0; padding-inline: .6rem; background: var(--fp-surface-subtle); border-radius: .35rem; }
.loot-ledger > span { display: grid; grid-template-columns: auto 1fr auto; gap: .4rem; min-height: 2.05rem; font-size: .92rem; }
.loot-ledger > span + span { border-block-start: 1px solid var(--cult-line); }
.loot-ledger > span > span:first-of-type { grid-column: 2; }
.loot-ledger .loot-amount { grid-column: 3; color: var(--cult-ink); font-weight: 650; }
</style>
