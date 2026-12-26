<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import { computed, watch } from 'vue'
import type { TrialId } from '@/api/v3-farm-trial'
import TrialArt from '@/components/farm/TrialArt.vue'
import type { Town } from '@/api/v3-town'
import { guestIds, nextGuest, type Banner, type Harvest } from '@/api/v3-town-harvest'
import { petPortrait } from '@/components/pets/animations'
import PetAnimation from '@/components/pets/PetAnimation.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import { gameScene } from '@/utils/parkGameArt'
import TownArt from '../TownArt.vue'
import { petCanSearch, routes } from '../town'
import { useWindChime } from '../useWindChime'
import { flags, guests, plate, type Plate } from './menu'
import HarvestBanner from './HarvestBanner.vue'
import HarvestGuest from './HarvestGuest.vue'
import HarvestPlate from './HarvestPlate.vue'

const props = defineProps<{
  state: Town; market: Harvest; now: number; preparing: boolean; stale: boolean
  preview?: Plate; flag?: Banner; special?: TrialId
}>()
const emit = defineEmits<{ flags: []; kitchen: [] }>()
const { play, ringing, silent, release } = useWindChime()
watch(() => props.state.tune, release)
const pet = computed(() => {
  const p = props.state.pet
  if (p && !props.stale && petCanSearch(p, props.now) && petPortrait(p.species)) return p
})
const banner = computed(() => props.flag || props.market.banner)
const orders = computed(() => props.preparing ? [] : props.market.shift?.orders ?? [])
const waiting = computed(() => props.preparing ? undefined : nextGuest(props.market))
const guest = computed(() => waiting.value && waiting.value.readyAt <= props.now ? waiting.value.guest : undefined)
const served = computed(() => orders.value.filter(o => o.crop !== null))
const last = computed(() => served.value.at(-1))
const visitor = computed(() => guest.value ?? last.value?.guest)
const night = computed(() => !!served.value.length || !!props.special)
const specialDish = computed(() => props.special ?? (props.preparing && !props.preview ? props.state.farm?.trial?.featured : null))
const onCounter = computed(() => {
  if (props.preview) return props.preview
  if (last.value && !guest.value) return plate(last.value.dish, last.value.crop ?? '')
  if (props.preparing) return plate('cake')
})
const line = computed(() => orders.value.length
  ? orders.value.map(o => ({ guest: o.guest, served: o.crop !== null, ready: o.readyAt <= props.now }))
  : guestIds.map(guest => ({ guest, served: false, ready: false })))
</script>

<template>
  <section class="quay" :class="{ night }" aria-label="河畔餐车">
    <div class="backdrop">
      <div class="stage">
        <img :src="townImage('town/harvest/dusk.webp')" class="scenery" alt="" fetchpriority="high" />
        <img :src="townImage('town/harvest/night.webp')" class="scenery after-dark" alt="" />
        <div class="glow" aria-hidden="true"></div>
        <div class="steam" aria-hidden="true"><i></i><i></i><i></i></div>
        <h1 class="shop-title"><span>秋</span>丰收夜市</h1>
        <button v-if="banner" type="button" class="hung" :aria-label="'查看摊旗，' + flags[banner].title" @click="emit('flags')">
          <HarvestBanner :name="banner" />
        </button>
        <button v-if="state.tune" class="chime" type="button" :class="{ ringing }"
          :aria-label="'敲响' + routes[state.tune].sound" @click="play(state.tune)">
          <img v-if="state.pet?.forestChime" :src="gameScene('chime')" alt="" />
          <TownArt v-else name="chime" />
        </button>
        <div v-if="ringing" class="tune" role="status">{{ silent ? '浏览器暂时不能播放声音' : state.tune && routes[state.tune].sound }}</div>
        <TrialArt v-if="specialDish" class="plated" :recipe="specialDish" kind="dish" />
        <HarvestPlate v-else-if="onCounter" class="plated" :class="onCounter.dish" :key="onCounter.name" :meal="onCounter" />
        <div v-if="pet" class="companion">
          <PetAnimation :key="pet.id" :species="pet.species" :image="petPortrait(pet.species)!" :alt="pet.name + '陪你出摊'" />
        </div>
        <TrialArt v-if="special" :key="special" class="visitor local-guest" :recipe="special" kind="visitor" />
        <button v-else-if="visitor" type="button" :key="visitor" class="visitor"
          :aria-label="guest ? '招呼' + guests[guest].name : '回到摊前'" @click="emit('kitchen')">
          <HarvestGuest :name="visitor" />
        </button>
        <span v-if="visitor && !guest && !special" class="parting">{{ guests[visitor].thanks }}</span>
      </div>
    </div>
    <ol class="line" aria-label="今晚的客人">
      <li v-for="{ guest: id, served: done, ready } in line" :key="id" :class="{ here: guest === id }">
        <span class="portrait"><HarvestGuest :name="id" /></span>
        <span>{{ guests[id].short }}
          <small v-if="done"><PetIcon name="check" />已招待</small>
          <small v-else-if="preparing">待开摊</small>
          <small v-else-if="guest === id">在摊前</small>
          <small v-else>{{ ready ? '排队中' : '在路上' }}</small>
        </span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.quay { min-width: 0; display: flex; flex-direction: column; background: #48271f; color: #ffefc5; }
.backdrop {
  flex: 1; display: flex; isolation: isolate; position: relative;
  overflow: hidden; background: #934524;
}
.night .backdrop { background-color: #152d42; }
.stage { position: relative; width: 100%; aspect-ratio: 3/2; container-type: inline-size; isolation: isolate; }
.scenery { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; user-select: none; }
.after-dark { opacity: 0; transition: opacity 1.4s ease-in-out; }
.night .after-dark { opacity: 1; }
.shop-title {
  display: flex; align-items: center; gap: .4em; padding: .32em .65em .32em .42em;
  position: absolute; top: 4%; left: 3.5%; font-size: clamp(17px, 3.2cqw, 30px); letter-spacing: .06em;
  background: #422419f2; border-radius: 6px; color: #ffedae; border: 1px solid #ffcc75;
  box-shadow: inset 0 0 0 3px #4f291d, inset 0 0 0 4px #e29a4e88, 0 4px 10px #37110544;
}
.shop-title span { font-size: .71em; border-radius: 4px; padding: .08em .18em; color: #fff2c8; border: 1px solid #ffbd6a; background: #a53017; }
.glow {
  position: absolute; left: 58.9%; top: 40.5%; width: 20%; aspect-ratio: 1; translate: -50% -50%;
  background: radial-gradient(closest-side,#ffd8799c,#ffa12b00); mix-blend-mode: screen; pointer-events: none;
  animation: lantern 4s ease-in-out alternate infinite;
}
.steam { position: absolute; left: 18%; top: 44%; width: 9%; height: 10%; pointer-events: none; }
.steam i { position: absolute; bottom: 0; width: 42%; aspect-ratio: .85; opacity: 0; border-radius: 50%; background: #fffae8; filter: blur(1cqw); animation: simmer 4s linear infinite; }
.steam i:nth-child(2) { animation-delay: -2.5s; left: -24%; }
.steam i:nth-child(3) { animation-delay: -1.2s; left: 5%; }
.hung, .chime { position: absolute; top: 32%; min-width: 40px; translate: -50% 0; display: grid; justify-items: center; }
.hung { left: 10.7%; width: 8.6%; }
.hung .harvest-banner { width: 8.6cqw; transform-origin: 50% top; animation: town-sway 3.5s ease-in-out infinite alternate; filter: drop-shadow(0 3px 3px #22080088); }
.chime { left: 47%; width: 10%; }
.chime img, .chime .town-art { width: 10cqw; transform-origin: 50% top; animation: town-sway 2.2s ease-in-out alternate infinite; }
.chime.ringing > * { animation: town-ring 1.7s ease-out; }
.tune { position: absolute; top: 25%; left: 47%; translate: -50% 0; padding: 3px 9px; border-radius: 9px; background: #432617ed; font-size: 13px; }
.plated {
  position: absolute; width: 14%; bottom: 42%; left: 36.6%; translate: -50% 0;
  filter: drop-shadow(0 .45cqw .25cqw #47170080); animation: plate-in .3s ease-out; transform-origin: 50% 90%;
}
.local-guest { filter: drop-shadow(0 .5cqw .35cqw #521a0e4d); }
.local-guest.rotation-art { width: 29%; left: 62%; }
.plated.trial-art { scale: 1 .88; }
.plated.rotation-art { width: 12.5%; scale: 1 .7; }
.plated.bread { scale: 1 .63; }
.plated.cake { scale: 1 .76; }
.plated.soup { scale: 1 .88; }
.companion { position: absolute; width: 16%; bottom: 2%; left: 23%; pointer-events: none; filter: drop-shadow(0 .65cqw .35cqw #35170557); }
.companion :deep(.pet-animation) { display: block; width: 100%; height: auto; }
.visitor { position: absolute; width: 22%; bottom: 4%; left: 66%; animation: arrive .45s ease-out; }
.visitor::before { content: ""; position: absolute; inset: auto 5% 3%; height: 6%; background: #3012057a; border-radius: 50%; filter: blur(.45cqw); z-index: -1; }
.visitor .harvest-guest { filter: drop-shadow(0 .5cqw .35cqw #521a0e4d); }
.parting {
  position: absolute; right: 4%; bottom: 71%; max-width: 32%; text-wrap: balance; padding: .65em .9em; border-radius: 16px 16px 16px 2px;
  color: #552d1b; background: #fff5dcef; box-shadow: 0 2px 6px #420b0c33; font-size: clamp(12px,1.8cqw,17px); font-weight: 600;
}
.parting::after { content: ""; position: absolute; top: 100%; left: 25%; border: 7px solid transparent; border-top-color: #fff5dcef; }
.line { display: grid; grid-template-columns: repeat(3,1fr); margin: 0; padding: 0; list-style: none; border-top: 2px solid #eeb863; background: linear-gradient(#632f1f, #46201a); }
.line li { display: flex; justify-content: center; gap: clamp(6px,1vw,14px); align-items: center; padding: 11px 0; font-weight: 700; position: relative; }
.line li + li::before { content: ""; position: absolute; inset: 23% auto 23% 0; border-left: 1px solid #ffc1814f; }
.portrait { width: clamp(34px,4.5vw,48px); aspect-ratio: 1; border-radius: 50%; border: 1px solid #ffc45c9e; background: #fbe7b3; overflow: hidden; }
.portrait .harvest-guest { width: 110%; margin: -6% -5%; }
.line small { font-size: 12px; color: #f3c891; display: flex; gap: 3px; align-items: center; font-weight: 500; }
.line small svg { width: 13px; height: 13px; }
.here { background: linear-gradient(0deg,#ef9e383d,transparent); box-shadow: inset 0 -3px #ffca63; }
.here small { color: #ffda79; font-weight: 800; }
.here .portrait { border-color: #ffd477; box-shadow: 0 0 10px #ffbb415e; }
@keyframes lantern { from { opacity: .4; } to { opacity: .95; } }
@keyframes simmer {
  0% { opacity: 0; transform: translate(0,0) scale(.3); }
  36% { opacity: .35; }
  100% { opacity: 0; transform: translate(-2cqw,-7cqw) scale(1.55); }
}
@keyframes arrive { from { opacity: .4; transform: translateX(12%); } }
@keyframes plate-in { from { opacity: .3; transform: translateY(-8%); } }
@media (max-width: 1000px) { .line li { padding-block: 8px; } }
@media (max-width: 660px), (max-height: 500px) {
  .line li { padding: 6px 0; font-size: 12px; line-height: 1.4; }
  .line small { font-size: 11px; }
  .parting { font-size: 11px; padding: .38em .6em; max-width: 39%; border-radius: 9px; }
}
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .quay { margin-top: 37px; align-self: start; position: sticky; top: calc(var(--fp-nav-h, 88px) + 2px); }
  .line { display: none; }
  .shop-title { left: 7%; font-size: 14px; }
  .parting { font-size: 11px; max-width: 43%; }
}
@media (max-height: 755px) and (max-width: 549px) { .line { display: none; } }
</style>
