<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Farm } from '@/api/v3-farm'
import { remaining, stage } from './farm'
import FarmArt from './FarmArt.vue'

const props = defineProps<{ farm: Farm; now: number; selected: number }>()
const emit = defineEmits<{ pick: [number]; reset: [] }>()
const small = ref(false)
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
const pageSize = computed(() => small.value && props.farm.beds.length > 9 ? 6 : props.farm.beds.length)
const pages = computed(() => Math.ceil(props.farm.beds.length / pageSize.value))
watch([pageSize, () => props.selected], () => {
  if (props.selected) page.value = Math.floor((props.selected - 1) / pageSize.value)
  else page.value = Math.min(pages.value - 1, page.value)
})
const cells = computed(() => {
  const start = page.value * pageSize.value
  const beds = props.farm.beds.slice(start, start + pageSize.value)
  const columns = ({ 2: 2, 4: 2, 6: 3, 9: 3, 12: 4, 16: 4, 20: 5, 24: 6 } as Record<number, number>)[beds.length] ?? 3
  const rows = Math.ceil(beds.length / columns)
  const unit = Math.min(32, 154 / (columns + rows))
  return beds.map((bed, i) => {
    const x = i % columns - (columns - 1) / 2, y = Math.floor(i / columns) - (rows - 1) / 2
    const id = start + i + 1
    const state = stage(bed, props.now)
    const crop = props.farm.crops.find(c => c.id === bed?.crop)
    const text = '第 ' + id + ' 块地，' + (bed && crop ? crop.name + '，' + remaining(bed.readyAt - props.now) : '空地')
    return { bed, id, state, text, style: { width: unit + '%', left: 50 + (x - y) * unit / 2 + '%',
      top: 50 + (x + y) * unit * .26 + '%', zIndex: Math.floor(i / columns) + i % columns + 1 } }
  })
})

function turn(delta: number) {
  page.value = (page.value + delta + pages.value) % pages.value
  emit('reset')
}
</script>

<template>
  <div class="farm-grid" role="group" aria-label="田地">
    <div v-for="cell in cells" :key="cell.id" class="farm-cell" :data-state="cell.state" :style="cell.style"
      :class="{ active: selected === cell.id, wet: cell.bed?.watered }">
      <div class="farm-bed" aria-hidden="true"></div>
      <div class="field-crops" aria-hidden="true">
        <template v-if="cell.bed">
          <template v-if="cell.state === 'ripe'">
            <FarmArt v-for="i in (cell.bed.crop === 'apple' ? 1 : 3)" :key="i" :name="cell.bed.crop" class="field-plant" />
          </template>
          <i v-else v-for="i in 3" :key="i" class="field-plant"></i>
          <span v-if="cell.state === 'ripe'" class="farm-glint">✦</span>
        </template>
        <span v-else class="farm-plus">＋</span>
      </div>
      <button type="button" class="farm-hit" :aria-label="cell.text" :title="cell.text" :aria-pressed="selected === cell.id"
        :disabled="!farm.revision" @click="emit('pick', selected === cell.id ? 0 : cell.id)"></button>
    </div>
    <div v-if="farm.beds.length === 24" class="estate" aria-hidden="true">
      <svg viewBox="0 0 60 88"><path fill="#865125" d="M28 32h5l2 55h-9z"/><g><path v-for="n in 4" :key="n"
        :transform="'rotate(' + 90 * (n - 1) + ' 30 30)'" :fill="n % 2 ? '#de622a' : '#ffdc5a'"
        stroke="#984d1b" stroke-width=".8" d="M30 30 17 6 30 1Q39 19 30 30Z"/></g>
        <circle cx="30" cy="30" r="4" fill="#fff2b7" stroke="#95471a"/></svg>
    </div>
  </div>
  <div v-if="pages > 1" class="farm-paging">
    <button type="button" aria-label="上片田地" @click="turn(-1)">‹</button>
    <span>{{ page + 1 }} / {{ pages }}</span>
    <button type="button" aria-label="下片田地" @click="turn(1)">›</button>
  </div>
</template>

<style scoped>
.farm-grid { position: absolute; width: 93%; aspect-ratio: 1; top: 50.5%; left: 50%; transform: translate(-50%, -50%); pointer-events: none; }
.farm-cell { position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); container-type: inline-size; }
.farm-bed, .field-crops, .farm-hit { position: absolute; inset: 0; width: 100%; height: 100%; }
.farm-bed {
  background: url(/images/farm/soil.webp) no-repeat 0 0 / 200% 200%;
  filter: drop-shadow(1px 4px 2px #58431169);
  transition: filter .15s, transform .15s;
}
.wet .farm-bed { background-position: 100% 0; }
.farm-hit {
  pointer-events: auto; clip-path: polygon(50% 22%, 99% 48%, 50% 74%, 1% 48%);
  border: 0; background: transparent; padding: 0; appearance: none; touch-action: manipulation;
}
.farm-hit:not(:disabled) { cursor: pointer; }
.farm-hit:disabled { cursor: default; }
.farm-cell:has(.farm-hit:not(:disabled):hover) .farm-bed { filter: brightness(1.12) drop-shadow(0 4px 2px #58431188); }
.farm-cell.active .farm-bed, .farm-cell:focus-within .farm-bed {
  filter: drop-shadow(0 -3px #fff7a2) drop-shadow(0 3px #fff7a2) drop-shadow(0 0 5px #fff8b3);
}
.farm-cell:focus-within .farm-bed { transform: translateY(-2%); }
.field-crops { display: grid; place-items: center; }
.farm-plus {
  display: grid; place-items: center; width: 17%; aspect-ratio: 1; background: #6b391d75; border: 1px solid #ffe6afbd;
  color: #ffedc9; border-radius: 50%; line-height: 1; font-size: 13cqw; transform: translate(-4%,-15%);
}
.active .farm-plus { background: #fff4c7; color: #8c511a; }
.field-plant {
  display: block; position: absolute; width: 31%; aspect-ratio: 1; bottom: 59%; left: 34%;
  filter: drop-shadow(1px 3px 1px #48260b85);
}
.field-plant:nth-child(2) { left: 18%; bottom: 45%; }
.field-plant:nth-child(3) { left: 50%; bottom: 45%; }
.field-plant:nth-last-child(2):first-child { left: 20%; width: 60%; bottom: 44%; }
i.field-plant { background: url(/images/farm/soil.webp) no-repeat 100% 100% / 200% 200%; }
[data-state="sprout"] i.field-plant { background-position: 0 100%; }
[data-state="seed"] i.field-plant {
  width: 6%; margin-left: 12%; height: 4%; background: #ffe28a; border-radius: 70% 15% 65% 35%; transform: rotate(-25deg);
}
.farm-glint { position: absolute; right: 16%; top: 16%; color: #fff7b4; font-size: 16cqw; text-shadow: 0 0 3px #e97900; }
.estate { position: absolute; width: 8%; right: 8%; top: 30%; }
.farm-paging {
  display: flex; align-items: center; position: absolute; z-index: 10; right: 10px; bottom: 10px; color: #58371a;
  background: #fff5dded; border-radius: 20px; font-size: 12px; font-weight: 700;
}
.farm-paging button { padding: 0; height: 36px; width: 36px; font-size: 23px; border: none; background: none; color: inherit; }
@media (prefers-reduced-motion: no-preference) {
  .farm-glint { animation: field-sparkle 2.6s ease-in-out infinite; }
  .estate g { transform-origin: 30px 30px; animation: field-turn 10s linear infinite; }
}
@keyframes field-sparkle { 50% { opacity: .6; transform: scale(.74); } }
@keyframes field-turn { to { transform: rotate(360deg); } }
@media (max-width: 660px) { .farm-grid { width: 105%; top: 54%; } .farm-plus { min-width: 17px; font-size: max(13px, 13cqw); } }
</style>
