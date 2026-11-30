<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, ref } from 'vue'
import type { CultivationCatalog } from '@/api/v3-cultivation'
import MaterialIcon from './MaterialIcon.vue'
import RegionLoot from './RegionLoot.vue'
import { materialDescription } from './materialDescription'
import { monsterDropDescription } from './monsterDrops'

const props = defineProps<{ catalog: CultivationCatalog; regionId: number }>()
const sources = [['normal', '普通魔兽'], ['elite', '区域首领'], ['encounter', '奇遇']] as const
const source = ref<typeof sources[number][0]>('normal')
const area = computed(() => props.catalog.world.regions.find(r => r.id === props.regionId))
const tier = computed(() => props.catalog.realms.find(r => r.id === props.regionId))
const monsterSource = computed(() => area.value && (source.value === 'elite'
  ? area.value.name + ' · ' + area.value.eliteName + '全队奖池，按有效伤害分配。'
  : area.value.name + ' · ' + area.value.ordinaryName + '的基础掉落。'))
const monsterLoot = computed(() => source.value === 'elite' ? area.value?.eliteLoot : area.value?.ordinaryLoot)
const patrolReagents = ['dew', 'grit'] as const
</script>

<template>
  <div v-if="area && tier" class="drop-guide">
    <div class="drop-picker" role="group" aria-label="掉落来源">
      <button v-for="[id, label] in sources" :key="id" type="button" :aria-pressed="source === id" @click="source = id">{{ label }}</button>
    </div>

    <div v-if="source !== 'encounter' && monsterLoot" :key="regionId + source" class="monster-drops">
      <header class="drop-enemy" tabindex="0" :data-item-name="source === 'normal' ? area.ordinaryName : area.eliteName" :aria-description="monsterDropDescription(catalog, regionId, source)">
        <img v-if="regionId >= 0 && regionId < 9" :src="cultivationImage('monster-' + regionId + '-' + source + '.webp')"
          width="54" height="54" loading="lazy" alt="">
        <div><h3>{{ source === 'normal' ? area.ordinaryName : area.eliteName }}</h3>
          <small>{{ source === 'normal' ? '击败后可领取的基础掉落' : '全队奖池 · 按有效伤害分配' }}</small></div>
      </header>
      <RegionLoot ledger :catalog="catalog" :region-id="regionId" :source="monsterSource" :reward="monsterLoot" />

      <details v-if="source === 'normal'" class="drop-rules">
        <summary>额外掉落</summary>
        <p tabindex="0" data-item-name="灵宠兽粮" :aria-description="area.ordinaryName + '有 ' + catalog.world.normalFoodChance + '% 概率掉落一份。' + materialDescription(catalog, 'food', regionId)"><MaterialIcon kind="food" /> 灵宠兽粮 ×1 · {{ catalog.world.normalFoodChance }}% 概率</p>
        <p tabindex="0" :data-item-name="tier.beastName" :aria-description="'寻珍丹触发时额外获得 ' + catalog.world.treasureBeast + ' 份。' + materialDescription(catalog, 'beast', regionId)"><MaterialIcon kind="beast" :realm="regionId" /> {{ tier.beastName }} ×{{ catalog.world.treasureBeast }} · 寻珍丹触发时追加</p>
      </details>
      <details v-else class="drop-rules">
        <summary>高品药引概率与分配</summary>
        <p>全队另抽一次，抽中的药引和单份兽粮各按伤害占比抽给一人。</p>
        <ul class="draw-odds">
          <li v-for="(chance, i) in catalog.world.eliteCatalystOdds" :key="i" :tabindex="i ? 0 : undefined"
            :data-item-name="i ? catalog.catalysts[i] ?? '药引' : undefined"
            :aria-description="i ? area.eliteName + '全队另抽一次，' + chance + '% 概率。' + materialDescription(catalog, 'catalyst', regionId, i) : undefined">
            <span><MaterialIcon v-if="i" kind="catalyst" :grade="i" />{{ i ? catalog.catalysts[i] ?? '药引' : '无额外药引' }}</span>
            <strong>{{ chance }}%</strong>
          </li>
        </ul>
      </details>
    </div>

    <p v-else-if="source !== 'encounter'">该区域的掉落资料暂不可用。</p>
    <div v-else-if="catalog.world.exploration.length" :key="regionId" class="encounter-drops">
      <p>独行遇到奇遇后，各事件的基础概率</p>
      <details v-for="row in catalog.world.exploration" :key="row.event">
        <summary>{{ row.event }} <strong>{{ row.chance }}%</strong></summary>
        <RegionLoot ledger :catalog="catalog" :region-id="regionId" :source="area.name + ' · ' + row.event + '，独行奇遇基础概率 ' + row.chance + '%。'"
          :reward="{ herb: row.herb, beast: row.beast, catalysts: [row.common], stones: row.stoneUnits * tier.stoneRate, food: row.food }" />
      </details>
    </div>
    <p v-else>暂无奇遇掉落资料。</p>
    <details v-if="tier.reagents" class="drop-rules">
      <summary>本图巡猎药材</summary>
      <p v-for="kind in patrolReagents" :key="kind" tabindex="0" :data-item-name="tier.reagents[kind]" :aria-description="materialDescription(catalog, kind, regionId)">
        <MaterialIcon :kind="kind" :realm="regionId" /> {{ tier.reagents[kind] }}
        <template v-if="kind === 'dew' ? catalog.hunt.dewHours : catalog.hunt.gritHours"> · 每 {{ kind === 'dew' ? catalog.hunt.dewHours : catalog.hunt.gritHours }} 个有效巡猎小时 1 份</template>
      </p>
    </details>
  </div>
  <p v-else>该区域的掉落资料暂不可用。</p>
</template>

<style scoped>
.drop-picker { display: flex; padding: .2rem; border-radius: .45rem; background: var(--fp-surface-subtle); }
.drop-picker button {
  flex: 1; min-width: 0; min-height: 2.55rem; padding: .3rem .15rem; border: 1px solid transparent;
  color: var(--cult-reading); background: transparent; font-size: .9rem;
}
.drop-picker button[aria-pressed=true] { background: var(--fp-card); color: var(--cult-ink); border-color: var(--cult-line); font-weight: 650; }
.drop-enemy { display: flex; align-items: center; gap: .65rem; margin-block: .65rem .45rem; }
.drop-enemy img { object-fit: contain; flex: none; }
.drop-enemy h3 { margin: 0; font-size: 1.15rem; }
.drop-enemy small, .encounter-drops > p { margin: .15rem 0 0; color: var(--cult-reading); font-size: .85rem; }
.drop-guide details { margin: 0; }
.drop-guide summary { padding: .55rem 0; line-height: 1.4; }
.drop-rules { font-size: .88rem; }
.drop-rules p { margin: .3rem 0 .4rem; }
.draw-odds { margin: .2rem 0; padding: 0; list-style: none; }
.draw-odds li { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .2rem 0; }
.draw-odds img { margin-inline-end: .25rem; }
.draw-odds strong, .encounter-drops strong { font-variant-numeric: tabular-nums; }
.encounter-drops > p { margin-block: .8rem .3rem; }
.encounter-drops details + details { border-block-start: 1px solid var(--cult-line); }
.encounter-drops summary strong { float: right; color: var(--cult-jade); }
@media (pointer: coarse) {
  .drop-picker button, .drop-guide summary { box-sizing: border-box; min-height: 44px; }
}
@media (max-width: 420px) and (max-height: 640px) {
  .drop-enemy { margin-block: .35rem .25rem; }
  .drop-enemy img { width: 42px; height: 42px; }
}
</style>
