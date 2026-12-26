<script setup lang="ts">
import { gameScene } from '@/utils/parkGameArt'
import { computed, nextTick, ref, watch } from 'vue'
import type { Town, TownDish } from '@/api/v3-town'
import type { TownShift } from '@/api/v3-town-shift'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import type { TownPanel } from '../town'
import GameStatus from '../GameStatus.vue'
import ShiftStart from './ShiftStart.vue'
import ShiftPlay from './ShiftPlay.vue'
import ShiftBook from './ShiftBook.vue'
import './shift.css'

const props = defineProps<{ shift: TownShift; state: Town; paused: boolean }>()
defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const root = ref<HTMLElement>()
const title = ref<HTMLElement>()
const opening = ref<InstanceType<typeof ShiftStart>>()
const reading = ref(false)
const announced = ref('')
const busy = computed(() => game.confirming || game.busy || game.loading)
const step = computed(() => reading.value ? 'book' : !props.shift.active ? 'open' : props.shift.active.first ? 'serve' : 'pass')

function prepare(dish: TownDish) {
  opening.value?.prepare(dish)
  reading.value = false
}

// 已确认的交班靠账号存档恢复。只要当前题面没变，翻手记、去双人摊或刷新快照都保留手上的试排。
const round = computed(() => JSON.stringify(props.shift.active))
let serving = false
watch(() => game.pending, command => {
  if (command) serving = command.action === 'shift-serve'
}, { flush: 'sync', immediate: true })
watch(() => props.shift, (shift, previous) => {
  const before = previous.active
  const page = shift.pages.at(-1)
  if (serving && !game.pending && before?.first && !shift.active && page && before.lead === page.lead &&
    before.pick === (page.lead === 'listen' ? page.guest : page.dish)) reading.value = true
  if (!game.pending) serving = false
  // 页面已切到下一步时不用再弹成功消息。核对旧客单时服务端给的冲突原因仍要显示。
  if (shift.active || before) announced.value = game.notice
})
watch(step, async () => {
  await nextTick()
  if (props.paused) return
  title.value?.focus({ preventScroll: true })
  root.value?.scrollIntoView({ block: matchMedia('(max-width: 880px)').matches ? 'start' : 'nearest' })
})
watch(() => game.error, error => {
  if (error && !props.paused) root.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
</script>

<template>
  <section ref="root" class="town-board shift-house" :class="{ announced: game.busy || game.notice === announced }" :aria-busy="busy">
    <header class="shift-header">
      <button type="button" class="town-inline" @click="$emit('open', 'home')">
        <PetIcon name="chevron" />回小院
      </button>
      <h1 ref="title" class="town-inline" tabindex="-1">
        <img :src="gameScene('kelp-pot')" width="38" height="32" alt="" />换班掌勺
      </h1>
      <button type="button" class="town-inline" :aria-pressed="reading" @click="reading = !reading">
        <PetIcon name="course" />{{ reading ? '回摊位' : '手记' }}
        <span v-if="!reading">{{ shift.pages.length }}/9</span>
      </button>
    </header>
    <GameStatus :game="game" />
    <div v-show="!reading" class="shift-columns">
      <ShiftPlay v-if="shift.active" :key="round" :active="shift.active" />
      <ShiftStart v-else ref="opening" :market="state.market" :shift="shift" />
    </div>
    <div v-if="reading" class="shift-columns">
      <ShiftBook :shift="shift" @back="reading = false" @prepare="prepare" />
    </div>
  </section>
</template>
