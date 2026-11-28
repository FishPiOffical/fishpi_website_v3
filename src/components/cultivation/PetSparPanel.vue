<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { readCultivationPetSpar, type CultivationCatalog, type CultivationState,
  type CultivationPetSpar, type CultivationSparScenario } from '@/api/v3-cultivation'
import PetBattleHelp from './PetBattleHelp.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState }>()
const region = ref(0)
const scenario = ref<CultivationSparScenario>('normal')
const regions = computed(() => props.catalog.world.regions.filter(r => r.id <= props.player.realm))
const area = computed(() => regions.value.find(r => r.id === region.value))
const tier = computed(() => props.catalog.realms.find(r => r.id === region.value))
const result = shallowRef<CultivationPetSpar | null>(null)
const pending = ref(false), error = ref('')
let active: AbortController | undefined
function clear() {
  active?.abort()
  active = undefined
  pending.value = false
  error.value = ''
  result.value = null
}
const loadout = computed(() => {
  const { realm, maxHp, gear, autoheal, inventory } = props.player
  return JSON.stringify([realm, maxHp, gear.equipped.weapon, gear.equipped.robe, gear.equipped.relic,
    gear.active, gear.owned.filter(i => [gear.equipped.weapon, gear.equipped.robe, gear.equipped.relic].includes(i.id)),
    autoheal, inventory.filter(i => i.pill === 'heal')])
})
watch([region, scenario, loadout], clear, { flush: 'sync' })
onBeforeUnmount(clear)
async function compare() {
  if (pending.value || !area.value) return
  clear()
  const request = new AbortController()
  active = request
  pending.value = true
  try {
    const report = await readCultivationPetSpar(region.value, scenario.value, request.signal)
    if (active === request) result.value = report
  } catch (e) {
    if (active === request) error.value = e instanceof Error ? e.message : '灵宠对练失败，请重试'
  } finally {
    if (active === request) pending.value = false
  }
}
function speciesName(species: string) {
  return species === 'solo' ? '独行' : props.catalog.petSpecialties?.find(s => s.species === species)?.speciesName ?? species
}
</script>
<template>
  <section class="cult-panel pet-spar">
    <h2>灵宠对练</h2>
    <p>用当前装配独行一次，再分别带四种灵宠迎战。每次人物满血，沿用自动回春设置，全程不喂食，派小鱼从零蓄势。试打没有掉落，摸摸獭可在真实领奖时换料。</p>
    <form class="cult-inline" aria-label="灵宠对练配置" @submit.prevent="compare">
      <label>对练地图<select v-model="region"><option v-for="r in regions" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
      <label>对练场景<select v-model="scenario">
        <option value="normal">小怪 · {{ area?.ordinaryName }}</option>
        <option value="full">满血首领 · {{ area?.eliteName }}</option>
        <option value="wounded">残血首领 · {{ area?.eliteName }}（25% 气血）</option>
      </select></label>
      <button class="cult-primary" :disabled="pending || !area">{{ pending ? '正在对练…' : '灵宠免费对练' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <small v-if="result" class="scroll-hint">左右滑动战报可查看伤害和余血。</small>
    <div v-if="result" class="cult-scroll pet-report" role="region" aria-label="灵宠对练战报" tabindex="0">
      <table><caption>{{ result.monsterName }} · 开战气血 {{ result.monsterHp }} / {{ result.monsterMaxHp }}</caption>
        <thead><tr><th scope="col">同行</th><th scope="col">特长实效</th><th scope="col">结果</th><th scope="col">出招</th>
          <th scope="col">反击</th><th scope="col">有效伤害</th><th scope="col">承伤</th><th scope="col">人物余血</th><th scope="col">魔兽余血</th></tr></thead>
        <tbody><tr v-for="row in result.reports" :key="row.species">
          <th scope="row">{{ speciesName(row.species) }}</th>
          <td><PetBattleHelp v-if="row.petReport" :report="row.petReport" :realm="tier" omit-name /><span v-else>{{ row.species === 'solo' ? '独行基准' : '未记录' }}</span></td>
          <td>{{ row.won ? '击败' : '力竭' }}</td><td>{{ row.hits }}</td><td>{{ row.counters }}</td><td>{{ row.totalDamage }}</td>
          <td>{{ row.damageTaken }}</td><td>{{ row.remainingHp }}</td><td>{{ row.monsterRemainingHp }}</td>
        </tr></tbody>
      </table>
    </div>
  </section>
</template>
<style scoped>
.pet-spar { container-type: inline-size; }
.pet-spar .scroll-hint { display: none; }
@container (width < 41rem) { .pet-spar .scroll-hint { display: block; } }
.pet-report table { min-inline-size: 41rem; }
.pet-report td:nth-child(2) { min-width: 9em; max-width: 17em; }
.pet-report th { white-space: nowrap; }
.pet-report :deep(small) { font-size: inherit; }
.pet-report thead th { position: sticky; inset-block-start: 0; background: var(--fp-surface-subtle); }
.pet-report tr > th:first-child { position: sticky; inset-inline-start: 0; z-index: 1; background: var(--fp-card); }
.pet-report thead th:first-child { z-index: 2; }
.pet-report:focus-visible { outline: 2px solid var(--fp-primary); }
</style>
