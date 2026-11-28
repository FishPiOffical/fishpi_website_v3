<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { readCultivationSpar, type CultivationCatalog, type CultivationState, type CultivationSpar } from '@/api/v3-cultivation'
import GearIcon from './GearIcon.vue'
import { gearItemDescription } from './gearDetails'
import PetBattleHelp from './PetBattleHelp.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; initial: string }>()
const items = computed(() => props.catalog.gear.items.filter(i => ['weapon','robe','relic'].includes(i.slot) && i.minRealm <= props.player.realm))
const item = ref(items.value.find(i => i.id === props.initial)?.id ?? items.value[0]?.id ?? '')
const target = ref('normal'), seal = ref('attack'), result = shallowRef<CultivationSpar | null>(null)
const candidate = computed(() => items.value.find(i => i.id === item.value))
const candidateDetail = computed(() => candidate.value && gearItemDescription(props.catalog, props.player, candidate.value))
const region = computed(() => props.catalog.world.regions.find(r => r.id === props.player.realm))
const trialTier = computed(() => {
  const i = candidate.value
  if (!i) return ''
  const held = props.player.gear.owned.find(o => o.id === i.id)
  const tier = held?.realm ?? (i.source === 'craft' ? props.player.realm : i.minRealm)
  return props.catalog.realms.find(r => r.id === tier)?.name
})
const pending = ref(false), error = ref('')
let active: AbortController | undefined
function clear() { active?.abort(); active = undefined; pending.value = false; error.value = ''; result.value = null }
watch([item, target, seal, () => props.player], clear, { flush: 'sync' })
onBeforeUnmount(clear)
async function compare() {
  clear()
  const request = new AbortController()
  active = request; pending.value = true
  try {
    const report = await readCultivationSpar(item.value, target.value, seal.value, request.signal)
    if (active === request) result.value = report
  } catch (e) {
    if (active === request) error.value = e instanceof Error ? e.message : '试打失败，请重试'
  } finally { if (active === request) pending.value = false }
}
</script>
<template>
  <section class="cult-panel spar"><h2>试剑台</h2>
    <p>同一只模拟魔兽，分别用当前装配和试用装备从满血开打。两次都可按自己的设置使用模拟回春丹，试打不消耗库存。</p>
    <form aria-label="试剑配置" @submit.prevent="compare">
      <div class="contenders">
        <div><label :data-item-name="candidate?.name" :data-item-detail="candidateDetail">
          <span class="contender-art"><GearIcon v-if="candidate" :item="candidate" :catalog="catalog" /></span>
          试用器物<select v-model="item" name="item" :aria-description="candidateDetail"><option v-for="i in items" :key="i.id" :value="i.id">{{ i.name }}</option></select></label></div>
        <div><div class="contender-art"><img v-if="region && region.id >= 0 && region.id < 9" :src="'/images/cultivation/monster-' + region.id + '-' + target + '.webp'" alt="" width="112" height="92" loading="lazy" decoding="async"></div>
          <label>模拟魔兽<select v-model="target" name="target"><option value="normal">本境普通魔兽</option><option value="elite">本境区域精英</option></select></label>
          <small v-if="region">{{ target === 'elite' ? region.eliteName : region.ordinaryName }}</small></div>
      </div>
      <label v-if="item === 'tide-seal' || player.gear.active === 'tide-seal'">潮印蓄满后<select v-model="seal" name="seal"><option value="attack">放印出击</option><option value="guard">结印护身</option></select></label>
      <p v-if="candidate">试用{{ trialTier }}阶{{ candidate.name }}{{ candidate.technique ? '，本场激活其专属战技' : '' }}。</p>
      <button class="cult-primary" :disabled="pending || !item">{{ pending ? '正在试打…' : '免费试打' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="result" role="status"><div tabindex="0" role="region" aria-label="试剑战报" class="cult-scroll report">
      <table><caption>{{ result.monsterName }} · 气血 {{ result.monsterHp }}</caption>
        <thead><tr><th scope="col">战报</th><th scope="col">当前装配</th><th scope="col">{{ candidate?.name }}</th></tr></thead>
        <tbody>
          <tr><th scope="row">结果</th><td>{{ result.current.won ? '击败魔兽' : '力竭' }}</td><td>{{ result.candidate.won ? '击败魔兽' : '力竭' }}</td></tr>
          <tr><th scope="row">有效出招</th><td>{{ result.current.hits }}</td><td>{{ result.candidate.hits }}</td></tr>
          <tr><th scope="row">遭到反击</th><td>{{ result.current.counters }}</td><td>{{ result.candidate.counters }}</td></tr>
          <tr><th scope="row">有效伤害</th><td>{{ result.current.totalDamage }}</td><td>{{ result.candidate.totalDamage }}</td></tr>
          <tr><th scope="row">累计承伤</th><td>{{ result.current.damageTaken }}</td><td>{{ result.candidate.damageTaken }}</td></tr>
          <tr><th scope="row">剩余气血</th><td>{{ result.current.remainingHp }}</td><td>{{ result.candidate.remainingHp }}</td></tr>
          <tr><th scope="row">魔兽余血</th><td>{{ result.current.monsterRemainingHp }}</td><td>{{ result.candidate.monsterRemainingHp }}</td></tr>
          <tr v-if="result.current.petReport || result.candidate.petReport"><th scope="row">灵宠特长</th>
            <td><PetBattleHelp v-if="result.current.petReport" :report="result.current.petReport" /></td>
            <td><PetBattleHelp v-if="result.candidate.petReport" :report="result.candidate.petReport" /></td></tr>
        </tbody>
      </table>
    </div></div>
  </section>
</template>
<style scoped>
.contenders { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(.65rem, 3vw, 1.8rem); }
.contender-art { display: grid; place-items: center; --gear-width: 7rem; min-block-size: 6rem; background: radial-gradient(ellipse at center, #82a89322, transparent 72%); }
.contender-art img { object-fit: contain; max-inline-size: 100%; block-size: 5.75rem; }
.contenders label { margin-block: .5rem; }
.report { margin-block-start: 1.5rem; }
.report td { font-variant-numeric: tabular-nums; }
.report td:last-child { background: var(--fp-primary-soft); }
@media (pointer: coarse) {
  .spar :is(button, select) { min-block-size: 44px; }
}
</style>
