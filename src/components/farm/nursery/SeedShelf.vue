<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Crop, CropId } from '@/api/v3-farm'
import { families } from '@/api/v3-farm-nursery'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{ crops: Crop[]; current?: CropId; catalog?: boolean; stock?: boolean; ready?: CropId[] }>()
const emit = defineEmits<{ select: [id: CropId] }>()
const enabled = computed(() => props.crops.some(c => c.line))
const showFilters = computed(() => enabled.value && (props.crops.length > 6 || props.catalog))
const family = ref(''), grade = ref(0), period = ref(0), status = ref('')
const refinements = ref(false)
const index = ref(0)
const ranges = [[10, 30], [60, 120], [240, 480], [720, 1440]]
const filters = computed(() => [
  ['open', '已解锁'], [props.stock ? 'stock' : 'seeds', props.stock ? '有收成' : '有种子'], ['season', '正当季'],
  ...(props.ready ? [['ready', '可试育']] : []), ['new', '未发现'], ['grow', '待复种'], ['stable', '已留种'],
  ['fresh', '本周已收'],
])
function accepts(c: Crop) {
  const l = c.line
  if (!l) return true
  if ((family.value && l.family !== family.value) || (grade.value && l.grade !== grade.value)
      || (period.value && !ranges[period.value - 1]!.includes(c.minutes))) return false
  switch (status.value) {
    case 'stock': return !!c.stock
    case 'seeds': return !!c.seeds
    case 'season': return c.inSeason
    case 'ready': return props.ready?.includes(c.id)
    case 'new': return !l.found
    case 'grow': return l.found && l.grown < 2
    case 'stable': return l.grown === 2
    case 'open': return l.unlocked
    case 'fresh': return l.fresh
    default: return true
  }
}
function priority(c: Crop) {
  if (props.catalog) return families.indexOf(c.line!.family) * 10 + c.line!.grade
  if (props.stock) return 0
  if (c.line?.found && c.line.grown < 2) return 0
  if (c.seeds) return 1
  return c.unlocked ? 2 : 3
}
const filtered = computed(() => enabled.value
  ? props.crops.filter(accepts).sort((a, b) => priority(a) - priority(b)) : props.crops)
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 6)))
const items = computed(() => enabled.value ? filtered.value.slice(index.value * 6, index.value * 6 + 6) : filtered.value)
function flip(delta: number) {
  index.value = (index.value + pages.value + delta) % pages.value
  if (props.current && items.value.length && !items.value.some(c => c.id === props.current)) emit('select', items.value[0]!.id)
}
function reset() {
  family.value = ''
  grade.value = period.value = 0
  status.value = ''
}
watch([family, grade, period, status], () => {
  index.value = 0
  flip(0)
})
watch([() => props.current, filtered], ([id, list]) => {
  const pos = list.findIndex(c => c.id === id)
  index.value = pos < 0 ? Math.min(pages.value - 1, index.value) : Math.floor(pos / 6)
  if (showFilters.value && pos < 0 && id && items.value.length) emit('select', items.value[0]!.id)
}, { immediate: true })
</script>

<template>
  <div v-if="showFilters" class="seed-shelf">
    <div class="shelf-filters">
      <select v-model="family" aria-label="种子类别">
        <option value="">全部类别</option><option v-for="f in families" :key="f">{{ f }}</option>
      </select>
      <select v-model="status" aria-label="种子状态">
        <option value="">全部状态</option><option v-for="[k, label] in filters" :key="k" :value="k">{{ label }}</option>
      </select>
      <button type="button" class="shelf-more" :aria-expanded="refinements" :class="{ filtered: grade || period }"
        @click="refinements = !refinements">{{ grade || period ? '已筛选' : '筛选' }}<PetIcon name="chevron" /></button>
    </div>
    <div v-show="refinements" class="shelf-filters">
      <select v-model="grade" aria-label="种子等级">
        <option :value="0">全部等级</option><option v-for="n in 5" :key="n" :value="n">{{ n }} 级</option>
      </select>
      <select v-model="period" aria-label="生长时间">
        <option :value="0">全部时长</option>
        <option v-for="(time, i) in ['10–30 分钟', '1–2 小时', '4–8 小时', '12–24 小时']" :key="time" :value="i + 1">{{ time }}</option>
      </select>
      <button type="button" class="town-link" @click="reset">重置</button>
    </div>
    <slot v-if="items.length" :items="items" />
    <p v-else class="town-small" role="status">没有符合条件的种子。<button type="button" class="town-link" @click="reset">查看全部</button></p>
    <div v-if="pages > 1" class="shelf-pager">
      <button type="button" aria-label="上一页种子" @click="flip(-1)"><PetIcon name="chevron" /></button>
      <small aria-live="polite">{{ index + 1 }} / {{ pages }} 页 · {{ filtered.length }} 种</small>
      <button type="button" aria-label="下一页种子" @click="flip(1)"><PetIcon name="chevron" /></button>
    </div>
  </div>
  <slot v-else :items="crops" />
  <slot v-if="!showFilters || items.some(c => c.id === current)" name="selection" />
</template>

<style scoped>
.seed-shelf { display: grid; gap: 7px; min-width: 0; grid-template-columns: minmax(0,1fr); container: seed-shelf / inline-size; }
.shelf-filters { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)) 65px; gap: 5px; }
.shelf-filters select, .shelf-more, .shelf-pager button {
  font: inherit; font-size: 13px; min-width: 0; padding: 3px 5px; color: var(--town-ink);
  border-radius: 8px; border: 1px solid var(--town-line); background: var(--town-plain); min-height: 33px;
}
.shelf-more, .shelf-pager button, .shelf-pager { display: flex; align-items: center; justify-content: center; }
.shelf-more svg, .shelf-pager svg { width: 16px; height: 16px; }
.shelf-more svg { rotate: 90deg; }
.shelf-more[aria-expanded=true] svg { rotate: -90deg; }
.shelf-more.filtered, .shelf-more[aria-expanded=true] { color: var(--town-green); background: var(--town-tint); }
.shelf-pager { gap: 8px; font-variant-numeric: tabular-nums; }
.shelf-pager button { width: 44px; min-height: 30px; color: var(--town-green); }
.shelf-pager button:first-child svg { rotate: 180deg; }
.shelf-pager small { min-width: 95px; text-align: center; }
/* 窄手记仍需分清四个“全部”，给生长时间比等级多留一点空间。
   只在这里收紧全站 select 为箭头强制预留的 46px。 */
@container seed-shelf (max-width: 306px) {
  .shelf-filters { grid-template-columns: repeat(2,minmax(0,1fr)) 50px; gap: 4px; }
  .shelf-filters + .shelf-filters { grid-template-columns: minmax(0,1fr) minmax(0,1.15fr) 50px; }
  .shelf-filters select {
    padding-inline: 5px 18px !important;
    background-position: right 3px center !important;
  }
  .shelf-more { padding-inline: 1px; font-size: 12px; white-space: nowrap; }
  .shelf-more svg { width: 12px; }
  .shelf-more.filtered svg { display: none; }
}
@container seed-shelf (max-width: 240px) {
  .shelf-filters select { font-size: 12px; }
}
@media (pointer: coarse) {
  .shelf-filters select, .shelf-pager button, .shelf-more { min-height: 41px; }
}
</style>
