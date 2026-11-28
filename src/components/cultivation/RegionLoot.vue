<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
import MaterialIcon from './MaterialIcon.vue'
import { materialDescription } from './materialDescription'

const props = defineProps<{
  catalog: CultivationCatalog
  regionId: number
  reward: CultivationCatalog['world']['regions'][number]['ordinaryLoot']
  ledger?: boolean
  source?: string
}>()
const items = computed(() => {
  const tier = props.catalog.realms.find(row => row.id === props.regionId)
  const { herb, beast, catalysts, stones, food } = props.reward
  const rows = [
    { kind: 'herb', name: tier?.herbName ?? '灵植', count: herb },
    { kind: 'beast', name: tier?.beastName ?? '兽材', count: beast },
    ...catalysts.map((count, grade) => ({
      kind: 'catalyst' as const, grade, name: props.catalog.catalysts[grade] ?? '药引', count,
    })),
    { kind: 'stones', name: '灵石', count: stones },
    { kind: 'food', name: '灵宠兽粮', count: food },
  ] as const
  return rows.filter(row => row.count > 0).map(row => ({
    ...row,
    detail: [props.source, materialDescription(props.catalog, row.kind, props.regionId, row.kind === 'catalyst' ? row.grade : undefined)].filter(Boolean).join('\n'),
  }))
})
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
