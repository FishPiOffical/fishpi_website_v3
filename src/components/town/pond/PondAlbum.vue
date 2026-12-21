<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { colors, type LampColor, type Pond } from '@/api/v3-town-pond'
import { parkingCarArt } from '@/utils/parkingPaint'
import { useTownPond } from '@/stores/townPond'
import { day, greetings, lamps, places, type PondTab } from './pond'
import PondArt from './PondArt.vue'

const props = defineProps<{ state: Pond }>()
defineEmits<{ open: [tab: PondTab, start?: boolean] }>()
const game = useTownPond()
const choices = computed(() => colors.filter(c => props.state.lamps.some(l => l.color === c)))
const blessings = computed(() => colors.filter(c => props.state.memories.some(m => m.role === 'host' && m.color === c)))
const pick = ref<LampColor>()
const color = computed(() => pick.value || props.state.placed || choices.value[0])
const banks = ['willow', 'lotus'] as const
const pages = computed(() => [...props.state.lamps, ...props.state.memories].sort((a, b) => b.at - a.at))
watch(() => props.state.placed, () => { pick.value = undefined })
</script>

<template>
  <div class="town-col pond-heading">
    <span class="town-kicker">池塘手记　·　{{ pages.length }} 张纪念页</span>
    <h2>我的灯船</h2>
  </div>
  <template v-if="color">
    <div class="pond-options" role="group" aria-label="选择收藏的灯船">
      <button v-for="c in choices" :key="c" type="button" class="town-secondary" :aria-pressed="color === c" @click="pick = c">
        <PondArt :name="c" />{{ lamps[c] }}
      </button>
    </div>
    <div class="town-row">
      <strong>{{ state.placed ? lamps[state.placed] + '停在' + places[state.bank] : '灯船已收起' }}</strong>
      <button v-if="state.placed" type="button" class="town-link" :disabled="game.blocked"
        @click="game.submit('place', { slot: state.bank, color: '' })">收起灯船</button>
    </div>
    <div class="pond-options" role="group" aria-label="选择灯船停靠位置">
      <button v-for="b in banks" :key="b" type="button" class="town-secondary"
        :aria-pressed="state.placed === color && state.bank === b" :disabled="game.blocked || (state.placed === color && state.bank === b)"
        @click="game.submit('place', { slot: b, color })">停在{{ places[b] }}</button>
    </div>
  </template>
  <p v-else>做好的灯可以停在柳岸或荷丛。收起来后，灯和纪念页都会留在手记里。</p>
  <div v-if="blessings.length" class="town-col town-line">
    <div class="town-row"><strong>摊前的祝福</strong>
      <button v-if="state.stall" type="button" class="town-link" :disabled="game.blocked"
        @click="game.submit('place', { slot: 'stall', color: '' })">收起祝福</button>
    </div>
    <div class="pond-options">
      <button v-for="c in blessings" :key="c" type="button" class="town-secondary" :aria-pressed="state.stall === c"
        :disabled="game.blocked || state.stall === c" @click="game.submit('place', { slot: 'stall', color: c })">
        {{ state.stall === c ? '已挂' : '挂上' }}{{ lamps[c] }}
      </button>
    </div>
  </div>
  <div v-if="pages.length" class="town-col town-line">
    <strong>沿途纪念</strong>
    <article v-for="p in pages" :key="p.color + ('role' in p ? p.role : !!p.car)" class="town-inline">
      <img v-if="'car' in p && p.car && parkingCarArt(p.car)" :src="parkingCarArt(p.car)" alt="" />
      <PondArt v-else :name="p.color" />
      <div>
        <b>{{ lamps[p.color] }} · {{ 'role' in p ? (p.role === 'host' ? '挂灯' : '送灯') : p.car ? '驿车合影' : '手写路牌' }}</b>
        <small>{{ day(p.at) }}　{{ 'role' in p ? greetings[p.wish] : p.carName || '沿溪向南，过桥便是家' }}</small>
      </div>
    </article>
    <small>每种灯的步行、驿车、送灯、挂灯各留最近一页。</small>
  </div>
  <button class="town-cta pond-foot" type="button" @click="$emit('open', 'story', true)">
    {{ state.draft ? '查看手里的灯' : '去做灯' }}
  </button>
</template>

<style scoped>
article img, .pond-art { flex: none; width: 39px; }
article small { display: block; }
.town-link { min-height: 40px; }
.town-secondary:disabled[aria-pressed=true] { opacity: 1; }
</style>
