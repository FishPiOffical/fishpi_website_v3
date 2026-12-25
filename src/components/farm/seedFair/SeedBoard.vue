<script setup lang="ts">
import { computed } from 'vue'
import type { Crop } from '@/api/v3-farm'
import type { PuzzleSeed } from '@/api/v3-farm-puzzles'
import FarmArt from '../FarmArt.vue'

const props = defineProps<{
  crops: Crop[]
  plots?: PuzzleSeed[]
  original?: PuzzleSeed[]
  mode?: 'rotate' | 'keep'
  cursor?: number
  top?: number
  bottom?: number
  disabled?: boolean
}>()
const emit = defineEmits<{ pick: [plot: number] }>()
const slots = computed(() => props.plots?.map((id, index) => {
  const crop = props.crops.find(c => c.id === id)!
  const n = index + 1
  const kept = props.top === n || props.bottom === n
  const changed = props.original && props.original[index] !== id
  const tag = kept ? '留' : changed ? '换' : ''
  const selected = props.mode === 'rotate' ? props.cursor === n : kept
  const desc = '第 ' + n + ' 格，' + crop.name + '，种价 ' + crop.buy + (kept ? '，已留种' : changed ? '，已换后茬' : '')
  return { n, crop, selected, tag, desc }
}))
</script>

<template>
  <div class="seed-desk">
    <div v-if="slots" class="seed-tray" role="group" :aria-label="mode === 'rotate' ? '选格子换后茬' : mode === 'keep' ? '上下排各留一格种' : '六格种法'">
      <component :is="mode ? 'button' : 'div'" v-for="s in slots" :key="s.n" class="seed-packet"
        :class="{ kept: s.tag === '留', changed: s.tag === '换' }"
        :type="mode ? 'button' : undefined" :role="mode ? undefined : 'img'" :aria-label="s.desc"
        :aria-pressed="mode ? s.selected : undefined" :disabled="mode && disabled" @click="mode && emit('pick', s.n)">
        <span class="seed-no">{{ s.n }}</span><span v-if="s.tag" class="seed-tag">{{ s.tag }}</span>
        <FarmArt :name="s.crop.id" />
        <strong>{{ s.crop.name }}</strong>
        <span class="seed-price">种价 {{ s.crop.buy }}</span>
      </component>
    </div>
    <div v-else class="seed-empty"><FarmArt name="sow" /><slot>挑一袋种子，试试新种法。</slot></div>
  </div>
</template>
