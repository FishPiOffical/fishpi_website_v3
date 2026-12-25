<script setup lang="ts">
import { computed } from 'vue'
import type { PostTrip } from '@/api/v3-town-post'
import { followRoad, turnPart } from '@/api/town-road'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{ trip: PostTrip; locked: boolean; highlight?: number }>()
const tiles = defineModel<string>({ required: true })
const names = ['西岸', '东岸']
const orientations = ['上下直行', '左右直行', '上接右', '右接下', '下接左', '左接上']
const paths = ['M50 0V100', 'M0 50H100', 'M50 0A50 50 0 0 0 100 50',
  'M100 50A50 50 0 0 0 50 100', 'M50 100A50 50 0 0 0 0 50', 'M0 50A50 50 0 0 0 50 0']
const boards = computed(() => props.trip.banks.map((bank, i) => {
  const parts = i === props.trip.stamps ? tiles.value : bank.tiles
  const { path } = followRoad(bank, parts)
  return Array.from(parts, (digit, cell) => ({
    d: paths[Number(digit)], description: orientations[Number(digit)], lit: path.includes(cell),
  }))
}))
function turn(i: number, cell: number) {
  if (props.locked || i !== props.trip.stamps) return
  const before = tiles.value
  tiles.value = before.slice(0, cell) + turnPart(before[cell]!) + before.slice(cell + 1)
}

function navigate(e: KeyboardEvent, cell: number) {
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 2, ArrowUp: -2 }[e.key]
  if (!move || e.altKey || e.metaKey || e.ctrlKey) return
  e.preventDefault()
  const target = e.currentTarget as HTMLButtonElement
  const next = cell + move
  if (Math.abs(move) === 1 && Math.floor(cell / 2) !== Math.floor(next / 2)) return
  target.parentElement?.querySelectorAll('button')[next]?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="post-map" role="group" aria-label="两岸邮路，从左到右，按方向键换格，按空格或回车旋转">
    <div class="post-terrain">
      <div v-for="(name, i) in names" :key="i" class="post-bank" :class="{ future: i > trip.stamps }"
        :style="{ gridColumn: i ? 4 : 2 }" role="group" :aria-label="name">
        <strong class="post-bank-name" :class="{ current: i === trip.stamps }">
          <PetIcon v-if="i < trip.stamps" name="check" />{{ name }}
        </strong>
        <button v-for="(piece, cell) in boards[i]" :key="cell" type="button"
          class="post-tile" :class="{ linked: piece.lit, suggested: i === trip.stamps && highlight === cell }"
          :disabled="i !== trip.stamps" :aria-disabled="locked || i !== trip.stamps"
          :aria-label="names[i] + '第' + (Math.floor(cell / 2) + 1) + '行' + (cell % 2 ? '右格' : '左格') + '，' + piece.description"
          @click="turn(i, cell)" @keydown="navigate($event, cell)">
          <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
            <path :d="piece.d" stroke="var(--track-edge)" stroke-width="37" />
            <path :d="piece.d" stroke="var(--track)" stroke-width="29" />
            <path :d="piece.d" stroke="var(--track-line)" stroke-linecap="round" stroke-dasharray="6 10" stroke-width="4" />
          </svg>
        </button>
      </div>
      <span class="post-pin" :style="{ gridRow: trip.banks[0]!.entry, gridColumn: 1 }">起</span>
      <span class="post-bridge" :class="{ driven: trip.car, sealed: trip.stamps }"
        :style="{ gridRow: trip.banks[0]!.exit, gridColumn: 3 }">
        <b>{{ trip.car ? '驿道' : '石桥' }}</b>
      </span>
      <span class="post-pin end" :style="{ gridRow: trip.banks[1]!.exit, gridColumn: 5 }">收</span>
    </div>
  </div>
</template>
