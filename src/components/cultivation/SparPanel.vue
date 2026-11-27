<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { readCultivationSpar, type CultivationCatalog, type CultivationState, type CultivationSpar } from '@/api/v3-cultivation'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; initial: string }>()
const items = computed(() => props.catalog.gear.items.filter(i => ['weapon','robe','relic'].includes(i.slot) && i.minRealm <= props.player.realm))
const item = ref(items.value.find(i => i.id === props.initial)?.id ?? items.value[0]?.id ?? '')
const target = ref('normal'), seal = ref('attack'), result = shallowRef<CultivationSpar | null>(null)
const candidate = computed(() => items.value.find(i => i.id === item.value))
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
  <section class="cult-panel"><h2>试剑台</h2>
    <p>同一只模拟魔兽，分别用当前装配和试用装备从满血开打。两次都可按自己的设置使用模拟回春丹，试打不消耗库存。</p>
    <form aria-label="试剑配置" @submit.prevent="compare">
      <label>试用器物<select v-model="item" name="item"><option v-for="i in items" :key="i.id" :value="i.id">{{ i.name }}</option></select></label>
      <label>模拟魔兽<select v-model="target" name="target"><option value="normal">本境普通魔兽</option><option value="elite">本境区域精英</option></select></label>
      <label v-if="item === 'tide-seal' || player.gear.active === 'tide-seal'">潮印蓄满后<select v-model="seal" name="seal"><option value="attack">放印出击</option><option value="guard">结印护身</option></select></label>
      <p v-if="candidate">试用{{ trialTier }}阶{{ candidate.name }}{{ candidate.technique ? '，本场激活其专属战技' : '' }}。</p>
      <button class="cult-primary" :disabled="pending || !item">{{ pending ? '正在试打…' : '免费试打' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="result" role="status" class="cult-scroll">
      <table><caption>{{ result.monsterName }} · 气血 {{ result.monsterHp }}</caption>
        <thead><tr><th>战报</th><th scope="col">当前装配</th><th scope="col">{{ candidate?.name }}</th></tr></thead>
        <tbody>
          <tr><th scope="row">结果</th><td>{{ result.current.won ? '击败魔兽' : '力竭' }}</td><td>{{ result.candidate.won ? '击败魔兽' : '力竭' }}</td></tr>
          <tr><th scope="row">有效出招</th><td>{{ result.current.hits }}</td><td>{{ result.candidate.hits }}</td></tr>
          <tr><th scope="row">遭到反击</th><td>{{ result.current.counters }}</td><td>{{ result.candidate.counters }}</td></tr>
          <tr><th scope="row">有效伤害</th><td>{{ result.current.totalDamage }}</td><td>{{ result.candidate.totalDamage }}</td></tr>
          <tr><th scope="row">累计承伤</th><td>{{ result.current.damageTaken }}</td><td>{{ result.candidate.damageTaken }}</td></tr>
          <tr><th scope="row">剩余气血</th><td>{{ result.current.remainingHp }}</td><td>{{ result.candidate.remainingHp }}</td></tr>
          <tr><th scope="row">魔兽余血</th><td>{{ result.current.monsterRemainingHp }}</td><td>{{ result.candidate.monsterRemainingHp }}</td></tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
