<script setup lang="ts">
import { computed, useId } from 'vue'
import { formationArtLevel } from './formationArt'
import FormationRim from './FormationRim.vue'

const props = withDefaults(defineProps<{ level: number; seated?: boolean; active?: boolean }>(), { active: false })
const tier = computed(() => formationArtLevel(props.level))
const id = useId()
const jade = 'url(#' + id + '-jade)'
const gold = 'url(#' + id + '-gold)'
</script>

<template>
  <span class="formation-stone" :class="{ 'stone-seated': seated }" :data-level="tier" aria-hidden="true">
    <img src="https://file.fishpi.cn/yui/files/2026/11/30/275241.webp" width="400" height="320" alt="">
    <svg v-if="tier" class="stone-inlay" viewBox="0 0 400 320" :preserveAspectRatio="seated ? 'none' : 'xMidYMid meet'" focusable="false">
      <defs>
        <radialGradient :id="id + '-jade'" cx="34%" cy="23%" r="80%">
          <stop stop-color="#c6eee0"/><stop offset=".35" stop-color="#78c6a5"/><stop offset=".75" stop-color="#338a71"/><stop offset="1" stop-color="#235e54"/>
        </radialGradient>
        <linearGradient :id="id + '-gold'" x2=".35" y2="1">
          <stop stop-color="#fff1c5"/><stop offset=".3" stop-color="#d0ad65"/><stop offset=".58" stop-color="#f6df9b"/><stop offset="1" stop-color="#b38a49"/>
        </linearGradient>
        <g :id="id + '-eye'">
          <path d="M0 -13 Q5 -6 13 0 Q6 5 0 13 Q-6 5 -13 0 Q-5 -6 0 -13Z" :fill="gold" stroke="#795f3f" stroke-width="1.4"/>
          <path d="M0 -9 Q5 -4 9 0 Q4 4 0 9 Q-4 5 -9 0Z" :fill="jade" stroke="#577255" stroke-width="1"/>
          <path d="M-6 0L0 -6 4 -3" fill="none" stroke="#def6ce" stroke-width="1.2"/>
        </g>
      </defs>
      <!-- Project the engraving onto the top face of the original stone. -->
      <g transform="translate(200 123) scale(1 .68)" stroke-linejoin="round" stroke-linecap="round">
        <g data-unlock="1">
          <circle r="31" :fill="jade" stroke="#738a6f" stroke-width="2.2"/>
          <circle r="28" fill="none" :stroke="gold" stroke-width="1.7"/>
          <path d="M-20 7 C-16 -6 -6 -15 4 -13 C11 -12 9 -6 4 -7 C-4 -9 -9 -3 -11 0 Q1 -7 15 -4 Q8 0 5 7 Q0 16 -12 15 Q-5 12 -4 6 Q-10 7 -15 11Z" :fill="gold"/>
        </g>
        <g v-if="tier >= 2" data-unlock="2" fill="none">
          <circle r="82" stroke="#396e5d" stroke-width="5"/>
          <circle r="83.5" :stroke="gold" stroke-width="1.7"/>
          <circle r="79.3" stroke="#aed3a4" stroke-width="1.1"/>
        </g>
        <g v-if="tier >= 3" data-unlock="3">
          <g v-for="i in 4" :key="i" :transform="'rotate(' + (i - 1) * 90 + ') translate(0 -113)'">
            <path d="M-23 0 Q-13 -4 -8 -12 L0 -18 L8 -12 Q13 -4 23 0 Q12 5 7 13 L0 17 L-8 11 Q-14 4 -23 0Z" fill="#396f60" :stroke="gold" stroke-width="2.3"/>
            <use :href="'#' + id + '-eye'" transform="scale(1.18)"/>
          </g>
        </g>
        <g v-if="tier >= 4" data-unlock="4">
          <g v-for="i in 4" :key="i" :transform="'rotate(' + (i - 1) * 90 + ')'">
            <path d="M-6 -33 Q-12 -47 -8 -57 Q-7 -62 -2 -65 Q-4 -55 0 -53 Q7 -62 4 -74 Q17 -62 10 -52 Q5 -44 0 -32Z" fill="#50957b" fill-opacity=".85" stroke="#54755c" stroke-width="1.4"/>
            <path d="M-2 -33 Q-7 -45 0 -53 Q6 -59 6 -68" fill="none" :stroke="gold" stroke-width="2"/>
          </g>
        </g>
        <g v-if="tier >= 5" data-unlock="5">
          <g v-for="i in 4" :key="i" :transform="'rotate(' + (45 + (i - 1) * 90) + ') translate(0 -133)'">
            <path d="M-25 -7 Q-14 -10 -6 -4 L0 -18 L6 -4 Q15 -9 25 -7 Q18 5 7 7 L0 14 L-7 7 Q-19 4 -25 -7Z" fill="#518774" :stroke="gold" stroke-width="2"/>
            <use :href="'#' + id + '-eye'"/>
          </g>
        </g>
        <g v-if="tier >= 6" data-unlock="6" fill="none">
          <circle r="150" stroke="#486e5c" stroke-width="5"/>
          <circle r="150" :stroke="gold" stroke-width="2.8"/>
          <circle r="155" stroke="#a98d55" stroke-width="1.4"/>
        </g>
        <g v-if="tier >= 7" data-unlock="7">
          <g v-for="i in 8" :key="i" :transform="'rotate(' + (22.5 + (i - 1) * 45) + ') translate(0 -134)'">
            <path d="M-18 6 Q-10 5 -9 -1 C-8 -8 -1 -10 5 -7 Q12 -4 8 0 Q5 3 2 0 Q6 0 6 -3 C4 -7 -3 -6 -4 -1 Q-4 4 1 6 Q-9 4 -18 8Z" fill="#507960" :stroke="gold" stroke-width="1.7"/>
          </g>
        </g>
        <g v-if="tier >= 8" data-unlock="8" fill="none">
          <g v-for="i in 8" :key="i" :transform="'rotate(' + (i - 1) * 45 + ')'">
            <path d="M-19 -83 Q-9 -90 0 -100 Q9 -90 19 -83 Q8 -86 0 -89 Q-8 -86 -19 -83Z" fill="#4e917a" stroke="#c6ae76" stroke-width="1.6"/>
            <path d="M0 -94L0 -104" :stroke="gold" stroke-width="2.3"/>
          </g>
        </g>
        <g v-if="tier >= 9" data-unlock="9" :stroke="gold">
          <circle r="35" fill="none" stroke-width="2.4"/>
          <g v-for="i in 8" :key="i" :transform="'rotate(' + (i - 1) * 45 + ') translate(0 -158)'">
            <path d="M-10 0 Q-3 -2 0 -7 Q3 -2 10 0 Q4 1 0 5 Q-4 1 -10 0Z" fill="#e7bd70" stroke-width="1.5"/>
          </g>
          <!-- The last inlay wraps the stone's existing front bevel, below the seated figure. -->
          <path d="M-179 120 C-149 198 -73 244 0 246 C77 244 148 197 179 120 C156 209 83 263 0 265 C-82 262 -155 212 -179 120Z"
            fill="#537d61" fill-opacity=".85" stroke-width="3"/>
          <path d="M-15 255 Q-5 252 0 245 Q5 252 15 255 Q5 258 0 263 Q-5 258 -15 255Z" fill="#eed698" stroke-width="1.4"/>
        </g>
      </g>
      <FormationRim :level="tier" :active="active" :prefix="id" />
    </svg>
  </span>
</template>

<style scoped>
.formation-stone { display: block; position: relative; aspect-ratio: 5 / 4; }
.formation-stone img, .stone-inlay { position: absolute; inset: 0; display: block; width: 100%; height: 100%; transform: scale(.88); }
.formation-stone img { object-fit: contain; }
.formation-stone.stone-seated img { object-fit: fill; }
.stone-inlay { overflow: visible; pointer-events: none; }
</style>
