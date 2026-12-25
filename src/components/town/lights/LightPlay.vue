<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Pond } from '@/api/v3-town-pond'
import { affected, allLit, cords, lightSolution, lightSteps, pressLight, type LightRun } from '@/api/v3-pond-lights'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import TownFixture from '../TownFixture.vue'
import LightNight from './LightNight.vue'
import { colors, hints, patterns } from './lights'

const props = defineProps<{ run: LightRun; ferry: Pond['ferry'] }>()
const game = useTownPond()
const layout = ref(props.run.initial)
const history = ref<number[]>([])
const hint = ref<number>()
const hover = ref<number>()
const focus = ref<number>()
const solved = computed(() => layout.value === allLit)
const lit = computed(() => layout.value.split('1').length - 1)
const preview = computed(() => {
  const n = hover.value ?? hint.value ?? focus.value
  return n == null || solved.value ? [] : affected(props.run.pattern, n)
})
const x = (n: number) => 159 + n % 4 * 227
const y = (n: number) => n < 4 ? 151 : 435
const hue = (n: number) => props.run.color !== 'mix' ? props.run.color : (n % 2 === Number(n >= 4) ? 'sun' : 'moon')

function cord(a: number, b: number) {
  return 'M' + x(a) + ' ' + y(a) + ' Q' + ((x(a) + x(b)) / 2) + ' ' + ((y(a) + y(b)) / 2 + 37) + ' ' + x(b) + ' ' + y(b)
}
function tap(n: number) {
  if (game.blocked || solved.value) return
  history.value.push(n)
  layout.value = pressLight(props.run.pattern, layout.value, n)
  hint.value = undefined
}
function undo() {
  if (game.blocked) return
  const previous = history.value.pop()
  if (previous != null) layout.value = pressLight(props.run.pattern, layout.value, previous)
  hint.value = undefined
}
function reset() {
  if (game.blocked) return
  history.value = []
  layout.value = props.run.initial
  hint.value = undefined
}
function showHint() {
  if (game.blocked) return
  hint.value = lightSolution(props.run.pattern, layout.value)?.[0]
}
function move(event: KeyboardEvent, n: number) {
  let next: number
  if (!event.key.startsWith('Arrow')) return
  event.preventDefault()
  if (event.key === 'ArrowLeft' && n % 4 > 0) next = n - 1
  else if (event.key === 'ArrowRight' && n % 4 < 3) next = n + 1
  else if (event.key === 'ArrowUp' && n >= 4) next = n - 4
  else if (event.key === 'ArrowDown' && n < 4) next = n + 4
  else return
  const root = (event.currentTarget as HTMLElement).parentElement
  root?.querySelectorAll('button')[next]?.focus({ preventScroll: true })
}
function finish() {
  if (game.blocked || !solved.value) return
  const presses = new Array<number>(8).fill(0)
  for (const n of history.value) presses[n] = 1 - presses[n]!
  void game.submit('light-finish', { switches: presses.join('') })
}
function cancel() {
  void game.submit('light-cancel', {}, { title: '收起灯阵', message: '这次试按会清空。灯册、灯船和已记入的共建都会保留。' })
}
</script>

<template>
  <LightNight :ferry="ferry" playing>
    <div class="lanterns" :class="{ solved }" role="group" aria-label="八盏灯，方向键移动，空格或回车点灯">
      <svg viewBox="0 0 1000 620" preserveAspectRatio="none" aria-hidden="true">
        <g v-for="[a,b] in cords[run.pattern]" :key="a + '-' + b"
          :class="{ connected: preview[0] === a || preview[0] === b }">
          <path class="rope-shadow" :d="cord(a,b)" />
          <path class="rope" :d="cord(a,b)" />
          <path class="twist" :d="cord(a,b)" />
        </g>
      </svg>
      <button v-for="(lamp, n) in layout" :key="n" type="button"
        :class="{ lit: lamp === '1', hinted: hint === n, linked: preview.includes(n) }"
        :style="{ left: x(n) / 10 + '%', top: y(n) / 6.2 + '%' }"
        :aria-label="(n + 1) + ' 号灯，' + (lamp === '1' ? '亮' : '暗') + '，联动 ' + affected(run.pattern, n).slice(1).map(i => i+1).join('、') + ' 号灯'"
        :aria-pressed="lamp === '1'" :aria-disabled="game.blocked || solved" @click="tap(n)" @keydown="move($event, n)"
        @pointerenter="hover = $event.pointerType === 'mouse' ? n : undefined" @pointerleave="hover = undefined"
        @focus="focus = n" @blur="focus = undefined">
        <TownFixture :name="hue(n)" />
        <b>{{ n + 1 }}</b>
      </button>
    </div>
  </LightNight>
  <aside class="lights-sheet play-sheet" aria-label="灯阵操作">
    <header>
      <div class="town-row">
        <span class="lights-kicker">{{ colors[run.color] }}　·　{{ patterns[run.pattern] }}</span>
        <button type="button" class="town-label" :disabled="game.blocked" @click="cancel">收起灯阵</button>
      </div>
      <h2>{{ solved ? '八盏灯都亮了' : '点亮八盏灯' }}</h2>
      <p>点一盏灯，它和灯绳直接连着的灯都会切换明暗。</p>
    </header>
    <div class="progress-note">
      <div class="town-row">
        <strong aria-live="polite">已亮 {{ lit }} / 8 盏</strong>
        <small>已走 {{ history.length }} 步 · 最少 {{ lightSteps[run.pattern] }} 步</small>
      </div>
      <div class="wicks" aria-hidden="true"><i v-for="n in 8" :key="n" :class="{ lit: n <= lit }"></i></div>
      <p aria-live="polite">
        <template v-if="solved">把灯送到渡口，灯景就会收入灯册。</template>
        <template v-else-if="hint != null">试试第 {{ hint + 1 }} 盏，{{ affected(run.pattern, hint).slice(1).map(i => i + 1).join('、') }} 号灯会一起变。</template>
        <template v-else>{{ hints[run.pattern] }}</template>
      </p>
    </div>
    <div class="light-tools">
      <button type="button" class="town-secondary" :disabled="game.blocked || !history.length" @click="undo">
        <PetIcon name="history" />上一步
      </button>
      <button type="button" class="town-secondary" :disabled="game.blocked || !history.length" @click="reset">
        <PetIcon name="refresh" />重摆
      </button>
      <button type="button" class="town-secondary" :disabled="game.blocked || solved" @click="showHint">
        <PetIcon name="wake" />提示
      </button>
    </div>
    <footer class="town-col">
      <small v-if="!solved">已保存这组灯。离开或刷新后从本局开头再试。</small>
      <small v-else>{{ ferry.contributed ? '本周已参与共建，这次只更新灯册。' : '送出后，本周渡口共建记一次。' }}</small>
      <button type="button" class="town-cta" :disabled="game.blocked || !solved" @click="finish">点亮渡口<PetIcon name="chevron" /></button>
    </footer>
  </aside>
</template>

<style scoped>
.lanterns {
  position: absolute; inset: 0;
  background: linear-gradient(180deg, #04173555, #0b224482 50%, #0319376b), radial-gradient(ellipse, #1934524a, #03193724);
}
.lanterns svg { width: 100%; height: 100%; position: absolute; inset: 0; fill: none; pointer-events: none; }
.rope-shadow { stroke: #13283b; stroke-width: 9; }
.rope { stroke: #f6c674; stroke-width: 6; }
.twist { stroke: #98512a; stroke-width: 5; stroke-dasharray: 2 6; }
.connected .rope, .solved .rope { stroke: #fff3b6; stroke-width: 8; }
.connected .twist, .solved .twist { stroke: #df9e3d; }
.lanterns button {
  position: absolute; width: 19%; min-width: 44px; aspect-ratio: 1; transform: translate(-50%, -50%);
  isolation: isolate; border-radius: 42%; display: grid; place-items: center; touch-action: manipulation;
}
.lanterns button[aria-disabled=true] { cursor: default; }
.lanterns button::before {
  content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: radial-gradient(closest-side, #8fd5ff45, transparent);
}
.lanterns button.lit::before {
  background: radial-gradient(closest-side, #fff2b4eb, #ffac455c 60%, transparent);
}
.lanterns button.lit:has(.fixture-moon)::before {
  background: radial-gradient(closest-side, #ebffffeb, #4ffffc57 60%, transparent);
}
.lanterns button .town-fixture { filter: grayscale(.92) sepia(.32) hue-rotate(162deg) saturate(1.8) brightness(.52) drop-shadow(0 0 2px #96c4ec); }
.lanterns button.lit .fixture-sun { filter: brightness(1.22) drop-shadow(0 0 1.5cqw #ffb54e); }
.lanterns button.lit .fixture-moon { filter: brightness(1.23) drop-shadow(0 0 1.5cqw #56eeff); }
.lanterns b {
  position: absolute; display: grid; place-items: center; right: 6%; bottom: 6%; z-index: 1; font: 700 clamp(12px, 2.2cqw, 20px)/1.1 Georgia, serif;
  width: clamp(20px, 4.2cqw, 34px); aspect-ratio: 1; border-radius: 50%; background: #142d4b; color: #e5f3ff;
  border: 1px solid #a5bcd5; box-shadow: 0 2px 4px #05162a9c;
}
.lanterns button.lit b { background: #fff7d9; color: #723609; border-color: #c4782b; }
.lanterns button.linked b { box-shadow: 0 0 0 2px #fff6bd, 0 0 10px #e5c367cc; }
.lanterns button:focus-visible { outline-color: #ffffda; }
.lanterns button.hinted::after {
  content: ''; position: absolute; inset: 3%; pointer-events: none; border: 3px dashed #fff6b1; border-radius: 50%;
  box-shadow: 0 0 10px #ffc355, inset 0 0 10px #ffc355;
}
.play-sheet { justify-content: center; }
.play-sheet > footer { margin-top: 0; }
.progress-note { border-block: 1px dashed var(--town-line); padding: clamp(14px, 1.6vw, 22px) 0; }
.progress-note strong { color: var(--town-amber); font-size: 17px; }
.wicks { display: flex; gap: 6px; margin: 8px 0 14px; }
.wicks i { flex: 1; height: 7px; border-radius: 4px; background: var(--town-line); }
.wicks i.lit { background: #ed9937; }
.light-tools { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
.light-tools .town-secondary { padding-inline: 4px; gap: 4px; }
@media (max-width: 940px) {
  .progress-note { padding-block: 10px; font-size: 14px; }
  .wicks { margin-block: 6px 9px; }
}
@media (max-width: 370px) {
  .light-tools svg { display: none; }
  .progress-note strong { font-size: 15px; }
}
@media (prefers-reduced-motion: no-preference) {
  .lanterns button .town-fixture { transition: filter .2s ease, scale .17s ease; }
  .lanterns button:not([aria-disabled=true]):active .town-fixture { scale: .93; }
  .lanterns button.hinted::after { animation: mark 1.4s ease-in-out 3; }
  @keyframes mark { 50% { scale: 1.1; } }
}
</style>
