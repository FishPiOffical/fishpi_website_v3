<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CropId, Farm } from '@/api/v3-farm'
import { soils } from '@/api/v3-farm-nursery'
import { rankLabels, strainName } from './nursery/nursery'
import { fieldLayout, nextExpansion, remaining, stage } from './farm'
import { heirlooms, trialResult } from './trial'
import TrialArt from './TrialArt.vue'
import FarmArt from './FarmArt.vue'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{
  farm: Farm; now: number; selected: number; experiment?: boolean; preview?: Partial<Record<number, CropId>>
  hints?: { targets: number[]; neighbors: number[]; partner: CropId }
}>()
const emit = defineEmits<{ pick: [number]; reset: []; expand: [plots: number] }>()
const small = ref(false)
const overview = ref(false)
const page = ref(0)
let size: MediaQueryList | undefined
function resize() {
  small.value = !!size?.matches
}
onMounted(() => {
  size = window.matchMedia('(max-width: 660px)')
  resize()
  size.addEventListener('change', resize)
})
onBeforeUnmount(() => size?.removeEventListener('change', resize))

// 小屏分区后地块仍按原编号提交；一键操作始终覆盖整座农场。
const compact = computed(() => small.value && props.farm.revision > 0 && !overview.value)
const pageSize = computed(() => props.farm.beds.length > 9 ? 6 : 9)
const pages = computed(() => Math.ceil(props.farm.beds.length / pageSize.value))
watch([pages, () => props.selected], () => {
  if (props.selected) page.value = Math.floor((props.selected - 1) / pageSize.value)
  else page.value = Math.min(pages.value - 1, page.value)
}, { immediate: true })
const next = computed(() => nextExpansion(props.farm))
const sign = computed(() => {
  const { farm } = props
  const tier = next.value
  if (!tier) return null
  const levelMet = farm.level >= tier.level
  const ready = levelMet && (farm.balance ?? 0) >= tier.price
  return {
    id: farm.beds.length + 2, ready,
    label: !levelMet ? tier.level + ' 级' : ready ? '可扩建' : tier.price + ' 币',
    text: '查看扩建条件，' + tier.level + ' 级可花 ' + tier.price + ' 游园币扩建到 ' + tier.plots + ' 块田',
  }
})
const layout = computed(() => fieldLayout(props.farm.beds.length, compact.value ? page.value : null))
const cells = computed(() => {
  const { farm } = props
  return layout.value.map(({ id, style }) => {
    if (id > farm.beds.length) {
      const tier = farm.tiers.find(t => t.plots >= id)!
      return { id, style, state: 'wild' as const, tier, upcoming: tier === next.value,
        text: '第 ' + id + ' 块地，未开垦，' + tier.level + ' 级扩建至 ' + tier.plots + ' 块田' }
    }
    const bed = farm.beds[id - 1]
    const state = stage(bed, props.now)
    const crop = farm.crops.find(c => c.id === bed?.crop)
    const plan = !bed && props.preview?.[id] ? farm.crops.find(c => c.id === props.preview?.[id]) : undefined
    const batch = farm.mix?.supper.journey?.pending
    const supper = batch && !batch.changed && batch.plots.includes(id)
    const gathered = farm.tablePrep?.plots.includes(id)
    const marked = farm.trial?.plot === id
    const result = marked ? trialResult(farm.trial?.previous[id - 1], bed?.crop, farm.trial?.expanded) : undefined
    const soil = farm.nursery?.soil[id - 1]
    const target = props.hints?.targets.includes(id)
    const neighbor = props.hints?.neighbors.includes(id)
    const variant = !!bed?.strain && bed.strain !== 'trial'
    const water = crop?.line?.family === '水生'
    const text = '第 ' + id + ' 块地，' + (marked ? '试验田，' : '') + (supper ? '渡口开饭，' : '')
      + (bed && crop ? (result && !bed.strain ? heirlooms[result].name : strainName(crop, bed.strain)) + '，' + remaining(bed.readyAt - props.now)
        : plan ? '空地，试排' + plan.name : '空地')
      + (gathered ? '，本席已记过' : '')
      + (soil ? '，' + soils[soil.rank] : '') + (target ? '，适合培育' : '') + (neighbor ? '，共边田' : '')
    return { bed, id, state, text, style, plan, supper, marked, result, gathered, soil, variant, water, target, neighbor }
  })
})

function turn(delta: number) {
  page.value = (page.value + delta + pages.value) % pages.value
  if (!props.experiment) emit('reset')
}
</script>

<template>
  <div class="farm-grid" role="group" :class="{ compact }"
    :aria-label="compact && pages > 1 ? '田地，第 ' + (page + 1) + ' 片，共 ' + pages + ' 片' : '田地'">
    <div v-for="cell in cells" :key="cell.id" class="farm-cell" :data-state="cell.state" :style="cell.style"
      :data-soil="cell.soil?.rank" :class="{ active: selected === cell.id, wet: cell.bed?.watered, upcoming: cell.upcoming,
        aquatic: cell.water, candidate: cell.target, nearby: cell.neighbor, paired: cell.neighbor && cell.bed?.crop === hints?.partner }">
      <template v-if="cell.tier">
        <button type="button" class="farm-wild" :title="cell.text" :tabindex="sign?.id === cell.id ? 0 : -1"
          :aria-label="sign?.id === cell.id ? sign.text : cell.text + '，查看扩建条件'" @click="emit('expand', cell.tier.plots)">
          <span class="farm-turf" :data-patch="(cell.id + Math.floor(cell.id / 5)) % 4" aria-hidden="true"></span>
          <span v-if="sign?.id === cell.id" class="farm-sign" :class="{ ready: sign.ready }" aria-hidden="true">
            <PetIcon :name="sign.ready ? 'growth' : 'lock'" />{{ sign.label }}
          </span>
        </button>
      </template>
      <template v-else>
        <div class="farm-bed" aria-hidden="true"></div>
        <div class="field-crops" aria-hidden="true">
          <span v-if="cell.soil?.rank" class="soil-pin">
            <FarmArt v-if="cell.soil.sign" :name="cell.soil.sign" variant />
            <template v-else>{{ rankLabels[cell.soil.rank] }}</template>
          </span>
          <span v-if="cell.bed?.strain && !cell.variant || cell.bed?.strain === 'grow'" class="strain-pin">
            {{ cell.variant ? '复' : '试' }}
          </span>
          <template v-if="cell.bed">
            <template v-if="cell.state === 'ripe'">
              <TrialArt v-if="cell.result && !cell.bed.strain" :recipe="cell.result" kind="crop" class="field-plant special" />
              <FarmArt v-else v-for="i in (cell.variant || cell.bed.crop === 'apple' ? 1 : 3)" :key="i"
                :name="cell.bed.crop" :variant="cell.variant" class="field-plant" :class="{ special: cell.variant || cell.bed.crop === 'apple' }" />
            </template>
            <i v-else v-for="i in 3" :key="i" class="field-plant"></i>
            <span v-if="cell.state === 'ripe'" class="farm-glint">✦</span>
          </template>
          <span v-else-if="cell.plan" class="farm-planned"><FarmArt :name="cell.plan.id" /></span>
          <span v-else-if="cell.target || cell.neighbor" class="plot-no">{{ cell.id }}</span>
          <span v-else class="farm-plus"></span>
          <span v-if="cell.supper" class="supper-marker"></span>
          <span v-if="cell.gathered" class="gathered"><PetIcon name="check" /></span>
          <span v-if="cell.marked" class="trial-marker"><PetIcon name="growth" /></span>
        </div>
        <button type="button" class="farm-hit" :aria-label="cell.text" :title="cell.text" :aria-pressed="selected === cell.id"
          :disabled="!farm.revision" @click="emit('pick', !experiment && selected === cell.id ? 0 : cell.id)"></button>
      </template>
    </div>
    <div v-if="farm.beds.length === 24" class="estate" aria-hidden="true">
      <svg viewBox="0 0 60 88"><path fill="#865125" d="M28 32h5l2 55h-9z"/><g><path v-for="n in 4" :key="n"
        :transform="'rotate(' + 90 * (n - 1) + ' 30 30)'" :fill="n % 2 ? '#de622a' : '#ffdc5a'"
        stroke="#984d1b" stroke-width=".8" d="M30 30 17 6 30 1Q39 19 30 30Z"/></g>
        <circle cx="30" cy="30" r="4" fill="#fff2b7" stroke="#95471a"/></svg>
      <FarmArt v-if="farm.nursery?.workshop.windmill" :name="farm.nursery.workshop.windmill" variant />
    </div>
  </div>
  <span v-if="preview && Object.keys(preview).length" class="farm-preview-label">试排中 · 尚未播种</span>
  <button v-if="small && farm.revision" type="button" class="farm-overview" :aria-pressed="overview" @click="overview = !overview">
    {{ overview ? '放大田地' : '全景' }}
  </button>
  <div v-if="compact && pages > 1" class="farm-paging">
    <button type="button" aria-label="上片田地" @click="turn(-1)">‹</button>
    <span>{{ page + 1 }} / {{ pages }}</span>
    <button type="button" aria-label="下片田地" @click="turn(1)">›</button>
  </div>
</template>

<style scoped>
.farm-grid { position: absolute; width: 93%; aspect-ratio: 1; top: 50.5%; left: 50%; transform: translate(-50%, -50%); pointer-events: none; }
.farm-cell { position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); container-type: inline-size; z-index: var(--depth); }
.farm-cell:has(.farm-sign) { z-index: 10; }
.farm-bed, .field-crops, .farm-hit, .farm-turf { position: absolute; inset: 0; width: 100%; height: 100%; }
.farm-bed {
  background: url(/images/farm/soil.webp) no-repeat 0 0 / 200% 200%;
  filter: drop-shadow(1px 4px 2px #58431169);
  transition: filter .15s, transform .15s;
}
.wet .farm-bed { background-position: 100% 0; }
.farm-hit, .farm-turf {
  pointer-events: auto; clip-path: polygon(50% 22%, 99% 48%, 50% 74%, 1% 48%);
  border: 0; background: transparent; padding: 0; appearance: none; touch-action: manipulation;
}
/* 草皮图集的四个菱形与翻好的田埂共用同一中心和点击轮廓。 */
.farm-turf {
  background: url(/images/farm/meadow-tiles.webp) no-repeat 4% -6% / 218% 154%;
}
.farm-turf[data-patch="1"] { background-position-x: 96%; }
.farm-turf[data-patch="2"] { background-position-y: 126%; }
.farm-turf[data-patch="3"] { background-position: 96% 126%; }
.farm-cell[data-state="wild"] {
  display: grid; place-items: center;
  filter: saturate(.95) drop-shadow(0 2px 1px #36461369);
}
.farm-cell.upcoming { filter: brightness(1.08) drop-shadow(0 2px 2px #53320285); }
.farm-cell:has(.farm-wild:is(:hover, :focus-visible)) {
  filter: brightness(1.16) drop-shadow(0 0 3px #fffce5) drop-shadow(0 0 2px #69460d);
}
.farm-wild { pointer-events: none; width: 100%; height: 100%; }
.farm-wild:has(.farm-sign) { width: max-content; height: auto; margin-bottom: 8cqw; border-radius: 6px; }
.farm-wild:focus-visible { outline: 3px solid #073c31; outline-offset: 3px; }
.farm-sign {
  position: relative; pointer-events: auto; white-space: nowrap;
  display: flex; align-items: center; gap: .24em; padding: .22em .5em; border-radius: .4em;
  font-size: clamp(11px, 10cqw, 14px); font-weight: 750; line-height: 1.35;
  color: #563412; border: 1px solid #99602c; background: linear-gradient(#ffedb9,#ffc870);
  box-shadow: inset 0 1px #fff8d4, 0 2px #814a21, 0 4px 5px #3e260d66;
}
.farm-sign::after {
  content: ''; position: absolute; top: calc(100% + 2px); left: calc(50% - 3px); width: 6px; height: .6em;
  background: linear-gradient(90deg,#945827,#d0904d 45%,#78451e 60%); border-radius: 0 0 2px 2px;
}
.farm-sign svg { width: 1.05em; height: 1.05em; }
.farm-sign.ready { color: #fff9df; background: linear-gradient(#358459,#14604b); border-color: #174d35; box-shadow: 0 2px #114532, 0 4px 5px #26381966; }
@media (prefers-reduced-motion: no-preference) {
  .farm-sign { transition: transform .15s; }
  .farm-wild:is(:hover, :focus-visible) .farm-sign { transform: translateY(-2px); }
}
.farm-hit:not(:disabled) { cursor: pointer; }
.farm-hit:disabled { cursor: default; }
.farm-cell:has(.farm-hit:not(:disabled):hover) .farm-bed { filter: brightness(1.12) drop-shadow(0 4px 2px #58431188); }
.farm-cell.active .farm-bed, .farm-cell:focus-within .farm-bed {
  filter: drop-shadow(0 -3px #fff7a2) drop-shadow(0 3px #fff7a2) drop-shadow(0 0 5px #fff8b3);
}
.farm-cell:focus-within .farm-bed { transform: translateY(-2%); }
.field-crops { display: grid; place-items: center; }
.farm-bed::after {
  content: ""; position: absolute; inset: 0; border-radius: 4%;
  clip-path: polygon(50% 23%,97% 48%,50% 73%,3% 48%); background: var(--soil-color, transparent);
}
[data-soil="1"] { --soil-color: #4d220a49; }
[data-soil="2"] { --soil-color: #a72507a6; }
[data-soil="3"] { --soil-color: #201617b8; }
.aquatic .farm-bed::after {
  background: repeating-linear-gradient(167deg,transparent 0 8%,#defafb85 9%,transparent 10%),#50c6cdad;
  clip-path: polygon(50% 26%,91% 48%,50% 69%,9% 48%);
}
.soil-pin, .strain-pin, .plot-no {
  position: absolute; z-index: 2; display: grid; place-items: center; color: #fff7db; font-size: clamp(9px,9cqw,15px);
  width: max(14px,16%); aspect-ratio: 1; border-radius: 50%; background: #78441d; border: 1px solid #ffdf8b;
  box-shadow: 0 2px 3px #3c1c0099; font-weight: 750;
}
.soil-pin { bottom: 31%; left: 30%; }
.soil-pin .farm-art { width: 100%; }
[data-soil="2"] .soil-pin { background: #a83c19; }
[data-soil="3"] .soil-pin { background: #322931; }
.strain-pin { bottom: 31%; right: 30%; background: #215a68; }
.plot-no { top: 36%; left: 39%; width: 22%; background: #166455; }
.nearby .plot-no { background: #31598b; }
.farm-cell.candidate:not(.active) .farm-bed { filter: drop-shadow(0 2px #63ffcb) drop-shadow(0 -2px #bfed79); }
.farm-cell.nearby:not(.active) .farm-bed { filter: drop-shadow(0 2px #75d8ff) drop-shadow(0 -2px #459ccc); }
.farm-cell.paired .farm-bed { filter: drop-shadow(0 2px #afffff) drop-shadow(0 0 6px #24caff); }
.estate .farm-art { position: absolute; bottom: 0; right: -20%; width: 85%; background-color: #fff1c8; border-radius: 50%; border: 2px solid #805020; }
.farm-planned {
  display: grid; place-items: center; width: 33%; aspect-ratio: 1; border: 2px dashed #fff7da; border-radius: 50%;
  background: #fff6dccc; box-shadow: 0 2px 4px #74431c66; translate: 0 -5%;
}
.farm-planned .farm-art { width: 85%; }
.farm-preview-label {
  position: absolute; z-index: 11; top: 17%; left: 50%; translate: -50%; pointer-events: none;
  background: #124d40ec; color: #fff9ed; border: 1px dashed #fff2c0; padding: 4px 12px; border-radius: 20px;
  font-size: 13px; font-weight: 700; white-space: nowrap;
}
.trial-marker {
  position: absolute; right: 13%; top: 30%; display: grid; place-items: center;
  width: max(19px, 23%); aspect-ratio: 1.15; color: #fff6c7; background: linear-gradient(#418457,#13634a);
  border: 1.6cqw solid #ffdd91; border-radius: 5cqw; transform: rotate(7deg);
  box-shadow: 0 1.6cqw #80502b, 0 5cqw 4cqw #44260c66;
}
.trial-marker::after {
  content: ''; position: absolute; width: 20%; height: 60%; top: calc(100% + 2cqw);
  background: linear-gradient(90deg,#854d20,#f8c06b 48%,#8a4b19); border-radius: 0 0 3px 3px;
}
.trial-marker svg { width: 78%; height: 78%; }
.gathered {
  position: absolute; left: 20%; top: 40%; display: grid; place-items: center; width: max(13px, 16%);
  aspect-ratio: 1; border-radius: 50%; background: #904014; color: #fff9ea; border: 1px solid #ffe6a0;
}
.gathered svg { width: 80%; height: 80%; stroke-width: 3; }
.supper-marker + .gathered { left: 36%; top: 65%; }
.supper-marker {
  position: absolute; left: 21%; top: 37%; width: 13%; aspect-ratio: 1.3; background: #cc4827;
  border-left: 2px solid #fff6cd; clip-path: polygon(0 0,100% 0,70% 36%,100% 70%,17% 70%,17% 100%,0 100%);
}
.farm-plus {
  display: grid; place-items: center; width: 17%; aspect-ratio: 1; background: #683b20; border: 1px solid #ffdfaa;
  color: #fff8dd; border-radius: 50%; transform: translate(-4%,-15%);
}
.farm-plus::before, .farm-plus::after { content: ''; grid-area: 1 / 1; width: 56%; height: max(1.5px, 1.5cqw); background: currentColor; border-radius: 1px; }
.farm-plus::after { transform: rotate(90deg); }
.active .farm-plus { background: #fff4c7; color: #8c511a; }
.field-plant {
  display: block; position: absolute; width: 31%; aspect-ratio: 1; bottom: 59%; left: 34%;
  filter: drop-shadow(1px 3px 1px #48260b85);
}
.field-plant:nth-child(2 of .field-plant) { left: 18%; bottom: 45%; }
.field-plant:nth-child(3 of .field-plant) { left: 50%; bottom: 45%; }
.field-plant.special { left: 20%; width: 60%; bottom: 44%; }
i.field-plant { background: url(/images/farm/soil.webp) no-repeat 100% 100% / 200% 200%; }
[data-state="sprout"] i.field-plant { background-position: 0 100%; }
[data-state="seed"] i.field-plant {
  width: 6%; margin-left: 12%; height: 4%; background: #ffe28a; border-radius: 70% 15% 65% 35%; transform: rotate(-25deg);
}
.farm-glint { position: absolute; right: 16%; top: 16%; color: #fff7b4; font-size: 16cqw; text-shadow: 0 0 3px #e97900; }
.estate { position: absolute; width: 8%; right: 8%; top: 30%; }
.farm-paging, .farm-overview {
  display: flex; align-items: center; position: absolute; z-index: 10; bottom: 10px; color: #58371a;
  background: #fff5dded; border-radius: 20px; font-size: 12px; font-weight: 700;
}
.farm-overview { left: 10px; min-width: 48px; justify-content: center; height: 44px; padding: 0 12px; }
.farm-paging { right: 10px; }
.farm-paging button { padding: 0; height: 44px; width: 44px; font-size: 23px; border: none; background: none; color: inherit; }
@media (prefers-reduced-motion: no-preference) {
  .farm-glint { animation: field-sparkle 2.6s ease-in-out infinite; }
  .estate g { transform-origin: 30px 30px; animation: field-turn 10s linear infinite; }
}
@keyframes field-sparkle { 50% { opacity: .6; transform: scale(.74); } }
@keyframes field-turn { to { transform: rotate(360deg); } }
@media (max-width: 660px) {
  .farm-grid { width: 105%; top: 54%; }
  .farm-plus { min-width: 17px; }
  .farm-grid:not(.compact) .farm-plus { min-width: 13px; }
  .farm-grid:not(.compact) .farm-sign { gap: .1em; padding: .12em .28em; }
  .farm-grid:not(.compact) .farm-sign.ready svg { display: none; }
}
</style>
