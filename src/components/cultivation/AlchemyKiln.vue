<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import type { CultivationRefinedPill } from '@/api/v3-cultivation'
import PillIcon from './PillIcon.vue'

const props = defineProps<{ refining?: boolean; refined?: CultivationRefinedPill | null }>()
const flameId = useId()
const heating = ref(!!props.refining)
const rising = shallowRef<CultivationRefinedPill | null>(null)
const warmupMs = 900
const releaseMs = 2400
let litAt = Date.now()
let timer: ReturnType<typeof setTimeout> | undefined

watch([() => props.refining, () => props.refined], ([refining, result], [, previous]) => {
  clearTimeout(timer)
  if (refining) {
    litAt = Date.now()
    rising.value = null
    heating.value = true
    return
  }
  if (!result || result === previous) {
    heating.value = false
    rising.value = null
    return
  }
  // A quick receipt still gets a visible flame. Only the illustration waits.
  const elapsed = heating.value ? Date.now() - litAt : 0
  heating.value = true
  timer = setTimeout(() => {
    heating.value = false
    rising.value = result
    timer = setTimeout(() => { rising.value = null }, releaseMs)
  }, Math.max(0, warmupMs - elapsed))
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="kiln-stage" :class="{ heating, releasing: rising }" aria-hidden="true">
    <div class="fire-bed">
      <svg viewBox="0 0 120 48" preserveAspectRatio="none" focusable="false">
        <defs><linearGradient :id="flameId" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#ffd688"/><stop offset=".52" stop-color="#fa8b2d"/>
          <stop offset=".84" stop-color="#c14d24"/><stop offset="1" stop-color="#9d4525" stop-opacity="0"/>
        </linearGradient></defs>
        <g class="flame-tongues" :fill="'url(#' + flameId + ')'">
          <path d="M9 40C5 34 12 29 9 22c4 2 6 6 7 8 2-12 11-15 9-25 9 12-1 18 5 25 1-5 6-9 7-12 3 11 4 17-2 22-6 5-20 6-26 0Z"/>
          <path d="M33 42c-6-6 2-13 1-20 3 1 6 5 6 8 7-14 15-16 12-29 13 12 1 23 9 29 3-9 12-14 10-24 10 12-1 18 5 24 4-4 7-7 6-12 8 12 8 18 3 24-15 4-38 5-52 0Z"/>
          <path d="M82 41c-5-5-1-12 2-17 1 4 2 7 5 8-2-10 9-16 7-26 10 10 1 17 7 24 3-3 6-6 6-11 4 8 7 15 2 21-5 5-23 6-29 1Z"/>
        </g>
        <g class="flame-hearts" fill="#ffd57e">
          <path d="M15 37c0-5 7-7 7-14 3 5-1 9 4 11 2-3 2-5 3-7 3 9-1 13-6 13-4 0-7-1-8-3Z"/>
          <path d="M86 38c2-4 5-5 6-9 1 2 1 4 3 5 4-3 5-7 5-11 4 7 2 9 5 13-2 4-13 6-19 2Z"/>
        </g>
      </svg>
    </div>
    <span v-if="rising" class="kiln-mouth"></span>
    <img class="vessel" src="https://file.fishpi.cn/yui/files/2026/11/30/275068.webp" alt="" width="560" height="560" decoding="async">
    <img v-if="rising" class="lid" src="https://file.fishpi.cn/yui/files/2026/11/30/275068.webp" alt="" width="560" height="560">
    <span class="vent-light"></span>
    <span v-if="rising" class="rising-pill"><PillIcon :pill="rising.pill" :grade="rising.grade" /></span>
  </div>
</template>

<style scoped>
.kiln-stage { position: relative; isolation: isolate; aspect-ratio: 1; pointer-events: none; }
.vessel, .lid { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
/* Split the painted lid at the bronze lip only while it is open. */
.releasing .vessel { clip-path: polygon(0 0, 23% 0, 23% 30%, 77% 30%, 77% 0, 100% 0, 100% 100%, 0 100%); }
.lid { clip-path: inset(0 23% 70%); transform: translate(-22%, -3%) rotate(-12deg); transform-origin: 50% 30%; }
.kiln-mouth { position: absolute; left: 24%; top: 27%; width: 52%; height: 7%; border-radius: 50%;
  background: radial-gradient(ellipse, #ffd67d, #a64413 42%, #342019 75%); }
.fire-bed { position: absolute; inset: 64% 10% 0; opacity: 0; transform-origin: 50% 76%;
  background: radial-gradient(ellipse 49% 31% at 50% 70%, #f8aa4aa8, #ec793234 58%, transparent); }
.fire-bed svg { position: absolute; left: 8%; bottom: 19%; width: 84%; height: 75%; }
.flame-tongues, .flame-hearts { transform-origin: 50% 86%; }
.vent-light { position: absolute; left: 37%; top: 22%; width: 26%; height: 8%; opacity: 0; border-radius: 50%;
  background: radial-gradient(ellipse, #ffdf7bba, #fd8d3055 43%, transparent 73%); mix-blend-mode: screen; }
.heating .fire-bed, .heating .vent-light { opacity: 1; }
.rising-pill { position: absolute; left: 50%; top: 30%; width: 29%; aspect-ratio: 1; display: grid; --pill-size: 100%;
  transform: translate(-50%, -125%); }
.rising-pill :deep(.pill-icon) { filter: drop-shadow(0 0 .36em var(--glow)); }
@media (prefers-reduced-motion: no-preference) {
  .fire-bed, .vent-light { transition: opacity .32s ease-out; }
  .heating .fire-bed, .heating .vent-light { animation: kindle .9s ease-out both; }
  .heating .flame-tongues { animation: lick .95s ease-in-out infinite alternate; }
  .heating .flame-hearts { animation: lick .72s -.3s ease-in-out infinite alternate; }
  .lid { animation: lift-lid 2.4s both; }
  .rising-pill { animation: emerge 2.4s both; }
}
@keyframes kindle {
  from { opacity: .08; transform: scale(.75); }
  to { opacity: 1; transform: scale(1); }
}
@keyframes lick {
  from { transform: skew(-4deg) scale(.97, .81); }
  to { transform: skew(3deg) scale(1, 1.04); }
}
@keyframes lift-lid {
  0%, 100% { transform: none; }
  23%, 84% { transform: translate(-22%, -3%) rotate(-12deg); }
}
@keyframes emerge {
  0%, 10% { opacity: 0; transform: translate(-50%, -35%) scale(.25); }
  28% { opacity: 1; }
  62%, 85% { opacity: 1; transform: translate(-50%, -125%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -134%) scale(.96); }
}
</style>
