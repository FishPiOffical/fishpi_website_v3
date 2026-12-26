<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Town, TownStop } from '@/api/v3-town'
import type { GuideTrip } from '@/api/v3-town-guide'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { routes } from '../town'
import WalkMap from '../walk/WalkMap.vue'
import { places } from '../walk/guide'
import { landscape } from '../walk/landscape'
import { details, names, signs } from './itinerary'
import GuideBells from './GuideBells.vue'
import GuidePicture from './GuidePicture.vue'

const props = defineProps<{ trip: GuideTrip; state: Town; paused: boolean; now: number; night: boolean }>()
defineEmits<{ light: [] }>()
const game = useTownStore()
const map = ref<InstanceType<typeof WalkMap>>()
const sheet = ref<HTMLElement>()
const scene = ref<HTMLElement>()
const initial = props.trip.stops[props.trip.marks.length - 1]
const here = ref<TownStop>()
const moving = ref(false)
const destination = ref<TownStop>()
const spot = ref('桥头广场')
const missed = ref(false)
const step = computed(() => props.trip.marks.length)
const next = computed(() => props.trip.stops[step.value])
const detail = computed(() => props.trip.detail == null ? null : details[props.trip.page][props.trip.detail])
const location = computed(() => here.value ? places[here.value].name
  : destination.value ? '正前往' + places[destination.value].name : moving.value ? '沿溪散步' : spot.value)
const visiting = computed(() => !!here.value && props.trip.stops.includes(here.value))
const paused = computed(() => props.paused || game.confirming)
const locked = computed(() => paused.value || game.blocked)
function change(stop: TownStop | undefined, walking: boolean, to: TownStop | undefined, name: string) {
  here.value = stop
  moving.value = walking
  destination.value = to
  spot.value = name
  missed.value = false
}
function visit(stop: TownStop) {
  if (locked.value) return
  missed.value = false
  map.value?.visit(stop)
  if ((scene.value?.getBoundingClientRect().bottom ?? 0) < 160) scene.value?.scrollIntoView({ block: 'start' })
}
function focusTask() {
  if (paused.value) return
  sheet.value?.focus({ preventScroll: true })
  sheet.value?.scrollIntoView({ block: 'nearest' })
}
function ring(tones: string) {
  if (!locked.value && here.value && here.value === next.value) {
    void game.submit('guide-ring', { stop: here.value, tones })
  }
}
function find() {
  if (locked.value || !here.value || !visiting.value || !detail.value) return
  if (props.trip.marks[props.trip.stops.indexOf(here.value)] !== props.trip.detail) {
    missed.value = true
    return
  }
  void game.submit('guide-find', { stop: here.value })
}
function cancel() {
  if (locked.value) return
  void game.submit('guide-cancel', {}, {
    title: '确认取消行程', message: '这次收的画签会交还街坊。已经走通的路线和手记都会保留。',
  })
}
watch(paused, value => { if (value) map.value?.halt() })
</script>

<template>
  <div class="guide-main guide-walking" :class="{ 'guide-seeking': !!detail }">
    <div ref="scene" class="guide-scene">
      <WalkMap ref="map" :state="state" :now="now" :stale="game.stale" :initial="initial" :night="night"
        :picture="landscape('夏', night)" @light="$emit('light')" @change="change" @enter="focusTask" />
      <div class="guide-location">
        <strong role="status"><PetIcon name="outing" />{{ location }}</strong>
        <span>点路牌或用方向键行走，回车查看线索</span>
      </div>
    </div>
    <aside ref="sheet" class="guide-sheet" tabindex="-1" aria-label="本趟线索">
      <div>
        <p class="guide-kicker">{{ trip.borrowed ? '街坊样本' : '我的画页' }} · {{ routes[trip.page].name }}</p>
        <h2>{{ next ? '第' + (step + 1) + '站 · 风铃寻路' : '画页寻访' }}</h2>
        <p v-if="next" class="guide-copy" :class="{ arrived: here === next }">{{ signs[next] }}</p>
        <p v-else-if="detail" class="guide-copy">「{{ detail.clue }}」</p>
      </div>
      <GuidePicture v-if="detail" class="guide-whole" :page="trip.page" unavailable="画页暂时打不开，按画签名称找找看。" />
      <div class="guide-thirds guide-tags" role="group" aria-label="三站画签，点选可前往">
        <button v-for="(stop, i) in trip.stops" :key="stop" type="button" :disabled="locked"
          :aria-current="here === stop ? 'location' : undefined"
          :class="{ current: here === stop, target: destination === stop }" @click="visit(stop)">
          <GuidePicture v-if="trip.marks[i] != null" :page="trip.page" :mark="trip.marks[i]" aria-hidden="true" />
          <span v-else class="guide-blank" aria-hidden="true">{{ i + 1 }}</span>
          <strong>{{ names[stop] }}</strong>
          <small>{{ trip.marks[i] == null ? '待收集' : details[trip.page][trip.marks[i]!].name }}</small>
        </button>
      </div>
      <GuideBells v-if="trip.signal && here === next" :key="step + trip.signal.join('')" :step="step" :signal="trip.signal"
        :paused="paused" :locked="locked" @ring="ring" />
      <div v-else-if="next" class="guide-controls">
        <p class="guide-answer" role="status">{{ moving ? '沿着小路走，到了再敲铃。'
          : here && !trip.stops.slice(0, step).includes(here) ? '这儿和线索对不上，换个地方找找。'
          : '点地图或上方的站名，就能走过去。' }}</p>
        <button type="button" class="town-cta" :disabled="locked || destination === next" @click="visit(next)">
          {{ destination === next ? '带路中…' : '帮我找下一站' }}<PetIcon name="chevron" />
        </button>
      </div>
      <div v-else class="guide-controls">
        <p class="guide-answer" :class="{ missed }" role="status">{{ missed ? '这张画签和线索对不上，再去别处看看。'
          : moving ? '到了再问问街坊。' : '哪站送了这张画签？点画签回去找找。' }}</p>
        <button type="button" class="town-cta" :disabled="locked || !visiting || missed" @click="find">
          {{ visiting && here ? '在' + places[here].name + '寻访' : '先回到三站之一' }}<PetIcon name="chevron" />
        </button>
      </div>
      <div class="guide-exit">
        <span>{{ game.busy ? '正在保存…' : game.stale || game.pending ? '等核对后再继续。' : '行程已保存，可随时续走。' }}</span>
        <button type="button" class="guide-link" :disabled="locked" @click="cancel">取消行程</button>
      </div>
    </aside>
  </div>
</template>
