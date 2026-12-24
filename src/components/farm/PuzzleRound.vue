<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Crop } from '@/api/v3-farm'
import { starterIds, type SeedCounts } from '@/api/v3-farm-mix'
import type { Puzzle, PuzzleSeed } from '@/api/v3-farm-puzzles'
import PetIcon from '@/components/pets/PetIcon.vue'
import FarmArt from './FarmArt.vue'
import { describe } from './mix'
import { evaluate, expandTiles, objectives, restoreTiles, tally, type Tile } from './puzzle'

const props = defineProps<{
  task: Puzzle; crops: Crop[]; reviewing: boolean; creating: boolean; blocked: boolean; hint?: PuzzleSeed
}>()
const emit = defineEmits<{ submit: [SeedCounts] }>()
const objective = computed(() => objectives[props.task.goal])
const seeds = computed(() => starterIds.map(id => ({ id, crop: props.crops.find(c => c.id === id)! })))
const original = computed(() => expandTiles(props.task.start))
const tiles = ref(restoreTiles(props.task))
const selected = ref<number>()
const help = ref(false)
const counts = computed(() => tally(tiles.value))
const result = computed(() => evaluate(props.crops, props.task, counts.value))
const optimal = computed(() => !!props.task.answer && result.value.saved === props.task.best)
const readOnly = computed(() => props.reviewing || optimal.value)
const altered = computed(() => tiles.value.some((tile, i) => tile !== original.value[i]))
const goal = computed(() => props.task.goal)
const status = computed(() => {
  const test = result.value
  if (props.reviewing) return '题面用原种法，桌上是你保存的解法。'
  if (optimal.value) return '已达到这道题的最优成绩！'
  if (help.value && props.hint) return '试试先换掉一格' + name(props.hint) + '。'
  if (test.valid) return props.creating ? '试解通过，保存后用当前成绩出题。' : test.saved ? '比上次更好，可以更新成绩了。' : '已达标，可以交卷了。'
  if (test.reason) return test.reason
  if (test.saved) return '已通过。还可以再试到 ' + props.task.best + objective.value.unit + '。'
  if (!test.swaps) return '最多改两格，调换位置不算。'
  return '还要再省 ' + (test.score - props.task.target) + objective.value.unit + '。'
})
function name(seed: Tile) {
  return seed ? props.crops.find(c => c.id === seed)!.name : '留空'
}
function optionLabel(crop: Crop) {
  if (goal.value === 'cost') return crop.buy + '币'
  if (goal.value === 'time') return crop.minutes + '分'
  return '值' + crop.sell
}
function tileLabel(seed: Tile, index: number) {
  const old = original.value[index]!
  return '第' + (index + 1) + '格，' + name(seed) + (old === seed ? '' : '，原来是' + name(old))
}
function replace(seed: Tile) {
  if (props.blocked || readOnly.value || selected.value === undefined) return
  help.value = false
  tiles.value[selected.value] = seed
}
function reset() {
  help.value = false
  tiles.value = original.value.slice()
  selected.value = undefined
}
</script>

<template>
  <section class="puzzle-desk" aria-label="六格试排">
    <div class="puzzle-table">
      <div class="puzzle-grid" role="group" aria-label="选择要换的格子">
        <button v-for="(seed, i) in tiles" :key="i" type="button" :aria-label="tileLabel(seed, i)"
          :aria-pressed="selected === i" :disabled="blocked || readOnly" :class="{ swapped: seed !== original[i] }"
          @click="selected = i">
          <span class="puzzle-index">{{ i + 1 }}</span>
          <FarmArt v-if="seed" :name="seed" />
          <PetIcon v-else name="growth" />
          <span class="puzzle-seed-name">
            <template v-if="seed !== original[i]"><s>{{ name(original[i]!) }}</s><PetIcon name="chevron" /></template>
            {{ name(seed) }}
          </span>
        </button>
      </div>
      <div v-if="readOnly" class="puzzle-original">
        <strong>原种法</strong><span>{{ describe(crops, task.start) }}</span>
      </div>
      <div v-else class="puzzle-tray">
        <div class="puzzle-instruction">
          <span aria-live="polite">{{ selected === undefined ? '先选一格，再换作物' : '第 ' + (selected + 1) + ' 格 · ' + name(tiles[selected]!) }}</span>
          <button v-if="goal === 'land'" type="button" :disabled="blocked || selected === undefined"
            @click="replace(null)">留空</button>
          <button type="button" :disabled="blocked || !altered" @click="reset"><PetIcon name="refresh" />重排</button>
        </div>
        <div class="puzzle-seeds" role="group" aria-label="换入作物">
          <button v-for="{ id, crop } in seeds" :key="id" type="button" :aria-label="'换成' + crop.name"
            :title="crop.name + ' · ' + crop.buy + ' 币 · ' + crop.minutes + ' 分钟 · 收成值 ' + crop.sell + ' 币'"
            :disabled="blocked || selected === undefined" @click="replace(id)">
            <FarmArt :name="id" />{{ crop.name }}<small>{{ optionLabel(crop) }}</small>
          </button>
        </div>
      </div>
    </div>
  </section>
  <section class="puzzle-score town-col" aria-label="试排结果">
    <div aria-live="polite" aria-atomic="true" class="town-col puzzle-feedback">
      <div class="town-row puzzle-target">
        <h2>{{ objective.name }}</h2><b>{{ reviewing ? '出题成绩' : '目标不超过' }} {{ task.target }} {{ objective.unit }}</b>
      </div>
      <dl class="puzzle-checks">
        <div :class="{ pass: result.score <= task.target }">
          <dt>{{ objective.metric }} <small class="full-score">原 {{ result.original[goal] }}</small><small class="short-score">≤ {{ task.target }}</small></dt>
          <dd>{{ result.score }} {{ objective.unit }}</dd>
        </div>
        <div :class="{ pass: result.current.value >= result.value }">
          <dt>收成价值 <small class="full-score">保留八成</small><small class="short-score">≥ {{ result.value }}</small></dt>
          <dd>{{ result.current.value }}<span class="full-score"> / 至少 {{ result.value }}</span> 币</dd>
        </div>
        <div :class="{ pass: result.current.kinds >= result.kinds && result.swaps <= 2 }">
          <dt><span class="full-score">至少保留 {{ result.kinds }} 种</span><span class="short-score">种类 <small>≥ {{ result.kinds }}</small></span></dt>
          <dd>{{ result.current.kinds }} 种<span class="full-score"> · 已改 {{ result.swaps }} / 2 格</span></dd>
        </div>
      </dl>
      <p class="puzzle-verdict" :class="{ ready: result.valid || (task.answer && !result.reason) }">
        {{ status }}<span class="short-score">已改 {{ result.swaps }}/2 格</span>
      </p>
    </div>
    <div class="puzzle-actions">
      <button v-if="!readOnly && (!task.answer || result.valid)" type="button" class="town-cta"
        :disabled="blocked || !result.valid" @click="emit('submit', counts)">
        <PetIcon :name="creating ? 'lock' : 'check'" />{{ creating ? '保存私题' : task.answer ? '更新成绩' : '交卷' }}
      </button>
      <button v-if="hint && !task.answer" type="button" class="town-secondary" :aria-pressed="help" @click="help = !help">
        <PetIcon name="growth" />{{ help ? '收起提示' : '给点提示' }}
      </button>
      <slot />
    </div>
    <details class="puzzle-rules">
      <summary>怎么算成绩？</summary>
      <p>最多改两格，调换位置不算。{{ goal === 'land' ? '可以留空一格或两格。' : '要种满六格。' }}这题至少要有 {{ result.kinds }} 种作物。</p>
      <p>原来的收成值 {{ result.original.value }} 币，要保留八成，向上取整是 {{ result.value }} 币。种子钱和收成按标价算，等待时间看最慢一格的原时长。</p>
      <p>试排不动田地、库存或钱包，也不发币。</p>
      <p v-if="task.answer && !reviewing">你的最佳成绩是 {{ result.saved }} {{ objective.unit }}，这道题最低能到 {{ task.best }} {{ objective.unit }}。</p>
      <table>
        <caption>六种基础作物</caption>
        <thead><tr><th scope="col">作物</th><th scope="col">种子钱</th><th scope="col">原时长</th><th scope="col">收成</th></tr></thead>
        <tbody>
          <tr v-for="{ id, crop } in seeds" :key="id">
            <th scope="row">{{ crop.name }}</th><td>{{ crop.buy }} 币</td><td>{{ crop.minutes }} 分钟</td><td>{{ crop.sell }} 币</td>
          </tr>
        </tbody>
      </table>
    </details>
  </section>
</template>
