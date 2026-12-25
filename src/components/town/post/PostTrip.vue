<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PostTrip } from '@/api/v3-town-post'
import { bySender, recipients, senderOf } from '@/api/v3-town-post'
import { followRoad, roadHint } from '@/api/town-road'
import { useTownStore } from '@/stores/town'
import { heirlooms } from '@/components/farm/trial'
import TrialArt from '@/components/farm/TrialArt.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import { guests } from '../harvest/menu'
import { neighbors, notes } from './letters'
import PostScene from './PostScene.vue'
import PostMap from './PostMap.vue'

const props = defineProps<{ trip: PostTrip }>()
const game = useTownStore()
const sender = computed(() => senderOf(props.trip.letter))
const note = computed(() => notes[props.trip.letter])
const board = computed(() => props.trip.banks[props.trip.stamps])
const tiles = ref('')
const helping = ref(false)
const hint = computed(() => helping.value && board.value ? roadHint(board.value, tiles.value) : undefined)
const connected = computed(() => board.value && followRoad(board.value, tiles.value).connected)
const side = computed(() => props.trip.stamps === 0 ? '西岸' : '东岸')
const goal = computed(() => props.trip.car ? '上方的驿道' : '下方的石桥')
const choices = computed(() => bySender[sender.value].map(id => recipients[id]).sort())
const tip = computed(() => {
  if (connected.value) return '路接通了，盖戳保存这一岸。'
  const next = hint.value
  if (next) return '把第' + (Math.floor(next.cell / 2) + 1) + '行' + (next.cell % 2 ? '右' : '左') + '格再转 ' + next.turns + ' 次。'
  return props.trip.stamps === 0 ? '从「起」出发，接到' + goal.value + '。' : '从' + goal.value + '出来，接到「收」。'
})

// 重新读取同一张路图时保留尚未盖戳的旋转。换岸或重开后以服务端为准。
watch(() => [props.trip.stamps, board.value?.tiles, board.value?.entry, board.value?.exit].join('/'), () => {
  tiles.value = board.value?.tiles ?? ''
  helping.value = false
}, { immediate: true })
watch(tiles, () => { helping.value = false })
function stamp() {
  if (!connected.value || game.blocked) return
  void game.submit('post-stamp', { bank: props.trip.stamps ? 'east' : 'west', tiles: tiles.value })
}
function cancel() {
  void game.submit('post-cancel', {}, { title: '交还口信', message: '这趟路要从头拼，已经收到的回信都会保留。' })
}
</script>

<template>
  <div class="post-stage">
    <PostMap v-if="board" v-model="tiles" :trip="trip" :locked="game.blocked" :highlight="hint?.cell" />
    <PostScene v-else :sender="sender" :caption="guests[sender].name" />
    <div class="post-sheet">
      <div class="town-row">
        <span class="town-kicker">{{ trip.car ? '驿车绕行' : '石桥步行' }} · {{ note.title }}</span>
        <span class="post-seals" :aria-label="'已盖 ' + trip.stamps + ' 枚邮戳'">
          <b v-for="(bank, i) in ['西', '东']" :key="bank" :class="{ inked: trip.stamps > i }">{{ bank }}</b>
        </span>
      </div>
      <template v-if="board">
        <h2>{{ side }}拼路</h2>
        <p>点一下路块，它就顺时针转一下。让绿线一路连起来，多余的路块可以留着。</p>
        <p class="post-quote" aria-live="polite">{{ tip }}</p>
        <div class="post-guides town-row">
          <button type="button" class="town-secondary" :disabled="connected || game.blocked" :aria-pressed="helping"
            @click="helping = !helping"><PetIcon name="outing" />{{ helping ? '收起提示' : '给个提示' }}</button>
          <button class="town-link" type="button" :disabled="game.blocked || tiles === board.tiles"
            @click="tiles = board.tiles">重拼这一岸</button>
        </div>
        <button type="button" class="town-cta" :disabled="game.blocked || !connected" @click="stamp">
          盖{{ side }}戳<PetIcon name="chevron" />
        </button>
        <small>每岸盖戳后保存，没盖戳的路块刷新后复原。</small>
      </template>
      <template v-else>
        <h2>谁是收信人？</h2>
        <p class="post-quote">{{ note.words }}</p>
        <p aria-live="polite">{{ trip.misses.length ? '街坊提醒你，' + note.clue : '选一位街坊捎话。问错人也没关系。' }}</p>
        <div class="post-people" role="group" aria-label="选择收信人">
          <button v-for="id in choices" :key="id" type="button" :disabled="game.blocked || trip.misses.includes(id)"
            @click="game.submit('post-give', { recipient: id })">
            <TrialArt kind="guest" :recipe="neighbors[id]" />
            <strong>{{ heirlooms[neighbors[id]].guest }}</strong><small>{{ trip.misses.includes(id) ? '已问过' : '捎给这位' }}</small>
          </button>
        </div>
      </template>
      <button type="button" class="town-link post-cancel" :disabled="game.blocked" @click="cancel">交还口信</button>
    </div>
  </div>
</template>
