<script setup lang="ts">
import { nextTick, ref } from 'vue'
import AlbumExport from '../album/AlbumExport.vue'
import { drawRiddle } from './print'
import { riddleCode, riddleLink, riddlePath, type Puzzle } from './riddle'
import RiddleClues from './RiddleClues.vue'

const props = defineProps<{ puzzle: Puzzle }>()
defineEmits<{ close: [] }>()
const code = riddleCode(props.puzzle)
const path = riddlePath(props.puzzle)
const link = riddleLink(window.location.origin, props.puzzle)
const printing = ref(false)
const copied = ref('')
const manual = ref<HTMLInputElement>()
const target = ref<'题码' | '链接'>('题码')
const copying = ref(false)

async function copy(kind: '题码' | '链接') {
  if (copying.value) return
  target.value = kind
  copying.value = true
  copied.value = ''
  try {
    await navigator.clipboard.writeText(kind === '题码' ? code : link)
    copied.value = kind + '已复制'
  } catch {
    await nextTick()
    manual.value?.focus()
    manual.value?.select()
    copied.value = '复制受限，请手动复制上方的' + kind
  } finally {
    copying.value = false
  }
}
</script>

<template>
  <p>题卡只有谜面和题码，不带昵称、展品或日期。拿到的人无需登录，改版后旧题码依然能用。</p>
  <RiddleClues :puzzle="puzzle" />
  <div class="riddle-share">
    <label for="share-value">题码 · {{ code }}</label>
    <input id="share-value" ref="manual" :value="target === '题码' ? code : link" readonly
      :aria-label="'可手动复制的' + target" spellcheck="false" @click="manual?.select()">
    <div class="winter-pair">
      <button type="button" class="town-secondary" :aria-disabled="copying" @click="copy('题码')">复制题码</button>
      <button type="button" class="town-secondary" :aria-disabled="copying" @click="copy('链接')">复制链接</button>
    </div>
    <p class="town-small" role="status">{{ copied }}</p>
  </div>
  <button type="button" class="town-cta" @click="printing = true">导出匿名题卡</button>
  <div class="town-row">
    <button class="winter-text" type="button" @click="$emit('close')">返回小展</button>
    <a class="winter-text" :href="path" target="_blank" rel="noopener noreferrer">新窗口试答</a>
  </div>
  <AlbumExport v-if="printing" title="匿名题卡" :filename="'小镇留题-' + code + '.png'"
    alt="只有线索和题码的小镇留题" :draw="() => drawRiddle(puzzle)" @close="printing = false" />
</template>
