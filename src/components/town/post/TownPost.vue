<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import { bySender, type Letter, type TownPost } from '@/api/v3-town-post'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import type { TownPanel } from '../town'
import GameStatus from '../GameStatus.vue'
import PostMark from './PostMark.vue'
import PostDesk from './PostDesk.vue'
import PostTrip from './PostTrip.vue'
import PostBook from './PostBook.vue'
import './post.css'

const props = defineProps<{ state: Town; post: TownPost; paused: boolean }>()
defineEmits<{ open: [page: TownPanel] }>()
const game = useTownStore()
const root = ref<HTMLElement>()
const title = ref<HTMLElement>()
const reading = ref(false)
const reply = ref(0)
const active = computed(() => props.post.active)
const choices = Object.values(bySender).flat()
const missing = (car: boolean) => choices.find(id => !props.post.letters.some(l => l.letter === id && !!l.car === car))
const selected = ref<Letter>(active.value?.letter ?? missing(false) ?? choices[0]!)
const byCar = ref(false)
watch(() => props.post.idleCar?.id, () => { byCar.value = false })
const step = computed(() => reading.value ? 'book' : active.value?.stamps ?? 'desk')
const busy = computed(() => game.confirming || game.busy || game.loading)
const announced = ref('')

function archive(open: boolean) {
  reply.value = Math.max(0, props.post.letters.length - 1)
  reading.value = open
}
function choose(id: Letter, drive = false) {
  selected.value = id
  byCar.value = drive && !!props.post.idleCar
  archive(false)
}

// 先沿上次的路线找还没收到的回信。选好后仍要由玩家点「接信出发」。
function another() {
  const walking = missing(false)
  const driving = props.post.idleCar && missing(true)
  if (driving && (!walking || props.post.letters[reply.value]?.car)) choose(driving, true)
  else choose(walking ?? selected.value)
}
function repeat(id: Letter) {
  choose(id, !props.post.letters[reply.value]?.car)
}

// 写回执只表示命令已确认。交信后重读到本人刚完成的那一封，才自动展信。
let handingOver = false
watch(() => game.pending, command => {
  if (command) handingOver = command.action === 'post-give'
}, { flush: 'sync', immediate: true })
watch(() => props.post, (post, before) => {
  if (post.active) selected.value = post.active.letter
  if (before.active && !post.active) {
    const last = post.letters.at(-1)
    if (handingOver && last?.letter === before.active.letter && last.car === before.active.car) archive(true)
  }
  if (!game.pending) handingOver = false
  if (post.active || before.active) announced.value = game.notice
  if (!post.letters.length) reading.value = false
  reply.value = Math.max(0, Math.min(reply.value, post.letters.length - 1))
})
watch(step, async () => {
  await nextTick()
  if (!props.paused && title.value) {
    title.value.focus({ preventScroll: true })
    root.value?.scrollIntoView({ block: matchMedia('(max-width: 880px)').matches ? 'start' : 'nearest' })
  }
})
watch(() => game.error, error => {
  if (error && !props.paused) root.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
</script>

<template>
  <section ref="root" class="town-board post-office" :class="{ announced: announced === game.notice || game.busy }" :aria-busy="busy">
    <header class="post-header">
      <button type="button" class="town-inline" @click="$emit('open', 'home')">
        <PetIcon name="chevron" />回小院
      </button>
      <h1 ref="title" class="town-inline" tabindex="-1"><PostMark />两岸通邮</h1>
      <button type="button" class="town-inline" :aria-pressed="reading" @click="archive(!reading)">
        <PetIcon name="course" />{{ reading ? (active ? '接着送信' : '去接信') : '回信册' }}
        <span v-if="!reading">{{ post.letters.length }}/18</span>
      </button>
    </header>
    <!-- 画面已经切换时只朗读成功提示，避免浮条遮住小屏上的地图和返回按钮。 -->
    <GameStatus :game="game" />
    <PostTrip v-if="active" v-show="!reading" :key="active.letter + active.car" :trip="active" />
    <PostDesk v-else v-show="!reading" v-model="selected" v-model:by-car="byCar" :state="state" :post="post"
      @station="$emit('open', 'delivery')" />
    <PostBook v-if="reading" v-model="reply" :letters="post.letters" :active="!!active"
      @return="archive(false)" @repeat="repeat" @next="another" />
  </section>
</template>
