<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useFarmStore } from '@/stores/farm'
import type { Farm } from '@/api/v3-farm'
import type { PuzzleSeed } from '@/api/v3-farm-puzzles'
import { seedChoices, seedCost, type SeedRun } from '@/api/v3-farm-seed-fair'
import PetIcon from '@/components/pets/PetIcon.vue'
import FarmArt from '../FarmArt.vue'
import { heirlooms } from '../trial'
import SeedBoard from './SeedBoard.vue'

const props = defineProps<{ farm: Farm; run: SeedRun }>()
const emit = defineEmits<{ step: [step: number] }>()
const store = useFarmStore()
const editing = ref(!props.run.rotated)
const cursor = ref(1)
const draft = ref([...(props.run.rotated ?? props.run.plots)])
const top = ref(0), bottom = ref(0)
const before = computed(() => props.run.plots[cursor.value - 1]!)
const choices = computed(() => seedChoices(before.value))
const changed = computed(() => draft.value.flatMap((id, i) => id === props.run.plots[i] ? [] : [i + 1]))
const unchanged = computed(() => props.run.rotated?.every((id, i) => draft.value[i] === id))
const full = computed(() => changed.value.length === 2 && !changed.value.includes(cursor.value))
const sameColumn = computed(() => !!top.value && top.value + 3 === bottom.value)
const paid = computed(() => seedCost(props.farm.crops, props.run.rotated ?? [], top.value, bottom.value))
const advice = computed(() => {
  if (sameColumn.value) return '两格在同一列，左右挪一格试试。'
  if (!top.value && !bottom.value) return '先从种价高的格子开始试吧。'
  if (!top.value || !bottom.value) return '还差' + (top.value ? '下' : '上') + '排一格。'
  if (paid.value !== props.run.budget) return '还可以少花 ' + (paid.value - props.run.budget!) + '。试试换一格留种。'
  return paid.value === props.run.floor ? '整袋最省！本轮换上的作物会盖金印。' : '这茬已经最省，可以收印了。想拿金印还可以重选后茬。'
})
const done = computed(() => !!top.value && !!bottom.value && !sameColumn.value && paid.value === props.run.budget)

function crop(id: PuzzleSeed) {
  return props.farm.crops.find(c => c.id === id)!
}
function pick(plot: number) {
  if (store.blocked) return
  if (editing.value) cursor.value = plot
  else if (plot < 4) top.value = top.value === plot ? 0 : plot
  else bottom.value = bottom.value === plot ? 0 : plot
}
function change(id: PuzzleSeed) {
  if (store.blocked || full.value) return
  const i = cursor.value - 1
  draft.value[i] = draft.value[i] === id ? before.value : id
}
function rotate() {
  if (store.blocked || unchanged.value || !editing.value) return
  const [firstPlot, secondPlot] = changed.value
  if (!firstPlot || !secondPlot) return
  void store.submit('seed-rotate', {
    firstPlot, firstCrop: draft.value[firstPlot - 1]!, secondPlot, secondCrop: draft.value[secondPlot - 1]!,
  })
}
function finish() {
  if (!store.blocked && !editing.value && done.value)
    void store.submit('seed-finish', { top: top.value, bottom: bottom.value })
}
function leave() {
  void store.submit('seed-leave', {}, { title: '放回种袋', message: '本轮试排会丢弃。以前的手记和种子印都会保留。' })
}
function edit(value: boolean) {
  if (!props.run.rotated || store.blocked) return
  draft.value = [...props.run.rotated]
  cursor.value = changed.value[0] ?? 1
  editing.value = value
}
watch(editing, show => emit('step', show ? 2 : 3), { immediate: true })
</script>

<template>
  <div class="seed-main">
    <SeedBoard :crops="farm.crops" :plots="editing ? draft : run.rotated!" :original="editing ? run.plots : undefined"
      :top="editing ? 0 : top" :bottom="editing ? 0 : bottom" :mode="editing ? 'rotate' : 'keep'"
      :cursor="cursor" :disabled="store.blocked" @pick="pick" />
    <section class="town-book seed-brief">
      <template v-if="editing">
        <div class="seed-intro">
          <div class="town-row"><span class="town-kicker">第二步 · 轮作试验</span><small role="status">已换 {{ changed.length }}/2 格</small></div>
          <h2>换两格后茬</h2>
          <p>点一格，挑下一茬要种的作物。搭配和试验田一样，这里可以先试手。</p>
        </div>
        <div class="seed-choices" role="group" :aria-label="'第 ' + cursor + ' 格的后茬'">
          <div class="town-row">
            <b>第 {{ cursor }} 格 · {{ crop(before).name }}之后</b>
            <button v-if="changed.length" type="button" class="town-link" :disabled="store.blocked" @click="draft = [...run.plots]">重选两格</button>
          </div>
          <button v-for="choice in choices" :key="choice.id" type="button" class="seed-choice"
            :aria-pressed="draft[cursor - 1] === choice.crop" :disabled="store.blocked || full" @click="change(choice.crop)">
            <FarmArt :name="choice.crop" />
            <span><b>{{ crop(choice.crop).name }}</b><small>{{ heirlooms[choice.id].dish }}</small></span>
            <strong>{{ draft[cursor - 1] === choice.crop ? '撤销' : '种价 ' + crop(choice.crop).buy }}</strong>
          </button>
        </div>
        <p class="seed-advice" aria-live="polite">{{ full ? '已换满两格。点带「换」的格子可以修改。'
          : unchanged ? '换个搭配，或者回到原来的留种方案。'
          : changed.length === 2 ? '换好了！接下来选两格留种。'
          : changed.length === 1 ? '再点另一格，换上后茬。两格可以种一样的。' : '整袋最低本钱是 ' + run.floor + '，试试能不能拿金印。' }}</p>
        <button type="button" class="town-cta" :disabled="store.blocked || changed.length !== 2 || unchanged" @click="rotate">
          换好后茬，去留种<PetIcon name="chevron" />
        </button>
        <button v-if="run.rotated" type="button" class="town-link" :disabled="store.blocked" @click="edit(false)">回到原来的留种方案</button>
      </template>
      <template v-else>
        <div class="seed-intro">
          <span class="town-kicker">第三步 · 节省本钱</span>
          <h2>上下排各留一格</h2>
          <p>留种的两格免种钱，但不能在同一列。用最少的本钱买齐另外四格，就能收印。</p>
        </div>
        <dl class="seed-prices" aria-live="polite" aria-atomic="true">
          <div><dt>当前本钱</dt><dd>{{ sameColumn ? '—' : paid }}</dd></div>
          <div><dt>这茬目标</dt><dd>{{ run.budget }}</dd></div>
          <div><dt>金印目标</dt><dd>{{ run.floor }}</dd></div>
        </dl>
        <p class="seed-advice" :class="{ 'seed-warning': sameColumn }" role="status">{{ advice }}</p>
        <button type="button" class="town-cta" :disabled="!done || store.blocked" @click="finish">
          {{ done && paid === run.floor ? '收下金印' : '收下种子印' }}
        </button>
        <button type="button" class="town-secondary" :disabled="store.blocked" @click="edit(true)">重选后茬</button>
      </template>
      <div class="town-line town-row seed-exit">
        <small>回农场可保留已确认的步骤</small>
        <button type="button" class="town-link" :disabled="store.blocked" @click="leave">放回种袋</button>
      </div>
    </section>
  </div>
</template>
