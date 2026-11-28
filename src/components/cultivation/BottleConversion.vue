<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import { cultivationPillName, inventoryPillName } from './inventoryPill'
import { formatDateTime } from '@/utils/time'
import PillIcon from './PillIcon.vue'
const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const directory = computed(() => props.catalog.artifacts)
const state = computed(() => props.player.artifacts)
const owned = computed(() => state.value?.owned.includes('bottle'))
const inputKey = (item: { realm: number; pill: string; grade: number }) => [item.realm, item.pill, item.grade].join('/')
const stacks = computed(() => {
  const choices = props.player.inventory.filter(s => s.quantity > 0 && (s.grade === 2 || s.grade === 3) && props.catalog.pills.some(p => p.id === s.pill))
  const keys = new Set(choices.map(inputKey))
  for (const recipe of props.catalog.pills) {
    for (const grade of [2, 3]) {
      const sample = { realm: props.player.realm, pill: recipe.id, grade, quantity: 0 }
      if (!keys.has(inputKey(sample))) choices.push(sample)
    }
  }
  return choices
})
const picked = ref('')
const source = computed(() => stacks.value.find(row => inputKey(row) === picked.value) ?? stacks.value[0])
const recipe = computed(() => props.catalog.pills.find(p => p.id === source.value?.pill))
const realm = computed(() => props.catalog.realms.find(r => r.id === source.value?.realm))
const cost = computed(() => (realm.value?.stoneRate ?? 0) * (directory.value?.bottleFeeUnits ?? 0))
const charges = computed(() => source.value?.grade === 2 ? 2 : 1)
const benefit = (grade: number) => source.value?.realm === 0 && source.value?.pill === 'entry' ? '首次筑基固定成功' : recipe.value?.effectLabels[grade]
const currentEffect = computed(() => {
  const s = source.value
  if (!s || s.realm !== props.player.realm || !['qi', 'spirit', 'guard', 'violet'].includes(s.pill)) return
  return props.player.previews.find(row => row.pill === s.pill && row.grade === 4)?.detail
})
const unavailable = computed(() => {
  if (!source.value?.quantity) return '行囊里还没有这枚丹药'
  if ((state.value?.bottleCharges ?? 0) < charges.value) return '瓶息不足'
  if (props.player.stones < cost.value) return '灵石不足'
  return ''
})
function convert() {
  const s = source.value
  if (!s || !realm.value || props.locked || !owned.value || unavailable.value) return
  emit('command', { action: 'artifact-convert', realm: s.realm, pill: s.pill, grade: s.grade })
}
</script>
<template>
  <form v-if="source && directory && state && recipe && realm" class="bottle-work" aria-labelledby="bottle-work-title" @submit.prevent="convert">
    <h4 id="bottle-work-title">{{ owned ? '点化丹药' : '预演丹药点化' }}</h4>
    <label>原丹 <select name="source" :value="inputKey(source)" @change="picked = ($event.target as HTMLSelectElement).value">
      <option v-for="s in stacks" :key="inputKey(s)" :value="inputKey(s)">{{ inventoryPillName(catalog, s) }} · 持有 {{ s.quantity }}</option>
    </select></label>
    <div class="bottle-comparison">
      <div><PillIcon :pill="source.pill" :grade="source.grade" /><strong>{{ catalog.grades[source.grade] }}</strong><span>{{ benefit(source.grade) }}</span></div>
      <b aria-hidden="true">→</b>
      <div><PillIcon :pill="source.pill" :grade="4" /><strong>神品{{ cultivationPillName(catalog, source.pill, source.realm) }}</strong><span>{{ benefit(4) }}</span></div>
    </div>
    <small v-if="currentEffect">当前角色 · 神品{{ cultivationPillName(catalog, source.pill, source.realm) }} · {{ currentEffect }}</small>
    <small>本次用一枚原丹、{{ charges }} 次瓶息和 {{ cost.toLocaleString('zh-CN') }} 灵石。每 {{ directory.bottleChargeHours }} 小时恢复一次瓶息。</small>
    <template v-if="owned">
      <small>瓶息 {{ state.bottleCharges }} / {{ directory.bottleMaxCharges }} · 灵石 {{ player.stones.toLocaleString('zh-CN') }}<template v-if="state.nextBottleChargeAt"> · 下次恢复 {{ formatDateTime(state.nextBottleChargeAt) }}</template></small>
      <button type="submit" :disabled="locked || !!unavailable">{{ unavailable || '确认点化一枚' }}</button>
    </template>
  </form>
</template>
<style scoped>
.bottle-work { display: grid; justify-items: start; gap: .55rem; border-top: 1px solid var(--cult-line); padding-block: .8rem; }
.bottle-work h4 { margin: 0; font: 650 1.1rem var(--cult-display); }
.bottle-work select { max-width: 100%; }
.bottle-comparison { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: .65rem; }
.bottle-comparison div { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: .1rem .35rem; }
.bottle-comparison span:last-child { grid-column: 1/-1; font-size: .88rem; }
</style>
