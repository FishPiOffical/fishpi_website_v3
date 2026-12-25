<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { starterIds } from '@/api/v3-farm-mix'
import { sameRecipe, shopHint, shopWeight, type ShopRun, type ShopWeights } from '@/api/v3-farm-shop'
import { seedCounts } from '@/api/v3-farm-seed-fair'
import type { PuzzleSeed } from '@/api/v3-farm-puzzles'
import { useFarmStore } from '@/stores/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import FarmArt from '../FarmArt.vue'
import ShopCrops from './ShopCrops.vue'
import { extras } from './shopTray'

const props = defineProps<{ run: ShopRun; names: Record<string, string>; weights: ShopWeights }>()
const store = useFarmStore()
const tray = ref<HTMLElement>()
const choices = ref<HTMLElement>()
const added = ref<PuzzleSeed[]>(props.run.first ? extras(props.run.pair, props.run.first) : [])
const hint = ref<ReturnType<typeof shopHint>>(null)
const slots = computed(() => [...props.run.pair, ...added.value])
const counts = computed(() => seedCounts(slots.value))
const kinds = computed(() => Object.keys(counts.value).length)
const weight = computed(() => shopWeight(props.weights, counts.value))
const firstRecipe = computed(() => starterIds.filter(id => props.run.first?.[id])
  .map(id => props.names[id] + '×' + props.run.first![id]).join('　'))
const full = computed(() => added.value.length === 4)
const same = computed(() => props.run.first && sameRecipe(props.run.first, counts.value))
const valid = computed(() => full.value && !same.value && kinds.value === props.run.kinds && weight.value === props.run.total)
const removeAt = computed(() => hint.value?.remove && added.value.indexOf(hint.value.remove))
const caption = computed(() => {
  if (hint.value) {
    const { remove, add } = hint.value
    return (remove ? '取下一格' + props.names[remove] : '') + (add ? (remove ? '，换成' : '添一格') + props.names[add] : '') + '试试。'
  }
  if (same.value) return '沿用第一解的分量。点盘中作物，取下再换。'
  if (valid.value) return props.run.first ? '分量相同，配比不同。可以交单了！' : '正好配齐！把第一解交给掌柜吧。'
  if (!added.value.length) return '两样招牌已放好，再点作物填满余下四格。'
  if (kinds.value > props.run.kinds) return '种类多了，点木盘里的作物取下一格。'
  if (!full.value) return weight.value >= props.run.total ? '分量已经够了，试试取下一格重的。' : '还空着 ' + (6 - slots.value.length) + ' 格，同一种可以放多格。'
  if (kinds.value < props.run.kinds) return '还差 ' + (props.run.kinds - kinds.value) + ' 种，试试换掉重复的作物。'
  return weight.value > props.run.total ? '重了 ' + (weight.value - props.run.total) + ' 两，换个轻的试试。'
    : '轻了 ' + (props.run.total - weight.value) + ' 两，换个重的试试。'
})

function add(id: PuzzleSeed) {
  if (store.blocked || full.value) return
  added.value.push(id)
  hint.value = null
}
function remove(index: number, event: MouseEvent) {
  if (store.blocked) return
  const id = added.value[index]
  added.value.splice(index, 1)
  const suggested = hint.value?.add
  hint.value = hint.value?.remove === id && suggested ? { remove: undefined, add: suggested } : null
  if (event.detail === 0) {
    const target = hint.value?.add ?? id
    void nextTick(() => choices.value?.querySelector<HTMLButtonElement>('[data-crop="' + target + '"]')?.focus())
  }
}
function reset() {
  added.value = []
  hint.value = null
}
async function ask(event: MouseEvent) {
  if (valid.value || store.blocked) return
  hint.value = shopHint(props.weights, props.run, counts.value, props.run.first)
  await nextTick()
  // 一次只指向能操作的一格。键盘用户可以直接按空格完成这一步。
  const target = (hint.value?.remove ? tray.value : choices.value)?.querySelector<HTMLButtonElement>('button.suggested')
  if (event.detail === 0) target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'nearest' })
}
function submit() {
  if (valid.value) void store.submit(props.run.first ? 'shop-finish' : 'shop-first', { counts: counts.value })
}
function leave() {
  void store.submit('shop-leave', {}, { title: '撤下这张订单',
    message: '会丢弃本单的试排' + (props.run.first ? '和已交的第一解' : '') + '，完成过的手记都会保留。只想暂离，可以直接回农场。' })
}
</script>

<template>
  <div class="shop-main shop-round">
    <div class="shop-counter">
      <div ref="tray" class="shop-work">
        <div class="shop-meter" aria-live="polite" aria-atomic="true">
          <span :class="{ met: full }"><b>{{ slots.length }}</b> / 6 格</span>
          <span :class="{ met: kinds === run.kinds }"><b>{{ kinds }}</b> / {{ run.kinds }} 种</span>
          <span :class="{ met: weight === run.total }"><b>{{ weight }}</b> / {{ run.total }} 两</span>
        </div>
        <div class="shop-tray" role="group" aria-label="六格试排盘，前两格为固定招牌">
          <span v-for="id in run.pair" :key="id" class="shop-slot fixed" role="img" :aria-label="'招牌' + names[id]">
            <FarmArt :name="id" /><PetIcon name="lock" />
          </span>
          <button v-for="(id, i) in added" :key="i" type="button" class="shop-slot" :class="{ suggested: removeAt === i }"
            :disabled="store.blocked" :aria-label="'取下第 ' + (i + 3) + ' 格' + names[id]" @click="remove(i, $event)">
            <FarmArt :name="id" /><PetIcon name="close" />
          </button>
          <span v-for="n in 4 - added.length" :key="'empty' + n" class="shop-slot empty" aria-hidden="true">{{ slots.length + n }}</span>
        </div>
      </div>
    </div>
    <section ref="choices" class="town-book shop-side">
      <div class="shop-lead">
        <span class="town-kicker">{{ run.first ? '换法重种 · 第二解' : '先解一遍 · 第一解' }}</span>
        <button type="button" class="shop-action" :disabled="store.blocked" @click="leave">撤单</button>
      </div>
      <h2>配 {{ run.kinds }} 种，凑 {{ run.total }} 两</h2>
      <p v-if="run.first" class="shop-reference">第一解　{{ firstRecipe }}</p>
      <p v-else class="shop-reference">必放{{ run.pair.map(id => names[id]).join('和') }}。每格的分量标在作物旁。</p>
      <ShopCrops :names="names" :weights="weights" :disabled="store.blocked || full" :hint="hint?.remove ? undefined : hint?.add" @choose="add" />
      <p class="shop-caption" :class="{ met: valid }" role="status">{{ caption }}</p>
      <div class="shop-aids">
        <button type="button" :disabled="store.blocked || !added.length" @click="reset"><PetIcon name="refresh" />重新排</button>
        <button type="button" :disabled="store.blocked || valid" @click="ask"><PetIcon name="pet" />问掌柜</button>
        <button type="button" class="town-cta" :disabled="store.blocked || !valid" @click="submit">
          {{ run.first ? '交第二解' : '交第一解' }}<PetIcon name="check" />
        </button>
      </div>
    </section>
  </div>
</template>
