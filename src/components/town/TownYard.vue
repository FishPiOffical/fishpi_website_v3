<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import type { Town, ValleyRoute } from '@/api/v3-town'
import { guestReady } from '@/api/v3-town-harvest'
import { gameScene } from '@/utils/parkGameArt'
import { cultivationImage } from '@/utils/cultivationImages'
import { townCarArt } from '@/utils/parkingPaint'
import { petAnimationClip } from '@/components/pets/animations'
import PetAnimation from '@/components/pets/PetAnimation.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import CraftArt from '@/components/farm/nursery/CraftArt.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import { weatherNames } from '@/components/farm/farm'
import { useTownStore } from '@/stores/town'
import { useTownPond } from '@/stores/townPond'
import PondArt from './pond/PondArt.vue'
import { lamps, type PondTab } from './pond/pond'
import TownFixture from './TownFixture.vue'
import TownBeds from './TownBeds.vue'
import HarvestBanner from './harvest/HarvestBanner.vue'
import { panels, petNote, routes, type TownPanel } from './town'
import TownArt from './TownArt.vue'
import { useWindChime } from './useWindChime'

const props = defineProps<{ state: Town; now: number; panel: TownPanel; path: ValleyRoute; paused?: boolean; bed?: number }>()
const emit = defineEmits<{ open: [panel: TownPanel, initial?: PondTab] }>()
const WindowFrame = defineAsyncComponent(() => import('./window/WindowFrame.vue'))
const exhibit = computed(() => props.state.window?.active ?? props.state.window?.letters.at(-1))
const store = useTownStore()
const pond = useTownPond()
const scene = computed(() => props.panel === 'market' ? gameScene('stall')
  : props.panel === 'valley' ? cultivationImage('page-0-' + props.path + '.webp')
    : gameScene(props.state.pet?.rain ? 'rain' : 'yard'))
const craft = computed(() => props.panel === 'home' ? props.state.farm?.workshop?.placed.yard
  : props.panel === 'market' ? props.state.farm?.workshop?.placed.stall : undefined)
const atHome = computed(() => !['market', 'valley'].includes(props.panel))
const pet = computed(() => props.state.pet)
const away = computed(() => !!pet.value?.activity && pet.value.activity !== 'rest')
const rainyYard = computed(() => atHome.value && pet.value?.rain)
const picture = computed(() => pet.value?.pose && petAnimationClip(pet.value.species, pet.value.pose)?.poster)
const { ringing, silent, play, release } = useWindChime()
const action = computed(() => pet.value?.activity === 'rest' && props.now < pet.value.endsAt ? 'sleep' : ringing.value ? 'celebrate' : 'idle')
const clock = computed(() => new Date(props.now + 8 * 3600000).toISOString().slice(11, 16))
const ready = computed(() => props.state.farm?.dates.filter(at => at <= props.now).length)
const talk = computed(() => {
  const s = props.state
  if (ringing.value && s.tune) return silent.value ? '浏览器暂时不能播放声音' : '听，是' + routes[s.tune].sound + '！'
  if (s.pet?.activity) return petNote(s.pet, props.now)
  if (s.delivery && s.delivery.readyAt <= props.now) return '货送到啦！'
  if (ready.value) return '田里的菜熟啦！'
  if (guestReady(s.harvest, props.now)) return '夜市来客人啦！'
  if (!s.mountain?.pages.length) return '今天去青竹谷吗？'
  if (s.tune) return '听听窗前的风铃吧'
  return s.pet?.name + '在等你'
})
const boatAcross = ref(false)
watch(() => [props.state.tune, props.state.pet?.id, atHome.value] as const, (v, old) => {
  if (v.some((n, i) => n !== old[i])) { release(); boatAcross.value = false }
})
watch(() => props.paused, paused => { if (paused) release() })
function pinwheel(place: boolean) {
  void store.submit('pinwheel', { place })
}
function ring() {
  if (props.state.tune) void play(props.state.tune)
  else emit('open', 'book')
}
</script>

<template>
  <section class="town-scene town-yard" :class="{ journey: !atHome }" :aria-label="atHome ? '我的小院' : panels[panel]">
    <div class="town-land" aria-hidden="true"><img :src="scene" alt="" fetchpriority="high" /></div>
    <RouterLink v-if="craft" to="/farm?from=town&tab=workshop" class="yard-craft"
      :class="{ stall: panel === 'market' }" title="去余粮工坊更换摆件"><CraftArt :crop="craft" /></RouterLink>
    <div class="town-hud">
      <div class="town-badge town-sign"><img :src="townImage('town/logo.png')" alt="" /><h1>摸鱼小镇</h1></div>
      <div class="town-badge town-time">
        <template v-if="rainyYard"><PetIcon name="water" />雨夜窗台</template>
        <template v-else><PetIcon :name="state.weather === 'rain' ? 'water' : 'wake'" />{{ state.season }} · {{ weatherNames[state.weather] }}</template>
        <b>{{ clock }}</b>
      </div>
    </div>
    <template v-if="atHome">
      <button v-if="state.harvest?.banner" class="town-flag" type="button" aria-label="点摊旗去丰收夜市" @click="emit('open', 'harvest')">
        <HarvestBanner :name="state.harvest.banner" />
      </button>
      <TownBeds v-if="panel === 'home' && state.farm?.preview" :farm="state.farm" :now="now" :selected="bed" />
      <button v-if="pet?.placed.includes('reed-boat')" type="button" class="town-boat" :class="{ across: boatAcross }"
        aria-label="拨动芦苇小舟" @click="boatAcross = !boatAcross">
        <img :src="gameScene('boat')" alt="" />
        <PondArt v-if="panel === 'home' && pond.state?.placed" class="town-companion" :name="pond.state.placed" />
      </button>
      <button v-else-if="panel === 'home' && pond.state && (pond.state.placed || !pond.state.lamps.length)"
        type="button" class="town-pond-entry" :class="{ lit: !!pond.state.placed }"
        aria-label="去池塘看灯船" @click="emit('open', 'pond')">
        <PondArt :name="pond.state.placed || 'letter'" />
      </button>
      <button v-if="pet?.placed.includes('shell-frame')" type="button" class="town-frame" aria-label="翻开院里的收藏" @click="emit('open', 'book')">
        <img v-if="picture" :src="picture" alt="" class="town-photo" /><img :src="gameScene('frame')" alt="" />
      </button>
      <button v-if="exhibit" type="button" class="town-exhibit" aria-label="看看窗前的展品" @click="emit('open', 'window')">
        <WindowFrame :piece="exhibit.piece" :ribbon="exhibit.ribbon" />
      </button>
      <button v-if="state.tune || pet?.placed.includes('forest-chime')" type="button" class="town-chime"
        :class="{ ringing, bamboo: !pet?.forestChime }" :aria-label="state.tune ? '敲响' + routes[state.tune].sound : '给风铃选音色'" @click="ring">
        <img v-if="pet?.forestChime" :src="gameScene('chime')" alt="" />
        <TownArt v-else name="chime" />
        <span>{{ state.tune ? '敲一敲' : '选音色' }}</span>
      </button>
      <button v-if="state.pinwheel" class="town-mill" type="button" aria-label="纸风车，查看布置" @click="emit('open', 'book')">
        <TownArt name="pinwheel" />
      </button>
      <button v-else class="town-gift" type="button" :disabled="store.blocked" @click="pinwheel(true)">
        <TownArt name="pinwheel" />摆上纸风车
      </button>
      <button v-if="pet" type="button" class="town-pet" :class="{ away }" :aria-label="'看看' + pet.name" @click="emit('open', 'pet')">
        <span class="town-speech" role="status"><span>{{ talk }}</span></span>
        <PetAnimation v-if="!away && petAnimationClip(pet.species, action)" :key="pet.id"
          :species="pet.species" :alt="pet.name" :action="action" :active="!store.stale && !paused" :image="petAnimationClip(pet.species, action)?.poster" />
        <PetIcon v-else class="town-away" :name="away ? 'outing' : 'pet'" />
      </button>
      <button v-else type="button" class="town-adopt" @click="emit('open', 'pet')">
        <FarmArt name="friends" />领养一只伙伴
      </button>
      <span v-if="ringing && !pet" class="town-sound" role="status">{{ silent ? '浏览器暂时不能播放声音' : state.tune && routes[state.tune].sound }}</span>
    </template>
    <template v-else>
      <button v-if="panel === 'market' && pond.state?.stall" type="button" class="town-blessing"
        :aria-label="'摊前的' + lamps[pond.state.stall] + '，回池塘看祝福'" @click="emit('open', 'pond', 'album')">
        <TownFixture :name="pond.state.stall" />
      </button>
      <div v-if="panel === 'market' && state.market.lantern" class="town-lantern">鱼灯</div>
      <div class="town-location">
        <span>{{ panel === 'market' ? '河畔夜市' : '山海驿站' }}</span>
        <strong>{{ panel === 'market' ? '鱼丸摊' : '青竹谷 · ' + routes[path].name }}</strong>
      </div>
    </template>
    <nav class="town-tools" aria-label="小镇地点">
      <RouterLink class="town-tool" to="/farm?from=town"><FarmArt name="harvest" />农场<b v-if="ready">{{ ready }}</b></RouterLink>
      <button type="button" class="town-tool" :aria-pressed="panel === 'valley'" @click="emit('open', 'valley')">
        <img :src="cultivationImage('flower-0.webp')" alt="" />山谷</button>
      <button type="button" class="town-tool" :aria-pressed="panel === 'delivery'" @click="emit('open', 'delivery')">
        <img :src="state.parking ? townCarArt(state.parking.id, state.parking.paint) : townImage('town/car.webp')" class="station-car" alt="" />驿站</button>
      <button type="button" class="town-tool" :aria-pressed="panel === 'market'" @click="emit('open', 'market')">
        <img :src="gameScene('clear-cup')" alt="" />夜市</button>
      <button type="button" class="town-tool" :aria-pressed="panel === 'book'" @click="emit('open', 'book')">
        <img :src="gameScene('frame')" alt="" />收藏</button>
    </nav>
  </section>
</template>
