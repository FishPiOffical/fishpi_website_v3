<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { guideTones, type GuideTone } from '@/api/v3-town-guide'
import PetIcon from '@/components/pets/PetIcon.vue'
import { useWindChime } from '../useWindChime'
import { echo, rules, tones } from './itinerary'

const props = defineProps<{ signal: GuideTone[]; step: number; paused: boolean; locked: boolean }>()
defineEmits<{ ring: [answer: string] }>()
const { strike, release, silent } = useWindChime()
const taps = ref<GuideTone[]>([])
const full = computed(() => taps.value.length === props.signal.length)
const matched = computed(() => taps.value.join('') === echo(props.signal, props.step))
const words = (notes: GuideTone[]) => notes.map(note => tones[note].name).join(' → ')
function press(note: GuideTone) {
  if (props.locked || props.paused || matched.value) return
  if (full.value) taps.value = []
  taps.value.push(note)
  void strike(tones[note].route)
}
watch(() => props.paused, paused => { if (paused) release() })
</script>

<template>
  <section aria-label="敲响风铃" class="guide-bells">
    <div class="guide-subhead">
      <div><h3>风铃传来</h3><p class="guide-signal">{{ words(signal) }}</p></div>
      <button type="button" class="guide-link" :disabled="!taps.length || locked" @click="taps = []; release()">
        <PetIcon name="refresh" />重敲
      </button>
    </div>
    <p class="guide-copy">{{ rules[step] }}</p>
    <div class="guide-thirds">
      <button v-for="note in guideTones" :key="note" type="button" :data-tone="note"
        :aria-label="'敲' + tones[note].name" :disabled="locked" :aria-disabled="matched || paused" @click="press(note)">
        <PetIcon :name="tones[note].icon" />{{ tones[note].name }}
      </button>
    </div>
    <div class="guide-response" role="status" aria-atomic="true">
      <p v-if="taps.length">你敲了 {{ words(taps) }}</p>
      <p v-if="matched" class="correct">对上了，收下这站的画签吧。</p>
      <p v-else-if="full" class="wrong">顺序不对。再点风铃，从头试一次。</p>
      <p v-else-if="!taps.length">按顺序点上面的铃，静音也能玩。</p>
      <p v-if="silent">声音暂不可用，可以按文字继续。</p>
    </div>
    <button type="button" class="town-cta" :disabled="locked || paused || !matched" @click="$emit('ring', taps.join(''))">
      收下画签<PetIcon name="chevron" />
    </button>
  </section>
</template>

<style scoped>
.guide-bells h3 { margin-bottom: 4px; }
.guide-signal {
  color: var(--town-green); font-family: var(--town-title); font-weight: 900; letter-spacing: .035em;
  font-size: clamp(19px, 1.7vw, 24px);
}
.guide-bells .guide-thirds { margin-top: 14px; }
.guide-bells [data-tone] {
  position: relative; display: flex; min-height: 64px; flex-direction: column; gap: 3px; justify-content: center;
  align-items: center; background: #f8ffed; color: #236240; border-radius: 12px; border: 1px solid #93b18d;
  font-size: 15px; font-weight: 750; box-shadow: 0 3px #699065; touch-action: manipulation;
}
.guide-bells [data-tone="W"] { color: #105c68; background: #eefbff; border-color: #87b9bb; box-shadow: 0 3px #689598; }
.guide-bells [data-tone="B"] { color: #8a4b14; background: #fff2d6; border-color: #d7a45c; box-shadow: 0 3px #b38851; }
.guide-bells [data-tone]:enabled:active { transform: translateY(2px); box-shadow: none; }
.guide-bells [data-tone][aria-disabled="true"] { cursor: default; }
.guide-bells [data-tone] svg { width: 22px; height: 22px; }
.guide-response {
  font-size: 13px; color: var(--town-muted); display: flex; flex-direction: column; align-items: center;
  justify-content: center; min-height: 58px; padding-top: 4px;
}
.correct { color: var(--town-green); }
.wrong { color: var(--town-danger); }
@media (max-width: 1199px) {
  .guide-bells h3 { display: none; }
  .guide-bells .guide-copy { margin-top: 0; }
  .guide-bells .guide-thirds { margin-top: 8px; }
  .guide-bells [data-tone] { flex-direction: row; gap: 5px; min-height: 46px; font-size: 14px; }
  .guide-bells [data-tone] svg { width: 19px; height: 19px; }
  .guide-response { min-height: 44px; line-height: 1.4; }
}
@media (hover: hover) {
  .guide-bells [data-tone]:enabled:not([aria-disabled="true"]):hover { outline: 2px solid currentColor; }
}
</style>
