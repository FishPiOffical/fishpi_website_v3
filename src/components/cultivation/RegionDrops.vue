<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
import MaterialIcon from './MaterialIcon.vue'
import RegionLoot from './RegionLoot.vue'
const props = defineProps<{ catalog: CultivationCatalog; regionId: number }>()
const area = computed(() => props.catalog.world.regions.find(r => r.id === props.regionId))
const tier = computed(() => props.catalog.realms.find(r => r.id === props.regionId))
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
        <dd><RegionLoot :catalog="catalog" :region-id="regionId" :reward="loot" /></dd>
      </template>
      <template v-for="row in catalog.world.exploration" :key="row.event">
        <dt>{{ row.event }} · 探索 {{ row.chance }}%</dt><dd><RegionLoot :catalog="catalog" :region-id="regionId"
          :reward="{ herb: row.herb, beast: row.beast, catalysts: [row.common], stones: row.stoneUnits * tier.stoneRate, food: row.food }" /></dd>
      </template>
    </dl>
    <p>普通魔兽有 {{ catalog.world.normalFoodChance }}% 概率掉一份<MaterialIcon kind="food" />兽粮。寻珍丹可额外获得 {{ catalog.world.treasureBeast }} 份<MaterialIcon kind="beast" :realm="regionId" />{{ tier.beastName }}。</p>
    <p>首领全队另抽一次药引：<span v-for="(chance, i) in catalog.world.eliteCatalystOdds" :key="i"><template v-if="i">、<MaterialIcon kind="catalyst" :grade="i" />{{ catalog.catalysts[i] }}</template><template v-else>无额外药引</template> {{ chance }}%</span>。</p>
    <small>首领战利品按有效伤害分配，单件兽粮和高品药引按伤害占比抽取归属。</small>
  </details>
</template>
<style scoped>
.bestiary-name { display: flex; align-items: center; gap: .5rem; font-weight: 600; }
.bestiary-name img { object-fit: contain; }
</style>
