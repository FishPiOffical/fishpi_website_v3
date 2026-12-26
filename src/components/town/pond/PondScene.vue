<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { spots, type LampColor, type Pond, type PondFriend } from '@/api/v3-town-pond'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import TownFixture from '../TownFixture.vue'
import { lamps, places, tabs, wharf, type PondTab } from './pond'
import PondArt from './PondArt.vue'
import TrailCompanion from './TrailCompanion.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import CraftArt from '@/components/farm/nursery/CraftArt.vue'
import SupperArt from '@/components/farm/SupperArt.vue'
import { stalls } from '@/components/farm/supper'

const props = defineProps<{
  state: Pond | null; tab: PondTab; now: number; peer?: PondFriend; preview?: LampColor
}>()
const emit = defineEmits<{ open: [page: PondTab] }>()
const game = useTownPond()
const across = ref(false)
const view = computed(() => props.peer ?? props.state)
const color = computed(() => props.peer ? props.peer.placed
  : props.preview || (props.tab === 'story' ? props.state?.draft?.color : '') || props.state?.placed)
const display = computed(() => {
  if (props.peer) return color.value || (props.peer.wave && props.peer.wave.expiresAt > props.now ? 'letter' : '')
  if (!props.state || props.state.lamps.length) return color.value
  return color.value || 'letter'
})
const right = computed(() => (view.value?.bank === 'lotus') !== across.value)
const seat = computed(() => !props.peer && props.state?.trail?.pet?.seat ? props.state.trail.pet : null)
const gather = computed(() => props.tab === 'story' && props.state && props.state.spots.length < spots.length)
const scenery = computed(() => {
  const m = props.state?.ferry.scenery?.months[0]
  if (!m) return null
  const flowers = Math.round(m.flowers * 10 / (m.flowers + m.lanterns))
  // 只要当月两边都有人选，少数一侧也留一盏灯或一枝花。
  return m.flowers && m.lanterns ? Math.max(1, Math.min(9, flowers)) : flowers
})
const active = computed(() => props.state?.ferry.stage ?? 0)
const hint = computed(() => {
  if (props.peer) return props.peer.name + '的池塘'
  const d = props.state?.draft
  if (props.tab !== 'story') return ''
  if (d && d.readyAt > props.now) return '灯纸晾晒中'
  if (props.preview) return '试色 · ' + lamps[props.preview]
  return ''
})
watch([() => props.peer?.id, () => view.value?.bank, color], () => { across.value = false })
function sail() {
  if (display.value === 'letter' && !props.peer) emit('open', 'story')
  else across.value = !across.value
}
</script>

<template>
  <section class="town-scene pond-scene" aria-label="溪畔渡口">
    <div class="pond-fireflies" aria-hidden="true"><i v-for="i in 8" :key="i" /></div>
    <div class="town-hud">
      <h1 class="town-badge pond-sign">溪畔渡口</h1>
      <span v-if="hint" class="pond-hint">{{ hint }}</span>
    </div>
    <template v-if="state">
      <div v-if="scenery !== null" class="river-trim" aria-hidden="true">
        <span v-for="n in 10" :key="n" :style="{ left: (3 + (n - 1) * 10) + '%', top: (n % 3) * 14 + '%' }">
          <FarmArt v-if="n <= scenery" :name="n % 2 ? 'rose' : 'daisy'" variant />
          <TownFixture v-else name="sun" />
        </span>
      </div>
      <button class="dock" type="button" :class="'stage-' + active" :aria-label="wharf[active] + '，查看渡口共建'"
        @click="emit('open', 'ferry')">
        <CraftArt v-if="!peer && state.craft" :crop="state.craft" class="private-gift" />
        <TownFixture v-if="view?.stall" class="gift-light" :name="view.stall" />
        <span v-if="seat" class="companion-seat" aria-hidden="true">
          <TrailCompanion :pet="seat" action="idle" />
        </span>
        <span class="plaque">{{ wharf[active] }}<PetIcon name="chevron" /></span>
      </button>
      <button v-if="!peer && state.supper" type="button" class="supper-landing"
        :aria-label="stalls[state.supper.route].name + '，读老客人的回信'" @click="emit('open', 'ferry')">
        <SupperArt :route="state.supper.route" /><span class="plaque">读回信<PetIcon name="chevron" /></span>
      </button>
      <button v-if="display" class="paper-boat" :class="[display, { right, gathering: gather }]" type="button"
        :aria-label="display === 'letter' ? peer ? '拨动祝福纸船' : '打开池塘来信' : '拨动' + lamps[display]"
        @click="sail">
        <span class="ripple"></span><PondArt :name="display" />
      </button>
      <template v-if="gather">
        <button v-for="s in spots" :key="s" type="button" :disabled="game.blocked || state.spots.includes(s)"
          :class="['reed', s, { picked: state.spots.includes(s) }]" :aria-label="places[s] + (state.spots.includes(s) ? '已采集' : '拾芦苇')"
          @click="game.submit('gather', { spot: s })">
          <PondArt name="reeds" /><span class="plaque">{{ places[s] }}<PetIcon name="growth" /></span>
        </button>
      </template>
      <nav class="pond-tabs" aria-label="池塘玩法">
        <template v-for="(item, key) in tabs" :key="key">
          <button v-if="key !== 'trail' || (state.trail && !peer)" type="button" :aria-pressed="tab === key"
            :aria-label="key === 'trail' ? '荷塘小路' : undefined" :disabled="game.confirming || game.busy" @click="emit('open', key)">
            <PetIcon :name="item.icon" />{{ item.label }}
          </button>
        </template>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.pond-scene {
  isolation: isolate; container-type: size;
  background: #145863 url(/images/town/pond.webp) 15% 22% / cover no-repeat;
}
.pond-scene::before {
  content: ""; position: absolute; inset: 0; z-index: -1;
  background: linear-gradient(#1228474a, transparent 23%, transparent 65%, #09364225 78%, #06283299);
}
.pond-scene button:focus-visible { outline-color: #fff8df; }
.pond-sign { padding: 8px 16px; font-size: clamp(17px, 2.5cqw, 23px); }
.pond-hint, .plaque {
  max-width: 48%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  border: 1px solid #fff0bf99; border-radius: 22px; box-shadow: 0 2px 5px #14251d50;
  background: #14383be8; color: #fff5d6; font-size: 13px; font-weight: 700; padding: 6px 14px;
}
.plaque {
  display: flex; align-items: center; gap: 2px; position: absolute; left: 50%; bottom: -12%;
  translate: -50%; max-width: none; padding: 4px 10px; font-size: clamp(12px, 1.6cqw, 14px);
}
.plaque svg { width: 14px; height: 14px; }
.dock {
  position: absolute; width: min(42cqw, 55cqh); aspect-ratio: 1; top: 56%; translate: 0 -50%; right: -4%;
  background: url(/images/town/dock.webp) no-repeat 0 0 / 200% 200%; filter: drop-shadow(0 5px 2px #0d393b7d);
}
.supper-landing {
  position: absolute; left: 2%; bottom: max(19%, 64px); width: min(27cqw, 34cqh);
  filter: drop-shadow(0 5px 3px #093d4091);
}
.supper-landing .supper-art { display: block; width: 100%; }
.supper-landing:hover { filter: brightness(1.1) drop-shadow(0 3px 6px #ffcc699c); }
.supper-landing ~ .paper-boat:not(.right) { left: 40%; }
.pond-scene:has(.supper-landing) .willow { top: 35%; }
.supper-landing:has(~ .reed) { width: min(21cqw, 24cqh); }
.dock.stage-1 { background-position: 100% 0; }
.dock.stage-2 { background-position: 0 100%; }
.dock.stage-3 { background-position: 100% 100%; }
.dock .plaque { bottom: 12%; left: 53%; }
.supper-landing .plaque { bottom: -6%; }
.supper-landing:hover .plaque, .dock:hover .plaque, .reed:hover .plaque { color: #2f432e; background: #fff3d5; }
.dock::before, .dock::after {
  content: ""; position: absolute; bottom: 19%; left: 3%; width: 14%; height: 3%;
  border-block: 1px solid #c1f7e989; border-radius: 50%; pointer-events: none;
}
.dock::after { left: 31%; bottom: 11%; }
.dock.stage-0::after { left: 38%; bottom: 29%; }
.companion-seat { position: absolute; left: 11%; bottom: 33%; width: 34%; aspect-ratio: 1; }
.companion-seat::before {
  content: ""; position: absolute; inset: 73% -1% -3%; border-radius: 50%;
  background: radial-gradient(ellipse, #ffde93 53%, #527699 56% 64%, #f4bf71 66%);
  box-shadow: 0 3px #83522c, 0 5px 5px #40291b96;
}
.stage-0 .companion-seat { left: 37%; bottom: 39%; width: 29%; }
.stage-3 .companion-seat { bottom: 29%; width: 30%; }
.dock .private-gift { position: absolute; width: 26%; left: 30%; top: 48%; }
.river-trim { position: absolute; inset: 70% 4% auto; height: 9%; pointer-events: none; }
.river-trim span { position: absolute; width: min(7.5%, 53px); }
.river-trim .farm-art { width: 100%; filter: drop-shadow(0 2px 5px #ffff9c77); }
.dock .gift-light { position: absolute; top: 52%; left: 49%; width: 21%; }
.stage-3 .gift-light { top: 30%; left: 53%; }
.paper-boat {
  position: absolute; top: 54%; left: 29%; translate: -50% -50%; width: min(23cqw, 32cqh);
  aspect-ratio: 1; transition: top 2.7s ease-in-out, left 2.7s ease-in-out; isolation: isolate;
}
.paper-boat.right { top: 68%; left: 51%; }
.paper-boat.gathering { left: 38%; top: 58%; width: min(17cqw, 22cqh); }
.paper-boat .pond-art, .reed .pond-art { display: block; width: 100%; }
.paper-boat .pond-art { animation: floating 4.5s ease-in-out infinite alternate; filter: drop-shadow(0 6px 3px #093d4091); }
.ripple, .ripple::after {
  position: absolute; inset: 68% -12% 5%; border-radius: 50%; border-block: 2px solid #c2f6fba3; pointer-events: none;
}
.letter .ripple { inset: 60% -10% 15%; }
.ripple::after { content: ""; inset: -12% 8%; animation: water 4s ease-out infinite; }
.moon, .sun { --glow: #76ffffb5; }
.sun { --glow: #ffb52eeb; }
.paper-boat:is(.sun,.moon)::before {
  content: ""; position: absolute; z-index: -1; inset: -15% -8% -24%; pointer-events: none;
  background: radial-gradient(ellipse at 47% 43%, var(--glow) 5%, transparent 61%),
              radial-gradient(ellipse 42% 16% at 50% 75%, var(--glow), transparent);
  mix-blend-mode: screen;
}
.reed {
  position: absolute; translate: -50% -50%; width: clamp(50px, 10cqw, 94px); aspect-ratio: 1;
  transition: opacity .3s, scale .3s; filter: drop-shadow(0 4px 3px #2535109c);
}
.reed.picked { opacity: 0; scale: .55; pointer-events: none; }
.reed .pond-art { animation: twinkle 2s ease-in-out alternate infinite; }
.reed .plaque { color: #3c311a; border-color: #bd8a46; background: #ffefc9; }
.reed .plaque svg { color: #1c6556; }
.willow { top: 44%; left: 15%; }
.bridge { top: 37%; left: 52%; }
.lotus { top: 71%; left: 56%; }
.pond-tabs {
  position: absolute; bottom: 5%; left: 50%; translate: -50%; display: flex; padding: 5px;
  background: #0b3136e8; border: 1px solid #f9dc9dba; color: #fff7db; border-radius: 18px;
  box-shadow: 0 3px 10px #03222c66, inset 0 1px 1px #ffffff40;
}
.pond-tabs button {
  display: flex; justify-content: center; align-items: center; gap: 6px; font-weight: 700; font-size: 15px;
  width: clamp(84px, 13cqw, 110px); min-height: 48px; border-radius: 13px;
}
.pond-tabs button[aria-pressed=true] { color: #462e13; background: linear-gradient(#fffcdf, #f6d298); }
.pond-tabs button:hover:not([aria-pressed=true]) { background: #ffffff16; }
.pond-tabs button:focus-visible { outline-offset: -3px; }
.pond-fireflies { position: absolute; inset: 0; pointer-events: none; }
.pond-fireflies i {
  position: absolute; left: 8%; top: 33%; width: 4px; height: 4px; border-radius: 50%;
  box-shadow: 0 0 9px 3px #ffdf5f; background: #fff7a9; animation: firefly 6s infinite alternate ease-in-out;
}
.pond-fireflies i:nth-child(2) { left: 30%; top: 27%; animation-delay: -2s; }
.pond-fireflies i:nth-child(3) { left: 59%; top: 56%; animation-delay: -4s; }
.pond-fireflies i:nth-child(4) { left: 36%; top: 70%; animation-delay: -1s; }
.pond-fireflies i:nth-child(5) { left: 15%; top: 78%; animation-delay: -5s; }
.pond-fireflies i:nth-child(6) { left: 75%; top: 36%; animation-delay: -3s; }
.pond-fireflies i:nth-child(7) { left: 92%; top: 75%; animation-delay: -4s; }
.pond-fireflies i:nth-child(8) { left: 79%; top: 81%; animation-delay: -1s; }
@keyframes firefly { from { opacity: .2; } 66% { opacity: .92; } to { opacity: .1; translate: 16px -22px; } }
@keyframes twinkle { to { filter: drop-shadow(0 0 7px #ffe88b); translate: 0 -3px; } }
@keyframes floating { from { rotate: -2deg; } to { rotate: 2deg; translate: 0 -3%; } }
@keyframes water { from { opacity: 1; scale: .7; } to { opacity: 0; scale: 1.4; } }
@media (max-width: 940px) {
  .pond-scene { min-height: 0; aspect-ratio: 1.7; }
  .lotus { top: 67%; }
  .paper-boat.right { top: 61%; }
  .pond-tabs { bottom: 3%; }
  .pond-tabs button { min-height: 44px; font-size: 14px; }
}
@media (max-width: 640px) {
  .pond-scene { aspect-ratio: 1.14; }
  .pond-tabs { padding: 3px; border-radius: 15px; }
  .pond-tabs button { width: 20cqw; gap: 4px; font-size: 13px; }
  .pond-tabs svg { width: 16px; height: 16px; }
  .dock { top: 50%; width: 45cqw; }
  .dock .plaque { bottom: 5%; }
  .supper-landing .plaque { padding: 1px 5px; bottom: 0; }
  .pond-hint { margin-top: 3px; font-size: 12px; padding: 4px 8px; }
  .paper-boat { width: 28cqw; }
  .paper-boat.gathering { width: 21cqw; top: 57%; left: 34%; }
  .paper-boat.right { left: 50%; }
  .reed .plaque { gap: 1px; padding: 1px 7px; bottom: -20%; }
  .willow { left: 13%; }
  .bridge { left: 48%; top: 32%; }
  /* 底栏高 52px，荷丛标牌比采集点中心低 35px，两者间至少留 11px。 */
  .lotus { left: 55%; top: min(67%, calc(97% - 98px)); }
}
@container (max-width: 640px) {
  .pond-tabs:has(button:nth-child(5)) button { width: 18cqw; }
}
@container (max-width: 385px) {
  .pond-tabs:has(button:nth-child(5)) button { flex-direction: column; gap: 1px; font-size: 12px; }
}
@media (max-width: 360px) {
  .pond-tabs button { flex-direction: column; gap: 1px; font-size: 12px; }
  .reed .plaque { bottom: -11%; }
  .paper-boat.gathering { left: 31%; }
  .paper-boat.right { top: 57%; }
}
</style>
