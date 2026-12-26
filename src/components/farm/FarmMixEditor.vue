<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { useFarmStore } from '@/stores/farm'
import type { CropId, Farm } from '@/api/v3-farm'
import { starterIds, type FarmMix, type SeedCounts, type SupperRoute } from '@/api/v3-farm-mix'
import { duration, remaining } from './farm'
import { describe, forecast, total } from './mix'
import { conditions, request, stalls, suggestions } from './supper'
import FarmArt from './FarmArt.vue'
import FarmPlans from './FarmPlans.vue'
import SeedShelf from './nursery/SeedShelf.vue'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{ farm: Farm; mix: FarmMix; now: number; route?: SupperRoute }>()
const draft = defineModel<SeedCounts>({ required: true })
const emit = defineEmits<{ shop: [id: CropId, quantity: number]; planted: [] }>()
const store = useFarmStore()
const field = useId()
const book = ref(false)
const plansButton = ref<HTMLButtonElement>()
const title = ref<HTMLElement>()
const limit = computed(() => props.route ? 6 : props.farm.beds.length)
const crops = computed(() => props.farm.crops.filter(c => c.unlocked
  && (!props.route || starterIds.some(id => id === c.id))))
const previous = computed(() => props.mix.supper.journey?.rounds ?? [])
const round = computed(() => previous.value.length + 1)
const advice = computed(() => props.route ? suggestions(props.route, previous.value, crops.value) : [])
const checks = computed(() => props.route ? conditions(props.route, previous.value, draft.value, crops.value) : [])
const estimate = computed(() => forecast(props.farm, draft.value, props.now))
const needs = computed(() => crops.value.filter(c => estimate.value.missing[c.id]))
const ready = computed(() => {
  const e = estimate.value
  return e.size > 0 && e.size <= e.empty && e.size <= limit.value && !e.shortage
    && (!props.route || (e.size === 6 && checks.value.every(c => c.met)))
})
const headline = computed(() => {
  const e = estimate.value
  if (!e.size) return '先选要种的作物'
  if (props.route && e.size !== 6) return '还要选 ' + (6 - e.size) + ' 块地'
  if (e.size > e.empty) return '还差 ' + (e.size - e.empty) + ' 块空地'
  if (checks.value.some(c => !c.met)) return '再看看客人的口信'
  if (e.shortage) return '请先补齐种子'
  return props.route ? '为' + stalls[props.route].guest + '播种' : '按种法播种 · ' + e.size + ' 块'
})

function maximum(id: CropId) {
  return limit.value - total(draft.value) + (draft.value[id] ?? 0)
}
function adjust(id: CropId, n: number) {
  if (store.blocked || !Number.isSafeInteger(n)) return
  const next = { ...draft.value }
  const value = Math.min(Math.max(n, 0), maximum(id))
  if (value) next[id] = value
  else delete next[id]
  draft.value = next
}
function edit(id: CropId, event: Event) {
  const input = event.target as HTMLInputElement
  adjust(id, input.value === '' ? 0 : input.valueAsNumber)
  if (input.value !== '' || draft.value[id]) input.value = String(draft.value[id] ?? 0)
}
function suggest() {
  const i = advice.value.findIndex(plan => starterIds.every(id => plan[id] === draft.value[id]))
  const choice = advice.value[(i + 1) % advice.value.length]
  if (choice) draft.value = { ...choice }
}
async function changeBook(open: boolean, plan?: SeedCounts) {
  if (plan) draft.value = plan
  book.value = open
  await nextTick()
  if (open) title.value?.focus()
  else plansButton.value?.focus()
}
async function plant() {
  if (store.blocked || !ready.value) return
  const counts = draft.value
  const route = props.route
  const description = describe(crops.value, counts)
  const title = route ? '确认播种第 ' + round.value + ' 茬' : '确认混种'
  const message = '使用种子「' + description + '」，按地号种进 ' + estimate.value.size + ' 块空地。'
    + (route ? '收齐后记入' + stalls[route].name + '菜单，收成照常入库。' : '已有作物保留，不会自动购买或出售。')
  const ok = route
    ? await store.submit('supper-sow', { route, round: round.value, counts }, { title, message })
    : await store.submit('mix', { counts }, { title, message })
  if (ok) emit('planted')
}
</script>

<template>
  <div class="mix-editor">
    <div v-if="book" ref="title" tabindex="-1">
      <FarmPlans :farm="farm" :crops="crops" :plans="mix.plans" :draft="draft" :limit="limit"
        @close="changeBook(false)" @apply="changeBook(false, $event)" />
    </div>
    <template v-else>
      <div v-if="route" class="mix-request">
        <p>{{ request(route, round) }}</p>
        <small v-if="previous[1]">上茬　{{ describe(crops, previous[1]) }}</small>
        <small v-else-if="round === 1 || route === 'table'">饼料用小葱、小麦，汤菜用生菜、萝卜、番茄。</small>
        <ul class="mix-conditions" aria-label="客人的要求">
          <li v-for="check in checks" :key="check.label" :class="{ met: check.met }">
            <PetIcon v-if="check.met" name="check" /><span v-else aria-hidden="true">○</span>
            <span class="mix-hidden">{{ check.met ? '已满足' : '未满足' }}</span>{{ check.label }}
          </li>
        </ul>
      </div>
      <div class="town-row mix-actions">
        <span class="mix-size">已选 <b>{{ estimate.size }}</b> / {{ limit }} 块</span>
        <span v-if="!route" class="mix-space">空地 {{ estimate.empty }}</span>
        <button v-else type="button" class="town-link" :disabled="!advice.length || store.blocked" @click="suggest">
          {{ estimate.size ? '换个试排' : '帮我试排' }}
        </button>
        <button type="button" class="town-link" ref="plansButton" @click="changeBook(true)">我的种法</button>
        <button type="button" :disabled="!estimate.size || store.blocked" @click="draft = {}">清空</button>
      </div>
      <fieldset class="mix-controls" :disabled="store.blocked">
        <legend class="mix-hidden">调配种法，空地 {{ estimate.empty }} 块</legend>
        <SeedShelf v-slot="{ items }" :crops="crops">
        <div class="mix-grid">
          <div v-for="c in items" :key="c.id" class="mix-item" :class="{ picked: draft[c.id], short: estimate.missing[c.id] }">
            <label class="mix-crop" :for="field + c.id" :title="duration(c.minutes)">
              <FarmArt :name="c.id" />
              <span>{{ c.name }}<small>{{ duration(c.minutes).replace(' ', '') }}</small></span>
              <small class="mix-stock">{{ estimate.missing[c.id] ? '缺' + estimate.missing[c.id] : '×' + c.seeds }}</small>
            </label>
            <span class="mix-step">
              <button type="button" :disabled="!draft[c.id]" :aria-label="'减少' + c.name"
                @click="adjust(c.id, (draft[c.id] ?? 0) - 1)">−</button>
              <input :id="field + c.id" type="number" inputmode="numeric" min="0" step="1" :max="maximum(c.id)"
                :value="draft[c.id] ?? 0" :aria-label="c.name + '地块数'" @input="edit(c.id, $event)"
                @focus="($event.target as HTMLInputElement).select()" @blur="($event.target as HTMLInputElement).value = String(draft[c.id] ?? 0)" />
              <button type="button" :disabled="estimate.size >= limit" :aria-label="'增加' + c.name"
                @click="adjust(c.id, (draft[c.id] ?? 0) + 1)">＋</button>
            </span>
          </div>
        </div>
        </SeedShelf>
      </fieldset>
      <small v-if="!route && crops.length > 9 && estimate.size">已选 {{ describe(crops, draft) }}</small>
      <div v-if="needs.length" class="mix-missing">
        <strong>补齐还需 {{ estimate.shortage }} 币</strong>
        <button v-for="c in needs" :key="c.id" type="button" class="town-link"
          @click="emit('shop', c.id, estimate.missing[c.id]!)">去买{{ c.name }} × {{ estimate.missing[c.id] }}</button>
      </div>
      <div role="status" class="mix-forecast">
        <template v-if="estimate.size">
          <dl>
            <div><dt>种子折价</dt><dd>{{ estimate.cost }} 币</dd></div>
            <div><dt>预计可卖</dt><dd>{{ estimate.income }} 币</dd></div>
            <div><dt>余货</dt><dd>{{ estimate.leftover }} 份</dd></div>
          </dl>
          <small>约 {{ remaining(estimate.delay) }} 后收齐，按{{ estimate.tomorrow ? '明日满额' : '今日余量' }} {{ estimate.quota }} 币估算。</small>
          <small v-if="estimate.size > estimate.space" class="mix-alert">收齐前还要腾出 {{ estimate.size - estimate.space }} 份仓位。</small>
        </template>
        <small v-else>每块地用一份种子，按地号从小到大填空地。可以留空，试排不消耗种子。</small>
        <span class="mix-hidden">{{ headline }}</span>
      </div>
      <button type="button" class="town-cta" :disabled="!ready || store.blocked" @click="plant">{{ headline }}</button>
      <small v-if="estimate.size">按店价折算种子，卖菜和配送共用收款当天的额度。</small>
    </template>
  </div>
</template>

<style scoped>
.mix-editor { display: grid; gap: 9px; min-width: 0; container-type: inline-size; }
.mix-actions { min-height: 36px; gap: 12px; }
.mix-size, .mix-space { color: var(--town-muted); font-size: 13px; }
.mix-size b { color: var(--town-green); font-size: 16px; }
.mix-actions button { min-height: 36px; min-width: 40px; }
.mix-actions button:last-child { color: var(--town-muted); }
.mix-actions button:disabled { opacity: .55; }
.mix-actions > button:first-of-type { margin-left: auto; }
.mix-controls { padding: 0; margin: 0; border: 0; min-width: 0; width: 100%; }
.mix-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; }
.mix-item {
  border: 1px solid var(--town-line); border-radius: 11px; background: var(--town-plain); min-width: 0;
  font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums;
}
.mix-item.picked { border-color: var(--town-green); background: var(--town-tint); }
.mix-item.short { border-color: var(--town-danger); }
.mix-crop { display: flex; gap: 4px; align-items: center; padding: 6px 6px 2px; cursor: text; line-height: 1.35; }
.mix-crop .farm-art { width: 30px; }
.mix-crop small { display: block; font-size: 12px; font-weight: 500; }
.mix-crop .mix-stock { margin-left: auto; font-weight: 650; }
.mix-item.short .mix-stock, .mix-alert, .mix-missing strong { color: var(--town-danger); }
.mix-step { display: grid; grid-template-columns: 1fr minmax(32px, 30%) 1fr; align-items: center; }
.mix-step button { min-height: 36px; font-size: 18px; color: var(--town-green); touch-action: manipulation; border-radius: 9px; }
.mix-step button:disabled { opacity: .42; }
.mix-step button:not(:disabled):hover { background: var(--town-green); color: var(--town-paper); }
.mix-step input[type=number] {
  /* 地块数最窄只有 32px，避免通用输入框的左右内边距截掉十位数。 */
  width: 100%; min-width: 0; height: 36px; padding: 0 !important; appearance: textfield; text-align: center; color: var(--town-ink);
  background: var(--town-plain); border: 1px solid var(--town-line); border-radius: 7px; font: inherit; font-size: 15px;
}
.mix-step input:focus-visible { outline: 2px solid var(--town-green); outline-offset: 1px; }
.mix-step input::-webkit-inner-spin-button, .mix-step input::-webkit-outer-spin-button { appearance: none; margin: 0; }
.mix-missing { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 11px; font-size: 13px; }
.mix-missing button { min-height: 36px; }
.mix-forecast small, .mix-request small { display: block; }
.mix-forecast dl { display: grid; grid-template-columns: repeat(3,1fr); margin: 0 0 6px; text-align: center; }
.mix-forecast dl div + div { border-left: 1px dashed var(--town-line); }
.mix-forecast dt { font-size: 12px; color: var(--town-muted); }
.mix-forecast dd { margin: 0; font-weight: 750; font-variant-numeric: tabular-nums; }
.mix-forecast dl div:nth-child(2) dd { color: var(--town-green); }
.mix-conditions { display: flex; gap: 2px 10px; flex-wrap: wrap; margin-top: 5px; font-size: 12px; color: var(--town-muted); }
.mix-conditions li { display: flex; align-items: center; gap: 3px; }
.mix-conditions .met { font-weight: 750; color: var(--town-green); }
.mix-conditions svg { width: 13px; height: 13px; }
.mix-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@container (min-width: 341px) { .mix-grid { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@container (min-width: 341px) and (max-width: 399px) {
  .mix-crop { padding-inline: 4px; gap: 3px; }
  .mix-crop .farm-art { width: 22px; }
}
@container (max-width: 330px) {
  .mix-actions { gap: 5px; font-size: 13px; }
  .mix-space { display: none; }
}
@container (max-width: 277px) {
  .mix-crop { font-size: 12px; gap: 2px; padding-inline: 3px; }
  .mix-crop .farm-art { width: 22px; }
  .mix-actions { gap: 7px; }
}
@media (pointer: coarse), (max-width: 660px) {
  .mix-step button, .mix-actions button, .mix-missing button { min-height: 44px; }
  .mix-step input[type=number] { font-size: 16px; height: 36px; }
}
</style>
