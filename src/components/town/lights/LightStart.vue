<script setup lang="ts">
import type { Pond } from '@/api/v3-town-pond'
import { cords, lightColors, lightPatterns, lightSteps, type PondLights } from '@/api/v3-pond-lights'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import TownFixture from '../TownFixture.vue'
import LightNight from './LightNight.vue'
import { colors, patterns, sameScene, type Choice } from './lights'

defineProps<{ book: PondLights; ferry: Pond['ferry'] }>()
defineEmits<{ home: [] }>()
const choice = defineModel<Choice>({ required: true })
const game = useTownPond()
const x = (n: number) => 4 + n % 4 * 14
const y = (n: number) => n < 4 ? 5 : 21
</script>

<template>
  <LightNight :ferry="ferry" :color="choice.color" />
  <aside class="lights-sheet" aria-label="挑选灯色和灯阵">
    <header class="lights-heading">
      <div class="town-row">
        <span class="lights-kicker lights-season">第二年　·　冬</span>
        <button type="button" class="town-label" :disabled="game.busy" @click="$emit('home')"><PetIcon name="home" />回小院</button>
      </div>
      <h2>选一盏自家灯</h2>
      <p>挑好灯色，顺着灯绳，把八盏灯都点亮。</p>
    </header>
    <div role="group" aria-label="自家灯色" class="lights-options colors">
      <button v-for="color in lightColors" :key="color" type="button" :disabled="game.blocked"
        :aria-pressed="choice.color === color" @click="choice = { ...choice, color }">
        <span class="samples" :class="{ pair: color === 'mix' }">
          <TownFixture v-if="color !== 'moon'" name="sun" />
          <TownFixture v-if="color !== 'sun'" name="moon" />
        </span>
        {{ colors[color] }}
      </button>
    </div>
    <div class="town-col">
      <div class="town-row"><h3>选灯阵</h3><small>步数不限</small></div>
      <div role="group" aria-label="灯阵" class="lights-options patterns">
        <button v-for="pattern in lightPatterns" :key="pattern" type="button" :disabled="game.blocked"
          :aria-pressed="choice.pattern === pattern" @click="choice = { ...choice, pattern }">
          <svg viewBox="0 0 50 26" fill="currentColor" aria-hidden="true">
            <line v-for="[a,b] in cords[pattern]" :key="a + '-' + b" :x1="x(a)" :x2="x(b)" :y1="y(a)" :y2="y(b)"
              stroke="currentColor" stroke-width="1.7" />
            <circle v-for="n in 8" :key="n" :cx="x(n-1)" :cy="y(n-1)" r="3.2" />
          </svg>
          {{ patterns[pattern] }}
          <small>最少 {{ lightSteps[pattern] }} 步</small>
        </button>
      </div>
    </div>
    <footer class="town-col">
      <small>{{ ferry.contributed ? '本周共建已记过，仍可收集灯景。' : '点亮整组灯、放灯船、挂灯，每人每周合计共建一次。' }}</small>
      <button type="button" class="town-cta" :disabled="game.blocked"
        @click="game.submit('light-start', { color: choice.color, pattern: choice.pattern })">
        {{ book.pages.some(page => sameScene(page, choice)) ? '再点一回' : '点亮自家灯' }}<PetIcon name="chevron" />
      </button>
    </footer>
  </aside>
</template>

<style scoped>
.lights-options button { gap: 4px; padding: 12px 4px 9px; }
.samples { width: 100%; height: clamp(48px, 5vw, 70px); display: flex; align-items: center; justify-content: center; }
.samples .town-fixture { width: auto; height: 100%; }
.samples.pair .town-fixture { height: 72%; margin-inline: -6%; }
.samples.pair .town-fixture:first-child { align-self: start; }
.samples.pair .town-fixture:last-child { align-self: end; }
.patterns svg { width: 45px; height: 25px; margin-bottom: 3px; color: var(--town-amber); }
.patterns small { font-size: 12px; }
@media (min-width: 941px) and (max-width: 1250px) {
  .lights-sheet { gap: 10px; padding-block: 12px 16px; }
  .lights-sheet > header :is(h2, p) { margin-top: 2px; }
  .lights-options button { padding-block: 6px; gap: 2px; }
  .samples { height: 45px; }
}
@media (max-width: 940px) {
  .lights-options button { padding-block: 8px; gap: 2px; }
  .samples { height: 42px; }
  .patterns svg { width: 38px; height: 20px; }
}
</style>
