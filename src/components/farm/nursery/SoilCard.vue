<script setup lang="ts">
import { computed } from 'vue'
import type { Farm } from '@/api/v3-farm'
import { soils, type Nursery } from '@/api/v3-farm-nursery'
import { useFarmStore } from '@/stores/farm'
import FarmArt from '../FarmArt.vue'

const props = defineProps<{ farm: Farm; nursery: Nursery; plot: number }>()
defineEmits<{ warehouse: [] }>()
const store = useFarmStore()
const land = computed(() => props.nursery.soil[props.plot - 1]!)
const previous = computed(() => props.farm.crops.find(c => c.id === land.value.previous))
const stable = computed(() => props.nursery.lines.filter(l => l.grown === 2))
const occupied = computed(() => !!props.farm.beds[props.plot - 1])
const next = computed(() => soils[land.value.rank + 1])
const need = computed(() => {
  const s = land.value
  if (s.rank === 3) return '黑土可试育全部等级，地牌只给自己看。'
  if (s.need) return s.need
  if (occupied.value) return '收获后可以改良这块田'
  if (s.cost > props.farm.fertilizer) return '还差 ' + (s.cost - props.farm.fertilizer) + ' 袋肥料'
  return ''
})
function upgrade() {
  const { rank, cost } = land.value
  if (need.value || occupied.value) return
  const fee = cost ? '使用 ' + cost + ' 袋肥料' : '使用全场唯一的免费改良机会'
  void store.submit('soil-upgrade', { plot: props.plot, rank, cost }, {
    title: '改良第 ' + props.plot + ' 块地', message: fee + '，把' + soils[rank] + '改成' + next.value + '。土质会一直保留。',
  })
}
function change(event: Event) {
  const select = event.target as HTMLSelectElement
  const crop = select.value
  select.value = land.value.sign
  if (crop !== land.value.sign) void store.submit('plot-sign', { plot: props.plot, crop })
}
</script>

<template>
  <section class="soil-card" aria-label="地块改良">
    <div class="town-row">
      <span class="soil-title" :data-rank="land.rank"><i aria-hidden="true"></i>{{ soils[land.rank] }}</span>
      <span class="previous"><FarmArt v-if="previous" :name="previous.id" />{{ previous ? '上茬 ' + previous.name : '尚无前茬' }}</span>
      <button v-if="!need" type="button" class="improve" :disabled="store.blocked" @click="upgrade">
        {{ land.cost ? land.cost + ' 袋肥' : '免费' }}升{{ next }}
      </button>
    </div>
    <div class="town-row">
      <small>收过 {{ land.kinds }} 种 · 累计 {{ land.days }} 天</small>
      <details>
        <summary>改良条件</summary>
        <p>每块田单独记，按北京时间数收获日，不必连续。记录满 6 种、18 天后封顶。</p>
        <p>沃土可试育 1、2 级。首块收一次免费，其余收 2 种，交 2 袋肥。</p>
        <p>红土增加 3、4 级。农场 10 级，这块田累计 4 种、7 天，交 6 袋肥。</p>
        <p>黑土增加 5 级和地牌。农场 20 级，留种 1 个变种，此地累计 6 种、18 天，交 12 袋肥。</p>
      </details>
    </div>
    <small v-if="need">{{ need }}
      <button v-if="land.cost > farm.fertilizer" type="button" class="town-link" @click="$emit('warehouse')">去堆肥</button>
    </small>
    <label v-if="land.rank === 3 && stable.length" class="town-row">私人地牌
      <select :value="land.sign" :disabled="store.blocked" @change="change">
        <option value="">不挂地牌</option><option v-for="l in stable" :key="l.crop" :value="l.crop">{{ l.variant }}</option>
      </select>
    </label>
  </section>
</template>

<style scoped>
.soil-card { background: color-mix(in srgb, var(--town-plain) 90%, transparent); border: 1px solid var(--town-line); border-radius: 12px; padding: 9px 11px; display: grid; gap: 5px; }
.soil-card > .town-row { flex-wrap: wrap; gap: 2px 7px; }
.soil-title, .previous { display: inline-flex; align-items: center; gap: 4px; font-weight: 750; }
.previous { font-size: 12px; color: var(--town-muted); }
.previous .farm-art { width: 23px; }
.soil-title i { display: inline-block; width: 23px; height: 14px; border-radius: 3px; background: repeating-linear-gradient(125deg,#fff4 0 2px,transparent 2px 5px),#b8753c; box-shadow: 0 2px 0 #744328; }
[data-rank="1"] i { background-color: #8b5322; }
[data-rank="2"] i { background-color: #b23e22; }
[data-rank="3"] i { background-color: #443230; }
.improve { border-radius: 7px; padding: 7px; color: #fff; background: #1c6855; font-weight: 700; font-size: 13px; }
.soil-card summary { color: var(--town-green); cursor: pointer; font-size: 13px; }
.soil-card details[open] { width: 100%; font-size: 13px; }
.soil-card select { padding: 6px; border: 1px solid var(--town-line); color: var(--town-ink); background: var(--town-plain); border-radius: 8px; }
</style>
