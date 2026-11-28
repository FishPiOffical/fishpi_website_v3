<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { readCultivationMyPetSpar, readCultivationPetSpar, type CultivationCatalog, type CultivationState,
  type CultivationMyPetSpar, type CultivationPetSpar, type CultivationSparScenario } from '@/api/v3-cultivation'
import PathBattleHelp from './PathBattleHelp.vue'
import PetBattleHelp from './PetBattleHelp.vue'
import PetGrowthDetails from './PetGrowthDetails.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState }>()
const region = ref(0)
const scenario = ref<CultivationSparScenario>('normal')
const comparison = ref<'species' | 'mine'>('species')
const groupName = useId()
const supportsMine = computed(() => props.catalog.petSpecialties?.some(s => s.combatSkill && s.fieldSkill))
const regions = computed(() => props.catalog.world.regions.filter(r => r.id <= props.player.realm))
const area = computed(() => regions.value.find(r => r.id === region.value))
const tier = computed(() => props.catalog.realms.find(r => r.id === region.value))
const result = shallowRef<CultivationPetSpar | CultivationMyPetSpar | null>(null)
const mine = computed(() => result.value && 'comparison' in result.value ? result.value : null)
const pet = computed(() => mine.value ? mine.value.companion : props.player.world.companion)
const rows = computed(() => {
  const value = result.value
  if (!value) return []
  if ('reports' in value) return value.reports.map(row => ({ label: speciesName(row.species), stats: row, solo: row.species === 'solo' }))
  if (!value.base || !value.trained) return []
  return [{ label: '物种基础', stats: value.base, solo: false }, { label: '家园养成后', stats: value.trained, solo: false }]
})
const pending = ref(false), error = ref('')
const canCompare = computed(() => !!area.value && !pending.value && (comparison.value !== 'mine' || pet.value !== null))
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
    props.player.path, gear.activeInstance, gear.equippedInstances, gear.equipped, gear.active, gear.owned.filter(i => Object.values(gear.equipped).includes(i.id)),
    autoheal, inventory.filter(i => i.pill === 'heal')])
})
const homeState = computed(() => comparison.value === 'mine' ? JSON.stringify(props.player.world.companion) : '')
watch([region, scenario, comparison, homeState, loadout], clear, { flush: 'sync' })
watch(supportsMine, enabled => { if (!enabled) comparison.value = 'species' }, { flush: 'sync' })
onBeforeUnmount(clear)
async function compare() {
  if (!canCompare.value) return
  clear()
  const request = new AbortController()
  active = request
  pending.value = true
  try {
    const read = comparison.value === 'mine' ? readCultivationMyPetSpar : readCultivationPetSpar
    const report = await read(region.value, scenario.value, request.signal)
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
    <fieldset v-if="supportsMine" class="cult-choices"><legend>对练对象</legend>
      <label><input v-model="comparison" :name="groupName" type="radio" value="species">独行和四种灵宠</label>
      <label><input v-model="comparison" :name="groupName" type="radio" value="mine">我的灵宠</label>
    </fieldset>
    <p v-if="comparison === 'species'">用当前装配独行一次，再分别带四种灵宠迎战。</p>
    <template v-else-if="pet">
      <h3>{{ pet.name }} · {{ speciesName(pet.species) }}</h3>
      <p>同一只灵宠、同一套装备，分别用物种基础与家园养成后的特长出战。</p>
      <PetGrowthDetails v-if="pet.growth" :growth="pet.growth" :species="pet.species" />
    </template>
    <p v-else-if="comparison === 'mine' && pet === null">家园里还没有灵宠。<RouterLink to="/pets">去宠物家园领养</RouterLink></p>
    <p v-if="comparison === 'species' || pet">每次人物满血，沿用自动回春设置，全程不喂食，派小鱼从零蓄势。试打没有掉落。</p>
    <form class="cult-inline" aria-label="灵宠对练配置" @submit.prevent="compare">
      <label>对练地图<select v-model="region"><option v-for="r in regions" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
      <label>对练场景<select v-model="scenario">
        <option value="normal">小怪 · {{ area?.ordinaryName }}</option>
        <option value="full">满血首领 · {{ area?.eliteName }}</option>
        <option value="wounded">残血首领 · {{ area?.eliteName }}（25% 气血）</option>
      </select></label>
      <button class="cult-primary" :disabled="!canCompare">{{ pending ? '正在对练…' : '灵宠免费对练' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <small v-if="rows.length" class="scroll-hint">左右滑动战报可查看伤害和余血。</small>
    <div v-if="result && rows.length" class="cult-scroll pet-report" role="region" aria-label="灵宠对练战报" tabindex="0">
      <table><caption>{{ result.monsterName }} · 开战气血 {{ result.monsterHp }} / {{ result.monsterMaxHp }}</caption>
        <thead><tr><th scope="col">{{ comparison === 'mine' ? '养成对照' : '同行' }}</th><th scope="col">特长实效</th><th scope="col">结果</th><th scope="col">出招</th>
          <th scope="col">反击</th><th scope="col">有效伤害</th><th scope="col">承伤</th><th scope="col">人物余血</th><th scope="col">魔兽余血</th></tr></thead>
        <tbody><tr v-for="{ label, stats, solo } in rows" :key="label">
          <th scope="row">{{ label }}</th>
          <td><PetBattleHelp v-if="stats.petReport" :report="stats.petReport" :realm="tier" omit-name /><span v-else>{{ solo ? '独行基准' : '未记录' }}</span><PathBattleHelp v-if="stats.pathReport" :report="stats.pathReport" /></td>
          <td>{{ stats.won ? '击败' : '力竭' }}</td><td>{{ stats.hits }}</td><td>{{ stats.counters }}</td><td>{{ stats.totalDamage }}</td>
          <td>{{ stats.damageTaken }}</td><td>{{ stats.remainingHp }}</td><td>{{ stats.monsterRemainingHp }}</td>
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
