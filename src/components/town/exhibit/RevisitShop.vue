<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Memory } from '@/api/v3-town-exhibit'
import { story } from './story'

const props = defineProps<{ memory: Memory; disabled: boolean }>()
const emit = defineEmits<{ revisit: [steps: readonly [string, string, string]] }>()
const scene = computed(() => story(props.memory.piece))
const trail = ref<number[]>([])
const mistake = ref('')
const order = computed(() => {
  // 每段故事有自己的出签顺序，回到这一步时保持一致。
  const options = [[1, 0, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0]]
  return options[props.memory.piece.length % options.length]!
})
function pick(index: number) {
  if (props.disabled) return
  mistake.value = ''
  trail.value = trail.value.includes(index) ? trail.value.filter(i => i !== index) : [...trail.value, index]
}
function revisit() {
  if (props.disabled || trail.value.length !== 3) return
  const first = trail.value.findIndex((index, i) => index !== i)
  if (first !== -1) {
    mistake.value = '第' + ['一', '二', '三'][first] + '件事对不上。点一下可取回，再按先后排一遍。'
    return
  }
  emit('revisit', scene.value.steps)
}
</script>

<template>
  <p>{{ scene.text }}</p>
  <div class="town-row">
    <span class="town-small">按发生的先后点选三件事</span>
    <button class="winter-text" type="button" :disabled="disabled || !trail.length" @click="trail = []; mistake = ''">重排</button>
  </div>
  <div class="winter-steps" role="group" aria-label="重访顺序">
    <button v-for="i in order" :key="i" type="button" :data-step="scene.steps[i]" :disabled="disabled"
      :aria-pressed="trail.includes(i)" @click="pick(i)">
      <b>{{ trail.includes(i) ? trail.indexOf(i) + 1 : '＋' }}</b>{{ scene.phrases[i] }}
    </button>
  </div>
  <p class="winter-sequence" aria-live="polite">
    {{ trail.length ? trail.map(i => scene.phrases[i]).join(' → ') : '先选第一件事' }}
  </p>
  <p v-if="mistake" class="winter-error" role="alert">{{ mistake }}</p>
  <button type="button" class="town-cta" :disabled="disabled || trail.length !== 3" @click="revisit">重温这段回忆</button>
</template>
