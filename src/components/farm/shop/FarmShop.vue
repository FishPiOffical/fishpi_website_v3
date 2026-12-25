<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { Farm } from '@/api/v3-farm'
import { sameRecipe, shopKey, type OldShop, type ShopPage } from '@/api/v3-farm-shop'
import { starterIds, type SeedCounts } from '@/api/v3-farm-mix'
import { useFarmStore } from '@/stores/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '@/components/town/GameStatus.vue'
import ShopPicker from './ShopPicker.vue'
import ShopRound from './ShopRound.vue'
import ShopPages from './ShopPages.vue'
import './shop.css'

const props = defineProps<{ farm: Farm; shop: OldShop }>()
defineEmits<{ back: [] }>()
const store = useFarmStore()
const desk = ref<HTMLElement>()
const title = ref<HTMLElement>()
const book = ref(false)
const finished = ref(false)
const busy = computed(() => store.busy || store.loading || store.confirming)
const step = computed(() => !props.shop.active ? 0 : props.shop.active.first ? 2 : 1)
// 同题在另一个窗口撤下、重玩后，新的第一解也应换盘。普通刷新仍保留手上没交的摆法。
const trayKey = computed(() => {
  const run = props.shop.active
  if (!run) return
  return [shopKey(run), ...starterIds.map(id => run.first?.[id] ?? 0)].join(':')
})
const names = computed(() => Object.fromEntries(props.farm.crops.map(c => [c.id, c.name])))
const stages = ['六格出题', '先解一遍', '换法重种']
let delivery: { revision: number; key: string; first: SeedCounts; second: SeedCounts } | undefined

function locate() {
  const el = title.value
  if (!el) return
  el.focus({ preventScroll: true })
  const top = el.getBoundingClientRect().top
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop)
  if (top < margin || top > margin + 15)
    el.scrollIntoView({ block: 'start' })
}
function toggle() {
  book.value = !book.value
  finished.value = false
  void nextTick(locate)
}
function replay(page: ShopPage) {
  if (!props.shop.active) void store.submit('shop-start', { kinds: page.kinds, pair: page.pair, total: page.total })
}

// 只在新的本人读回和所交的两解完全相符时翻到收单页。恢复原操作也走这条路径。
watch(() => store.pending, command => {
  if (!command) return
  const run = props.shop.active
  delivery = command.action === 'shop-finish' && run?.first ? {
    revision: props.farm.revision, key: shopKey(run), first: run.first, second: command.input.counts as SeedCounts,
  } : undefined
}, { immediate: true, flush: 'sync' })
watch(() => props.farm.revision, revision => {
  const page = props.shop.pages.at(-1)
  finished.value = !!(delivery && revision === delivery.revision + 1 && !props.shop.active && page
    && shopKey(page) === delivery.key && sameRecipe(delivery.first, page.first) && sameRecipe(delivery.second, page.second))
  book.value = finished.value
  delivery = undefined
  void nextTick(locate)
})
watch(() => store.error, error => {
  if (error) desk.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
onMounted(locate)
</script>

<template>
  <section ref="desk" class="town-board old-shop" :aria-busy="busy" aria-label="老铺新传">
    <header class="shop-head">
      <button type="button" class="shop-return" @click="$emit('back')"><PetIcon name="chevron" />回农场</button>
      <h1 ref="title" tabindex="-1">老铺新传</h1>
      <ol v-if="!book" aria-label="出题与解题">
        <li v-for="(name, i) in stages" :key="name" :aria-current="step === i ? 'step' : undefined">
          <i><PetIcon v-if="step > i" name="check" /><template v-else>{{ i + 1 }}</template></i>{{ name }}
        </li>
      </ol>
      <button type="button" class="shop-history" :aria-pressed="book" :disabled="busy" @click="toggle">
        <PetIcon name="collection" />{{ book ? shop.active ? '回到试排' : '回到出题' : '老铺手记' }}
      </button>
    </header>
    <GameStatus v-if="store.error || store.pending" :game="store" />
    <RouterLink v-if="store.crossPending" class="town-link" to="/town">请先回小镇核对上次的操作</RouterLink>
    <ShopPages v-if="book" :shop="shop" :names="names" :finished="finished" @close="toggle" @replay="replay" />
    <!-- 翻手记时保留尚未交给掌柜的配比，换题或交第一解后才换盘。 -->
    <ShopRound v-if="shop.active" v-show="!book" :key="trayKey"
      :run="shop.active" :weights="shop.weights" :names="names" />
    <ShopPicker v-else v-show="!book" :shop="shop" :names="names" />
  </section>
</template>
