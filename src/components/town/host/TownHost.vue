<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import type { Host, HostGroup } from '@/api/v3-town-host'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import type { TownPanel } from '../town'
import GameStatus from '../GameStatus.vue'
import HostStart from './HostStart.vue'
import HostDinner from './HostDinner.vue'
import HostBook from './HostBook.vue'
import HostDish from './HostDish.vue'
import './host.css'

const props = defineProps<{ host: Host; state: Town; paused: boolean }>()
defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const root = ref<HTMLElement>()
const title = ref<HTMLElement>()
const start = ref<InstanceType<typeof HostStart>>()
const reading = ref(false)
const announced = ref('')
const busy = computed(() => game.loading || game.busy || game.confirming)
const locked = computed(() => props.paused || reading.value || game.blocked)
// 另一页散席后也能用同张请帖重开。新版本不能沿用旧桌上没交的菜或次序。
const round = computed(() => props.host.active ? props.state.revision : 'lobby')
const stage = computed(() => reading.value ? 'book' : round.value)

function prepare(group: HostGroup) {
  if (props.host.active || !start.value) return
  start.value.prepare(group)
  reading.value = false
}
function invite(group: HostGroup) {
  if (!locked.value) void game.submit('host-start', { group })
}

// 只有新的本人快照与刚才确认的那桌、那位客人、那道加菜都相符，才自动翻到新手记。
let finishing: typeof game.pending = null
watch(() => game.pending, command => {
  if (command) finishing = command.action === 'host-return' ? command : null
}, { immediate: true, flush: 'sync' })
watch(() => props.host, (host, previous) => {
  if (game.pending) return
  const old = previous.active
  const page = host.pages.at(-1)
  if (finishing && old?.order && !host.active && page && props.state.revision === Number(finishing.input.revision) + 1 &&
    page.guest === finishing.input.guest && page.dish === finishing.input.dish && page.group === old.group &&
    page.menu.join('/') === old.menu?.join('/') && page.order.join('/') === old.order.join('/')) reading.value = true
  finishing = null
  if (host.active || old) announced.value = game.notice
})
watch(stage, async () => {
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
  <section ref="root" class="town-board host-house" :class="{ announced: game.busy || game.notice === announced }" :aria-busy="busy">
    <header class="host-header">
      <button type="button" class="host-link" @click="$emit('open', 'home')">
        <PetIcon name="chevron" />回小院
      </button>
      <h1 ref="title" tabindex="-1" class="town-inline"><HostDish name="bread" />一日东家</h1>
      <button type="button" class="host-link" :aria-pressed="reading" @click="reading = !reading">
        <PetIcon name="course" />{{ reading ? '返回' : '手记' }}<small v-if="!reading">{{ host.pages.length }}/12</small>
      </button>
    </header>
    <GameStatus :game="game" />
    <div v-show="!reading">
      <HostDinner v-if="host.active" :key="round" :active="host.active" :disabled="locked" />
      <HostStart v-else ref="start" :host="host" :disabled="locked" :harvest="!!state.harvest"
        :shift="!!state.shift" @start="invite" @open="$emit('open', $event)" />
    </div>
    <HostBook v-if="reading" :key="state.revision" :host="host" :exhibit="!!state.exhibit" @back="reading = false"
      @prepare="prepare" @exhibit="$emit('open', 'exhibit')" />
  </section>
</template>
