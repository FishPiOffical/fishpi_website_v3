<script setup lang="ts">
import { computed } from 'vue'
import type { Town } from '@/api/v3-town'
import { bySender, senderOf, type Letter, type TownPost } from '@/api/v3-town-post'
import { guestIds } from '@/api/v3-town-harvest'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import ParkingCarImage from '@/components/ParkingCarImage.vue'
import { guests } from '../harvest/menu'
import PostMark from './PostMark.vue'
import PostScene from './PostScene.vue'
import { notes } from './letters'

const props = defineProps<{ state: Town; post: TownPost }>()
const letter = defineModel<Letter>({ required: true })
defineEmits<{ station: [] }>()
const game = useTownStore()
const sender = computed(() => senderOf(letter.value))
const byCar = defineModel<boolean>('byCar', { required: true })
const car = computed(() => props.post.idleCar)
const status = computed(() => {
  if (car.value) return byCar.value ? car.value.name : car.value.name + '可出发'
  if (!props.state.parking) return '还没有车'
  return props.state.parking.parkedUntil ? '停车中，请先收车' : '这辆车还有配送单'
})
const waiting = computed(() => !!game.pending || game.busy || game.confirming)
const collected = (id: Letter) => props.post.letters.some(page => page.letter === id && !!page.car === byCar.value)
function start() {
  const vehicle = byCar.value ? car.value?.id : ''
  if (game.blocked || vehicle === undefined) return
  void game.submit('post-start', { letter: letter.value, car: vehicle })
}
</script>

<template>
  <div class="post-stage">
    <PostScene :sender="sender" :caption="guests[sender].name" />
    <div class="post-sheet">
      <div class="town-row">
        <h2>替谁捎话？</h2>
        <button type="button" class="town-link" @click="$emit('station')">去驿站</button>
      </div>
      <div class="post-tabs" role="group" aria-label="选择寄信人">
        <button v-for="id in guestIds" :key="id" type="button" :aria-pressed="sender === id" :disabled="waiting"
          @click="letter = bySender[id][0]">{{ guests[id].name }}</button>
      </div>
      <div class="post-notes" role="group" aria-label="选择口信">
        <button v-for="id in bySender[sender]" :key="id" type="button" :disabled="waiting"
          :aria-pressed="letter === id" @click="letter = id">
          <PostMark /><span>{{ notes[id].title }}</span>
          <span v-if="collected(id)" class="post-tick" aria-label="本条路线已有回信"><PetIcon name="check" /></span>
        </button>
      </div>
      <p class="post-quote" aria-live="polite">{{ notes[letter].words }}</p>
      <div class="post-methods" role="group" aria-label="选择邮路">
        <button type="button" :aria-pressed="!byCar" :disabled="waiting" @click="byCar = false">
          <PostMark name="bridge" />石桥步行
        </button>
        <button type="button" :aria-pressed="byCar" :disabled="waiting || !car" @click="byCar = true">
          <PostMark name="car" />驿车绕行
        </button>
      </div>
      <div class="post-transport town-row">
        <span class="town-inline">
          <ParkingCarImage v-if="car" :car="car.id" :paint="car.paint" alt="" width="54" height="42" small />
          {{ status }}
        </span>
        <button v-if="!car && state.parking && state.delivery?.car === state.parking.id" type="button" class="town-link" @click="$emit('station')">看配送单</button>
        <RouterLink v-else class="town-link" to="/parking?from=town&back=post">去车库</RouterLink>
      </div>
      <button type="button" class="town-cta" :disabled="game.blocked" @click="start">
        {{ collected(letter) ? '重送这封信' : '接信出发' }}<PetIcon name="chevron" />
      </button>
      <small>{{ collected(letter) ? '同一条邮路只留最新回信。' : '两条路各有一封回信。' }}免费，不占车。</small>
    </div>
  </div>
</template>
