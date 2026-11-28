<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ level: number; active: boolean; prefix: string }>()
const paint = (name: string) => 'url(#' + props.prefix + '-' + name + ')'
// Reflections cluster around the clasp, quarter marks and lamps. Coordinates stay stable on refresh.
const motes = [
  { tier: 1, x: 204, y: 235 }, { tier: 1, x: 195, y: 115 }, { tier: 1, x: 56, y: 149 },
  { tier: 2, x: 9, y: 97 }, { tier: 2, x: 388, y: 104 },
  { tier: 3, x: 298, y: 8 }, { tier: 4, x: 116, y: 70 },
  { tier: 5, x: 38, y: 162 }, { tier: 5, x: 362, y: 163 },
  { tier: 6, x: 285, y: 248 }, { tier: 7, x: 197, y: -11 },
  { tier: 8, x: 73, y: 100 }, { tier: 9, x: 253, y: 206 },
]
const lit = computed(() => motes.filter(m => m.tier <= props.level))
</script>

<template>
  <g stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <g :id="prefix + '-cloud-ear'">
        <path d="M8 -10 Q-3 -12 -8 -21 Q-11 -15 -10 -9 C-26 -18 -36 -9 -32 2 Q-28 14 -14 9 Q-12 17 4 16 L11 4Z"
          fill="#416d60" :stroke="paint('gold')" stroke-width="2.6"/>
        <path d="M6 5 Q-2 10 -12 4 C-16 0 -19 -3 -23 0 Q-26 3 -23 5 C-31 4 -30 -5 -24 -6 Q-16 -11 -10 -2 Q-3 5 6 0Z"
          :fill="paint('gold')" stroke="#8e794f" stroke-width="1"/>
      </g>
      <g :id="prefix + '-spire'">
        <path d="M-16 3 L-24 -13 L-21 -24 L-10 -18 L-7 -6 L-10 -31 L-4 -45 L4 -33 L5 -11 L12 -25 L19 -29 L20 -17 L12 2Z"
          :fill="paint('jade')" stroke="#466f61" stroke-width="2"/>
        <path d="M-4 -41 L-3 -5 M-21 -21 L-13 -5 M17 -25 L10 -4" fill="none" stroke="#d9f2d0" stroke-width="2"/>
        <path d="M-19 -2 Q0 6 18 -3 L13 6 Q-1 11 -15 6Z" :fill="paint('gold')" stroke="#776348" stroke-width="1.5"/>
      </g>
      <g :id="prefix + '-lamp'">
        <path d="M-17 0 L-13 -5 L-6 -7 L-4 -13 L4 -13 L6 -7 L13 -5 L17 0 Q2 7 -17 0Z" :fill="paint('gold')" stroke="#715e43" stroke-width="1.6"/>
        <path d="M-16 -22 Q-12 -10 0 -9 Q13 -11 16 -22 Q5 -16 0 -21 Q-7 -17 -16 -22Z" fill="#5d806a" :stroke="paint('gold')" stroke-width="2.2"/>
        <path d="M0 -18 C-14 -17 -13 -29 -6 -35 Q-3 -38 -3 -43 C3 -41 10 -33 10 -28 Q13 -20 0 -18Z" :fill="paint('jade')" stroke="#486f60" stroke-width="1.8"/>
        <path d="M-3 -22 Q-9 -28 -3 -34 Q-4 -28 -1 -28 Q3 -26 1 -22Z" fill="#fff0be"/>
      </g>
      <g :id="prefix + '-pendant'">
        <path d="M0 -4 Q-7 0 -2 7 L0 18 M1 4 L5 13" fill="none" stroke="#957244" stroke-width="3"/>
        <path d="M0 10 Q9 18 9 28 Q6 36 0 39 Q-7 35 -9 28 Q-10 20 0 10Z" :fill="paint('jade')" :stroke="paint('gold')" stroke-width="2.5"/>
        <path d="M-3 26 Q-3 21 1 19" fill="none" stroke="#e5f4cc" stroke-width="2.2"/>
      </g>
      <radialGradient :id="prefix + '-glimmer'">
        <stop stop-color="#fffbd9"/><stop offset=".21" stop-color="#e0ffe5" stop-opacity=".94"/>
        <stop offset=".48" stop-color="#a5efd0" stop-opacity=".55"/><stop offset="1" stop-color="#94e7c7" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g data-rim-tier="1" transform="translate(200 253)">
      <path d="M-14 -8 Q0 -13 14 -8 L13 4 Q9 16 0 19 Q-10 16 -13 4Z" fill="#506f5c" :stroke="paint('gold')" stroke-width="2.5"/>
      <use :href="'#' + prefix + '-eye'" transform="translate(0 1) scale(.82)"/>
    </g>
    <g v-if="level >= 2" data-rim-tier="2">
      <use :href="'#' + prefix + '-cloud-ear'" transform="translate(15 125)"/>
      <use :href="'#' + prefix + '-cloud-ear'" transform="translate(385 125) scale(-1 1)"/>
    </g>
    <g v-if="level >= 3" data-rim-tier="3">
      <use :href="'#' + prefix + '-spire'" transform="translate(92 46) rotate(-13)"/>
      <use :href="'#' + prefix + '-spire'" transform="translate(308 46) rotate(13) scale(-1 1)"/>
    </g>
    <g v-if="level >= 4" data-rim-tier="4" transform="translate(200 124) scale(1 .68)" fill="none">
      <path d="M0 -155 L155 0 L0 155 L-155 0Z" stroke="#8c8055" stroke-width="2.6"/>
      <path d="M0 -155 L155 0 L0 155 L-155 0Z" stroke="#eed6a0" stroke-width="1.3"/>
      <g v-for="i in 4" :key="i" :transform="'rotate(' + (45 + (i - 1) * 90) + ')'">
        <path d="M-43 -165 Q0 -184 43 -165 M-12 -172 L0 -151 L12 -172" stroke="#387d68" stroke-width="4.5"/>
        <path d="M-43 -165 Q0 -180 43 -165 M-10 -171 L0 -155 L10 -171" :stroke="paint('gold')" stroke-width="2"/>
      </g>
    </g>
    <g v-if="level >= 5" data-rim-tier="5">
      <use :href="'#' + prefix + '-lamp'" transform="translate(35 207)"/>
      <use :href="'#' + prefix + '-lamp'" transform="translate(365 207)"/>
    </g>
    <g v-if="level >= 6" data-rim-tier="6">
      <use :href="'#' + prefix + '-pendant'" transform="translate(93 253) rotate(9)"/>
      <use :href="'#' + prefix + '-pendant'" transform="translate(307 253) rotate(-9)"/>
    </g>
    <g v-if="level >= 7" data-rim-tier="7" transform="translate(200 10)">
      <path d="M-38 4 Q-43 -3 -42 -10 Q-30 -3 -24 -6 Q-27 -11 -25 -16 Q-12 -8 -8 -10 L0 -26 L8 -10 Q16 -9 25 -16 Q27 -11 24 -6 Q30 -3 42 -10 Q42 -1 36 5 Q0 16 -38 4Z" fill="#457c6a" :stroke="paint('gold')" stroke-width="2.4"/>
      <use :href="'#' + prefix + '-eye'" transform="translate(0 -7)"/>
    </g>
    <g v-if="level >= 8" data-rim-tier="8" transform="translate(200 124) scale(1 .68)" fill="none">
      <path d="M-110 -110 H110 V110 H-110Z" stroke="#59846d" stroke-width="2.8"/>
      <path d="M-110 -110 H110 V110 H-110Z" :stroke="paint('gold')" stroke-width="1.5"/>
      <g v-for="i in 8" :key="i" :transform="'rotate(' + (22.5 + (i - 1) * 45) + ')'">
        <path d="M-24 -170 Q0 -179 24 -170 L9 -163 L0 -156 L-9 -163Z" fill="#427763" :stroke="paint('gold')" stroke-width="2.3"/>
        <path d="M-9 -167 L0 -170 L9 -167" stroke="#ead5a0" stroke-width="2"/>
      </g>
    </g>
    <g v-if="level >= 9" data-rim-tier="9" transform="translate(200 286)">
      <path d="M-61 -14 Q-51 -9 -41 -11 Q-45 -17 -43 -21 Q-26 -10 -20 -12 Q-11 -12 0 -22 Q11 -12 20 -12 Q26 -10 43 -21 Q45 -17 41 -11 Q51 -9 61 -14 Q58 -3 40 0 Q20 3 13 12 L0 25 L-13 12 Q-20 3 -40 0 Q-56 -3 -61 -14Z" :fill="paint('gold')" stroke="#836b47" stroke-width="2.3"/>
      <path d="M-43 -7 Q-29 -2 -18 -6 Q-6 -6 0 -16 Q6 -6 18 -6 Q28 -2 43 -7 Q31 1 18 2 Q8 5 0 17 Q-8 5 -18 2 Q-30 1 -43 -7Z" fill="#487a68"/>
      <use :href="'#' + prefix + '-eye'" transform="translate(0 1)"/>
    </g>
    <g v-if="active" class="rim-motes">
      <g v-for="(m, i) in lit" :key="i" :transform="'translate(' + m.x + ' ' + m.y + ')'">
        <g class="rim-mote" :style="{ animationDelay: -(i * 1.73) + 's', animationDuration: (4.4 + (i % 4) * .45) + 's' }">
          <circle :r="i % 3 === 0 ? 13 : 10" :fill="paint('glimmer')"/>
          <path d="M0 -5 Q.7 -1 4 0 Q.7 1 0 5 Q-.8 1 -4 0 Q-.8 -1 0 -5Z" :fill="i % 2 ? '#efffeb' : '#fff0b4'"/>
        </g>
      </g>
    </g>
  </g>
</template>

<style scoped>
.rim-motes { display: none; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .rim-motes { display: inline; }
  .rim-mote { animation: rim-glimmer ease-in-out infinite; }
}
@keyframes rim-glimmer {
  0%, 100% { opacity: .08; }
  53% { opacity: .95; }
}
</style>
