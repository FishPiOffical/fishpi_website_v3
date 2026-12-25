<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Farm } from '@/api/v3-farm'
import type { SeedFair } from '@/api/v3-farm-seed-fair'
import type { SeedCounts } from '@/api/v3-farm-mix'
import { useFarmStore } from '@/stores/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '@/components/town/GameStatus.vue'
import SeedBoard from './SeedBoard.vue'
import SeedPicker from './SeedPicker.vue'
import SeedRound from './SeedRound.vue'
import SeedPages from './SeedPages.vue'

const props = defineProps<{ farm: Farm; fair: SeedFair }>()
defineEmits<{ back: []; mix: [counts: SeedCounts] }>()
const store = useFarmStore()
const title = ref<HTMLElement>()
const history = ref(false)
const finished = ref(false)
const step = ref(1)
const run = computed(() => props.fair.active)
const friend = computed(() => run.value?.source === 'friend')
const unavailable = computed(() => friend.value && (store.stale || (!!store.pending && !store.busy)))
const busy = computed(() => store.busy || store.loading || store.confirming)
const steps = ['选种袋', '试轮作', '算本钱']
let lastAction: string | undefined

function locate() {
  const el = title.value
  if (!el) return
  el.focus({ preventScroll: true })
  const top = el.getBoundingClientRect().top
  if (top < parseFloat(getComputedStyle(el).scrollMarginTop) || top > innerHeight * .45)
    el.scrollIntoView({ block: 'start' })
}
function togglePages() {
  history.value = !history.value
  finished.value = false
  if (!history.value && friend.value) refresh()
  void nextTick(locate)
}
// 确认结算并重读到自己的新页后才展示成果。回执不能当作当前的种法。
watch(() => store.pending, command => {
  if (command) lastAction = command.action
}, { flush: 'sync', immediate: true })
watch(() => props.farm.revision, () => {
  const next = run.value
  if (!next && lastAction === 'seed-finish' && props.fair.pages.length) {
    history.value = true
    finished.value = true
  }
  lastAction = undefined
  if (!next || next.expired) step.value = 1
  void nextTick(locate)
})
watch(() => store.error, message => {
  if (message) title.value?.closest('.seed-fair')?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
function refresh() {
  if (friend.value && !document.hidden && !busy.value && !store.pending) void store.reload()
}
onMounted(() => {
  locate()
  document.addEventListener('visibilitychange', refresh)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', refresh))
</script>

<template>
  <section class="town-board seed-fair" aria-label="邻里种子会" :aria-busy="busy">
    <header class="seed-header">
      <button type="button" class="seed-back" @click="$emit('back')"><PetIcon name="chevron" />回农场</button>
      <h1 ref="title" tabindex="-1">邻里种子会</h1>
      <ol v-if="!history && !run?.expired" aria-label="试种步骤" class="seed-steps">
        <li v-for="(name, i) in steps" :key="name" :aria-current="step === i + 1 ? 'step' : undefined" :class="{ complete: step > i + 1 }">
          <b><PetIcon v-if="step > i + 1" name="check" /><template v-else>{{ i + 1 }}</template></b>{{ name }}
        </li>
      </ol>
      <button type="button" class="seed-log" :aria-pressed="history" :disabled="busy" @click="togglePages">
        <PetIcon name="collection" />{{ history ? '回种子会' : '种子手记' }}
      </button>
    </header>
    <GameStatus v-if="store.error || store.pending" :game="store" />
    <RouterLink v-if="store.crossPending" class="town-link" to="/town">请先回小镇核对上次的操作</RouterLink>
    <SeedPages v-if="history" :farm="farm" :fair="fair" :finished="finished"
      @mix="$emit('mix', $event)" @close="togglePages" />
    <div v-if="!history && (run?.expired || unavailable)" class="seed-main">
      <SeedBoard :crops="farm.crops">好友种袋已合上</SeedBoard>
      <section class="town-book seed-brief">
        <h2>{{ run?.expired ? '换一袋试试吧' : '请先核对这袋种子' }}</h2>
        <p>好友收回题目或不再互关后，不能继续试种。你已经完成的手记和种子印都还在。</p>
        <button v-if="run?.expired" type="button" class="town-cta" :disabled="store.blocked" @click="store.submit('seed-leave')">重新挑种袋</button>
      </section>
    </div>
    <SeedRound v-else-if="run && !run.expired && !unavailable" v-show="!history && !(friend && store.loading)"
      :key="farm.revision" :farm="farm" :run="run" @step="step = $event" />
    <SeedPicker v-else-if="!history && !run" :farm="farm" :fair="fair" />
    <p v-if="!history && friend && store.loading && !run?.expired && !unavailable" class="town-empty" role="status">正在核对好友题…</p>
  </section>
</template>
