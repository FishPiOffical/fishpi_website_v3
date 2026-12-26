<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Town, ValleyRoute } from '@/api/v3-town'
import type { Guide, GuideStops } from '@/api/v3-town-guide'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import TownArt from '../TownArt.vue'
import type { TownPanel } from '../town'
import GuidePlan from './GuidePlan.vue'
import GuideTrip from './GuideTrip.vue'
import GuideBook from './GuideBook.vue'
import './guide.css'

const props = defineProps<{ guide: Guide; state: Town; paused: boolean; now: number }>()
defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const root = ref<HTMLElement>()
const title = ref<HTMLElement>()
const plan = ref<InstanceType<typeof GuidePlan>>()
const reading = ref(false)
const announced = ref('')
const night = ref(false)
const stage = computed(() => reading.value ? 'book' : props.guide.active?.marks.length ?? 'plan')
const busy = computed(() => game.busy || game.loading || game.confirming)
function prepare(stops: GuideStops, page?: ValleyRoute) {
  if (props.guide.active || !plan.value) return
  plan.value.prepare(stops, page)
  reading.value = false
}

// 只在本人这次寻访已确认、重读到了对应手记时翻到新一页。不能把旧回执当成现在的进度。
let finishing: typeof game.pending = null
watch(() => game.pending, command => {
  if (command) finishing = command.action === 'guide-find' ? command : null
}, { immediate: true, flush: 'sync' })
watch(() => props.guide, (book, previous) => {
  const trip = previous.active
  const page = book.pages.at(-1)
  if (finishing && !game.pending && trip && !book.active && page && page.found === finishing.input.stop
    && page.page === trip.page && page.detail === trip.detail && page.borrowed === trip.borrowed
    && page.stops.join('/') === trip.stops.join('/') && props.state.revision === Number(finishing.input.revision) + 1) {
    reading.value = true
  }
  if (!game.pending) {
    finishing = null
    if (book.active || trip) announced.value = game.notice
  }
})
watch(stage, async () => {
  await nextTick()
  if (props.paused) return
  title.value?.focus({ preventScroll: true })
  root.value?.scrollIntoView({ block: matchMedia('(max-width: 840px)').matches ? 'start' : 'nearest' })
})
watch(() => game.error, error => {
  if (error && !props.paused) root.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
</script>

<template>
  <section ref="root" class="town-board summer-guide" :class="{ announced: game.busy || game.notice === announced }" :aria-busy="busy">
    <header class="guide-head">
      <button type="button" class="guide-link" @click="$emit('open', 'home')"><PetIcon name="chevron" />回小院</button>
      <h1 ref="title" tabindex="-1"><TownArt name="chime" />小镇导游</h1>
      <button type="button" class="guide-link" :aria-pressed="reading" @click="reading = !reading">
        <PetIcon name="course" />{{ reading ? '返回' : '手记' }}<small v-if="!reading">{{ guide.done.length }}/120</small>
      </button>
    </header>
    <GameStatus :game="game" />
    <div v-show="!reading">
      <GuideTrip v-if="guide.active" :key="guide.active.stops.join('/') + guide.active.page + guide.active.borrowed"
        :trip="guide.active" :state="state" :now="now" :paused="paused || reading" :night="night" @light="night = !night" />
      <GuidePlan v-else ref="plan" :state="state" :guide="guide" :night="night" @light="night = !night" />
    </div>
    <GuideBook v-if="reading" :guide="guide" :night="night" @back="reading = false" @prepare="prepare" />
  </section>
</template>
