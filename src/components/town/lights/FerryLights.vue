<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useGameClock } from '@/composables/useGameClock'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import TownFixture from '../TownFixture.vue'
import GameStatus from '../GameStatus.vue'
import LightBook from './LightBook.vue'
import LightPlay from './LightPlay.vue'
import LightStart from './LightStart.vue'
import { nextScene, type Choice } from './lights'
import './lights.css'

const props = defineProps<{ paused: boolean }>()
defineEmits<{ back: []; home: [] }>()
const game = useTownPond()
useGameClock(game)
const board = ref<HTMLElement>()
const heading = ref<HTMLElement>()
const book = computed(() => game.state?.lights)
const active = computed(() => book.value?.active)
const choice = ref<Choice>(nextScene(book.value?.pages ?? []))
const reading = ref(false)
const announced = ref('')
const stage = computed(() => reading.value ? 'book' : active.value ? 'play' : 'start')
const locked = computed(() => game.busy || game.confirming)

function choose(scene: Choice) {
  choice.value = scene
  reading.value = false
}

// 以本人最新手记为准。普通重读不能清掉试按，也不能把收起灯阵当作已经点亮。
watch(book, (current, before) => {
  if (current && game.busy && !game.pending && game.notice) announced.value = game.notice
  if (!current) {
    reading.value = false
    return
  }
  if (!before || before.active && !current.active) {
    choice.value = nextScene(current.pages)
    const last = current.pages.at(-1)
    if (before?.active && last && JSON.stringify(last) !== JSON.stringify(before.pages.at(-1))) reading.value = true
  }
  if (current.active && !before?.active) reading.value = false
})
watch(stage, async () => {
  await nextTick()
  if (props.paused) return
  heading.value?.focus({ preventScroll: true })
  board.value?.scrollIntoView({ block: matchMedia('(max-width: 940px)').matches ? 'start' : 'nearest' })
})
watch(() => game.error, error => {
  if (error && !props.paused) board.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
</script>

<template>
  <section ref="board" class="town-board ferry-lights" :class="{ announced: game.busy || game.notice === announced }"
    :aria-busy="game.loading || game.busy">
    <header class="lights-header">
      <button type="button" class="town-inline" :disabled="locked" @click="$emit('back')">
        <PetIcon name="chevron" />回池塘
      </button>
      <h1 ref="heading" class="town-inline" tabindex="-1"><TownFixture name="sun" />渡口点灯</h1>
      <button v-if="book" type="button" class="town-inline" :aria-pressed="reading" :disabled="locked" @click="reading = !reading">
        <PetIcon name="course" />{{ reading ? (active ? '回灯阵' : '去点灯') : '灯册' }}
        <span v-if="!reading">{{ book.pages.length }}/9</span>
      </button>
    </header>
    <GameStatus :game="game" />
    <template v-if="book && game.state">
      <div v-show="!reading" class="lights-columns">
        <LightPlay v-if="active" :key="JSON.stringify(active)" :run="active" :ferry="game.state.ferry" />
        <LightStart v-else v-model="choice" :book="book" :ferry="game.state.ferry" @home="$emit('home')" />
      </div>
      <div v-if="reading" class="lights-columns">
        <LightBook :book="book" :ferry="game.state.ferry" :paused="paused"
          @choose="choose" @back="reading = false" @home="$emit('home')" />
      </div>
    </template>
    <p v-else-if="!game.error && !game.pending" class="town-empty" role="status">
      {{ game.state ? '当前版本还没开放渡口点灯。' : '正在挂灯…' }}
    </p>
  </section>
</template>
