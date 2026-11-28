<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
const props = defineProps<{ catalog: CultivationCatalog; regionId: number }>()
const area = computed(() => props.catalog.world.regions.find(r => r.id === props.regionId))
const tier = computed(() => props.catalog.realms.find(r => r.id === props.regionId))
function items(herb: number, beast: number, common: number, stones: number, food: number) {
  return [[tier.value?.herbName, herb], [tier.value?.beastName, beast], ['普通药引', common], ['灵石', stones], ['兽粮', food]]
    .filter(([, count]) => count).map(([name, count]) => name + ' × ' + count?.toLocaleString('zh-CN')).join('、')
}
const monsters = computed(() => area.value ? [
  { type: 'normal', name: area.value.ordinaryName, loot: area.value.ordinaryLoot },
  { type: 'elite', name: area.value.eliteName, loot: area.value.eliteLoot },
] : [])
</script>
<template>
  <details v-if="area && tier"><summary>{{ area.name }}掉落一览</summary>
    <dl class="cult-drops">
      <template v-for="{ type, name, loot } in monsters" :key="type">
        <dt class="bestiary-name"><img :src="'/images/cultivation/monster-' + area.id + '-' + type + '.webp'" width="46" height="46" loading="lazy" alt="">{{ name }} · {{ type === 'elite' ? '首领公共掉落' : '随机遇怪掉落' }}</dt>
        <dd>{{ items(loot.herb, loot.beast, loot.catalysts[0] ?? 0, loot.stones, loot.food) }}</dd>
      </template>
      <template v-for="row in catalog.world.exploration" :key="row.event">
        <dt>{{ row.event }} · 探索 {{ row.chance }}%</dt><dd>{{ items(row.herb, row.beast, row.common, row.stoneUnits * tier.stoneRate, row.food) }}</dd>
      </template>
    </dl>
    <p>普通魔兽有 {{ catalog.world.normalFoodChance }}% 概率掉一份兽粮。寻珍丹可额外获得 {{ catalog.world.treasureBeast }} 份{{ tier.beastName }}。</p>
    <p>首领全队另抽一次药引：<span v-for="(chance, i) in catalog.world.eliteCatalystOdds" :key="i">{{ i ? '、' + catalog.catalysts[i] : '无额外药引' }} {{ chance }}%</span>。</p>
    <small>首领战利品按有效伤害分配，单件兽粮和高品药引按伤害占比抽取归属。</small>
  </details>
</template>
<style scoped>
.bestiary-name { display: flex; align-items: center; gap: .5rem; font-weight: 600; }
.bestiary-name img { object-fit: contain; }
</style>
