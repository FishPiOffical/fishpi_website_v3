<script setup lang="ts">
import type { Crop, Farm } from '@/api/v3-farm'
import type { FarmMix, SeedCounts } from '@/api/v3-farm-mix'
import { useFarmStore } from '@/stores/farm'
import FarmArt from './FarmArt.vue'
import { describe, total } from './mix'

const props = defineProps<{ farm: Farm; plans: FarmMix['plans']; draft: SeedCounts; crops: Crop[]; limit: number }>()
const emit = defineEmits<{ apply: [counts: SeedCounts]; close: [] }>()
const store = useFarmStore()
function usable(plan: SeedCounts) {
  return total(plan) <= props.limit && Object.keys(plan).every(id => props.crops.some(c => c.id === id))
}
async function save(slot: number, previous: SeedCounts | null) {
  if (!total(props.draft)) return
  const title = '覆盖种法 ' + slot
  const confirm = previous ? { title, message: '将「' + describe(props.farm.crops, previous) + '」替换为「'
    + describe(props.farm.crops, props.draft) + '」。' } : undefined
  if (await store.submit('plan-save', { slot, counts: props.draft }, confirm)) emit('close')
}
function remove(slot: number, plan: SeedCounts) {
  void store.submit('plan-remove', { slot }, {
    title: '删除种法 ' + slot, message: '从手记中删去「' + describe(props.farm.crops, plan) + '」？田里的作物会保留。',
  })
}
</script>

<template>
  <section class="town-col plan-book" aria-label="我的种法">
    <div class="town-row">
      <h3>我的种法</h3>
      <button type="button" class="town-link" @click="emit('close')">继续调配</button>
    </div>
    <p class="town-small">{{ total(draft) ? '本次试排　' + describe(crops, draft) : '调好数量后就能保存。套用只会填入数量。' }}</p>
    <div v-for="(plan, i) in plans" :key="i" class="plan town-line">
      <strong>种法 {{ i + 1 }}</strong>
      <template v-if="plan">
        <span class="ingredients">
          <span v-for="c in farm.crops.filter(c => plan[c.id])" :key="c.id">
            <FarmArt :name="c.id" />{{ c.name }} × {{ plan[c.id] }}
          </span>
        </span>
        <div class="town-row">
          <button type="button" class="town-secondary" :disabled="!usable(plan) || store.blocked" @click="emit('apply', { ...plan })">
            {{ usable(plan) ? '套用' : '本轮不适用' }}
          </button>
          <button type="button" class="town-link" :disabled="!total(draft) || store.blocked" @click="save(i + 1, plan)">覆盖</button>
          <button type="button" class="town-link remove" :disabled="store.blocked" @click="remove(i + 1, plan)">删除</button>
        </div>
      </template>
      <div v-else class="town-row">
        <small>还空着</small>
        <button type="button" class="town-secondary" :disabled="!total(draft) || store.blocked" @click="save(i + 1, null)">保存到这里</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.plan { display: grid; gap: 6px; }
.ingredients { display: flex; flex-wrap: wrap; gap: 5px 10px; }
.ingredients > span { display: inline-flex; gap: 4px; align-items: center; font-size: 13px; }
.ingredients .farm-art { width: 25px; }
.plan-book button { min-height: 44px; min-width: 44px; }
.plan-book button:disabled { opacity: .52; }
.plan .remove { color: var(--town-danger); }
</style>
