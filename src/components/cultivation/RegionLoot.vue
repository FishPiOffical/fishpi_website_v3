<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
import MaterialIcon from './MaterialIcon.vue'

const props = defineProps<{
  catalog: CultivationCatalog
  regionId: number
  reward: CultivationCatalog['world']['regions'][number]['ordinaryLoot']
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
  return rows.filter(row => row.count > 0)
})
</script>

<template>
  <span v-if="items.length" class="region-loot" role="list" aria-label="物品">
    <span v-for="row in items" :key="row.kind === 'catalyst' ? row.kind + row.grade : row.kind" role="listitem">
      <MaterialIcon :kind="row.kind" :realm="regionId" :grade="row.kind === 'catalyst' ? row.grade : undefined" />
      {{ row.name }} × {{ row.count.toLocaleString('zh-CN') }}
    </span>
  </span>
</template>

<style scoped>
.region-loot, .region-loot > span { display: inline-flex; flex-wrap: wrap; align-items: center; }
.region-loot { gap: .2rem .75rem; vertical-align: middle; }
.region-loot > span { gap: .2rem; }
</style>
