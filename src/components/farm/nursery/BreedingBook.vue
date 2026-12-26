<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { CropId, Farm } from '@/api/v3-farm'
import { soils, type Nursery } from '@/api/v3-farm-nursery'
import { useFarmStore } from '@/stores/farm'
import { duration, remaining } from '../farm'
import FarmArt from '../FarmArt.vue'
import TrialArt from '../TrialArt.vue'
import { plotArt } from '../trial'
import { busy, matches, openSpots, progressText, unlockedHint } from './nursery'
import SoilCard from './SoilCard.vue'
import SeedShelf from './SeedShelf.vue'

const props = defineProps<{ farm: Farm; nursery: Nursery; now: number; plot: number; seed: CropId }>()
const emit = defineEmits<{
  target: [plot: number]; choose: [crop: CropId]; warehouse: []; shop: [crop: CropId, quantity: number]; expand: []
}>()
const store = useFarmStore()
const crop = computed(() => props.farm.crops.find(c => c.id === props.seed)!)
const line = computed(() => crop.value.line!)
const partner = computed(() => props.farm.crops.find(c => c.id === line.value.partner)!)
const bed = computed(() => props.farm.beds[props.plot - 1])
const planted = computed(() => plotArt(props.farm, props.plot))
const soil = computed(() => props.nursery.soil[props.plot - 1]!)
const slots = computed(() => openSpots(props.farm, line.value))
const ready = computed(() => props.nursery.lines.filter(l => l.grown < 2 && !busy(props.nursery, l)
  && openSpots(props.farm, l).length).map(l => l.crop))
const stable = computed(() => props.nursery.lines.filter(l => l.grown === 2))
const empty = computed(() => props.farm.beds.filter(b => !b).length)
const mode = computed(() => line.value.grown === 2 ? 'stable' : line.value.found ? 'grow' : 'trial')
const occupied = computed(() => busy(props.nursery, line.value))
const active = computed(() => props.farm.beds.findIndex(b => b?.strain && b.crop === props.seed) + 1)
const prepared = computed(() => matches(props.farm, line.value, props.plot - 1))
// 新档第一次插牌前，土壤已经有上茬，试验田未必有相同的记录。
const trialTip = computed(() => {
  const { farm: { trial }, plot } = props
  if (line.value.crop !== 'lettuce' || !trial?.expanded || trial.recipes.some(r => r.id === 'scallion-lettuce')) return ''
  const sign = trial.plot === plot ? plot + ' 号田已插牌。'
    : trial.plot ? '试种牌在 ' + trial.plot + ' 号田，先去「试验田」移牌。' : '先给这块田插牌。'
  if (trial.previous[plot - 1] === 'scallion') return sign + '已记下小葱，下一茬收生菜就能学会春露生菜。'
  const missing = prepared.value ? '育种用的上茬小葱还没记入试验田。' : ''
  return missing + sign + '要学春露生菜，需在这块田依次收小葱、生菜。'
})
const pairPlot = computed(() => line.value.adjacent
  ? soil.value.neighbors.find(n => !props.farm.beds[n - 1]) : props.plot)
const adjacent = computed(() => soil.value.neighbors.map(n => {
  const b = props.farm.beds[n - 1]
  return n + ' 号' + (props.farm.crops.find(c => c.id === b?.crop)?.name || '空地')
}).join('、'))
const condition = computed(() => '在' + soils[line.value.soil] + '或更好的土地上，'
  + (line.value.adjacent ? '让相邻的田长着' + partner.value.name : '先在同一块田收一次' + partner.value.name)
  + '，再试育' + crop.value.name + '。')
const help = ref('')
watch(() => props.seed, () => { help.value = '' })
const discovered = computed(() => props.nursery.lines.filter(l => l.found).length)
const lack = computed(() => props.farm.used >= props.farm.tier.capacity)
const manual = computed(() => {
  const l = line.value
  if (l.grown === 2) return '已留种，普通土也能种。每块用 1 份' + crop.value.name + '种子。'
  if (l.found) return '再复种 ' + (2 - l.grown) + ' 茬就能留种。只看土质，每次都算。'
  if (l.crop === 'lettuce') return '第一次试育必得，收获后再复种两茬。'
  if (l.tries) return '已试 ' + l.tries + ' 次，最多再试 ' + (4 - l.tries) + ' 次。配方已记住，只看土质。'
  return '收获时有 25% 机会发现，第 4 次必得。'
})
function pick(id: CropId) {
  if (id !== props.seed) emit('choose', id)
}
// 翻页和筛选也会选中首项，只有主动点品种才回看上面的配方。
const recipeTitle = ref<HTMLElement>()
async function readRecipe(id: CropId) {
  pick(id)
  await nextTick()
  if (!recipeTitle.value || props.seed !== id) return
  recipeTitle.value.focus({ preventScroll: true })
  recipeTitle.value.scrollIntoView({ block: 'nearest' })
}
function plant(all = false) {
  if (!slots.value.includes(props.plot) || occupied.value || !crop.value.seeds) return
  if (all && (mode.value !== 'stable' || crop.value.seeds < empty.value)) return
  emit('target', props.plot)
  void store.submit('breed', { crop: props.seed, plot: all ? 0 : props.plot, mode: mode.value })
}
function prepare() {
  if (!pairPlot.value || prepared.value || bed.value) return
  // 留在试育的目标田。邻作会种到另一块田，同田轮作也不要跳去下一块空地。
  emit('target', props.plot)
  void store.submit('sow', { crop: partner.value.id, plot: pairPlot.value })
}
async function copy() {
  // 只复制公开配方，不包含地号、进度、用户身份或好友数据。
  const text = '溪畔农场 · ' + line.value.variant + '。' + condition.value
  const id = props.seed
  try {
    await navigator.clipboard.writeText(text)
    if (props.seed === id) help.value = '已复制配方'
  } catch { if (props.seed === id) help.value = text }
}
</script>

<template>
  <section class="nursery-book town-col" aria-label="育种手记">
    <div class="town-row nursery-heading">
      <div>
        <span class="town-kicker">已发现 {{ discovered }} · 已留种 {{ stable.length }} / {{ nursery.lines.length }}</span>
        <h2>种子册</h2>
      </div>
      <label>育种位 {{ nursery.growing.length }}/{{ nursery.slots }}
        <select aria-label="育种地块" :value="plot" @change="emit('target', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="(s, i) in nursery.soil" :key="i" :value="i + 1">
            {{ i + 1 }} 号 · {{ soils[s.rank] }}{{ farm.beds[i] ? ' · 已种' : slots.includes(i + 1) ? ' · 可用' : '' }}
          </option>
        </select>
      </label>
    </div>
    <SoilCard :farm="farm" :nursery="nursery" :plot="plot" @warehouse="emit('warehouse')" />
    <div class="seed-detail">
      <FarmArt :name="seed" variant />
      <div>
        <span class="town-kicker">{{ line.family }} · {{ line.grade }} 级 · {{ duration(crop.minutes) }} · {{ line.season }}季</span>
        <h3 ref="recipeTitle" tabindex="-1">{{ line.variant }} <small>{{ progressText(line) }}</small></h3>
        <small>{{ line.grown === 2 ? '已解锁' : '留种后' }} · {{ line.use }}</small>
      </div>
    </div>
    <p v-if="!line.tries" class="formula"><FarmArt :name="partner.id" />{{ condition }}</p>
    <small v-if="line.adjacent && !line.tries">相邻田为{{ adjacent }}。播种时看共边，之后可收邻作。</small>
    <p class="town-small">{{ manual }}{{ mode !== 'stable' ? ' 收成照常入仓。' : '' }}</p>
    <div v-if="bed && planted" class="town-row current-plant">
      <TrialArt v-if="planted.recipe" :recipe="planted.recipe" kind="crop" />
      <FarmArt v-else :name="bed.crop" :variant="planted.variant" />
      <div><b>{{ planted.title }}</b><small>{{ remaining(bed.readyAt - now) }}</small></div>
      <button v-if="bed.readyAt <= now && lack" type="button" class="town-link" @click="emit('warehouse')">整理仓库</button>
      <button v-else-if="bed.readyAt <= now" type="button" class="town-secondary" :disabled="store.blocked"
        @click="emit('target', plot); store.submit('harvest', { plot })">收获</button>
      <button v-else-if="!bed.watered" type="button" class="town-secondary" :disabled="store.blocked"
        @click="store.submit('water', { plot })">浇水</button>
      <small v-else>已浇水</small>
    </div>
    <div v-if="!line.unlocked" class="town-row">
      <b>{{ unlockedHint(crop, farm.beds.length) }}</b>
      <button v-if="crop.plots > farm.beds.length" type="button" class="town-link" @click="emit('expand')">看扩建条件</button>
    </div>
    <div v-else-if="occupied" class="town-row">
      <small>{{ occupied }}</small>
      <button v-if="active && active !== plot" type="button" class="town-link" @click="emit('target', active)">去 {{ active }} 号田</button>
    </div>
    <template v-else-if="!bed">
      <template v-if="slots.includes(plot)">
        <strong v-if="!line.tries" class="condition-met">{{ line.adjacent ? '邻作' : '前茬' }}{{ partner.name }}，条件满足</strong>
        <button v-if="!crop.seeds" type="button" class="town-secondary" @click="emit('shop', seed, 1)">补 1 份{{ crop.name }}种子</button>
        <template v-else>
          <button type="button" class="town-cta" :disabled="store.blocked" @click="plant()">
            {{ mode === 'stable' ? '种下' + line.variant : mode === 'grow' ? '复种一株' : '试育一株' }} · 用 1 份{{ crop.name }}种子
          </button>
          <button v-if="mode === 'stable' && empty > 1" type="button" class="town-secondary" :disabled="store.blocked || crop.seeds < empty"
            @click="plant(true)">全部空地种{{ line.variant }} · {{ crop.seeds }} / {{ empty }} 份种子</button>
        </template>
      </template>
      <template v-else>
        <small v-if="soil.rank < line.soil">试育和复种需要{{ soils[line.soil] }}，可以先养地。</small>
        <template v-if="!prepared">
          <small v-if="!partner.unlocked">还需解锁{{ partner.name }}，{{ unlockedHint(partner, farm.beds.length) }}。</small>
          <button v-else-if="!partner.seeds" type="button" class="town-secondary" @click="emit('shop', partner.id, 1)">补 1 份{{ partner.name }}种子</button>
          <button v-else-if="pairPlot" type="button" class="town-secondary" :disabled="store.blocked" @click="prepare">
            {{ pairPlot }} 号田先种 1 份{{ partner.name }}
          </button>
          <small v-else>相邻的田都种满了，收一块再来吧。</small>
        </template>
      </template>
    </template>
    <button v-if="slots.length && !slots.includes(plot) && !occupied" type="button" class="town-link switch-plot"
      @click="emit('target', slots[0]!)">换到 {{ slots[0] }} 号田 · 可{{ mode === 'stable' ? '种植' : mode === 'trial' ? '试育' : '复种' }}</button>
    <div v-if="trialTip && farm.trial" class="town-row">
      <small>{{ trialTip }}</small>
      <button v-if="!farm.trial.plot" type="button" :disabled="store.blocked" class="town-link" @click="store.submit('trial-mark', { plot })">插牌</button>
    </div>
    <div v-if="line.found" class="town-row">
      <button type="button" class="town-link" @click="copy">复制公开配方</button>
      <RouterLink v-if="line.grown === 2" class="town-link" to="/town?page=flower">去渡口花市</RouterLink>
    </div>
    <small v-if="help" role="status">{{ help }}</small>
    <div class="town-row town-line">
      <strong>换个品种</strong>
      <small>{{ nursery.slots === 1 ? '12 块地开放第二个育种位' : '已开放两个育种位' }}</small>
    </div>
    <SeedShelf v-slot="{ items }" catalog :crops="farm.crops" :current="seed" :ready="ready" @select="pick">
      <div class="catalog-grid">
        <button v-for="c in items" :key="c.id" type="button" :aria-pressed="c.id === seed" :title="c.line?.variant" @click="readRecipe(c.id)">
          <FarmArt :name="c.id" :variant="c.line?.found" />
          <b>{{ c.name }}</b>
          <small v-if="c.line">{{ c.line.grade }} 级 · {{ ready.includes(c.id) ? '可培育' : progressText(c.line) }}</small>
        </button>
      </div>
    </SeedShelf>
    <small>普通播种和稳定品种不占育种位。试育和复种一次选一块田，同一品种同时只能培育一株。尝试次数跨季保留。</small>
  </section>
</template>

<style scoped>
.nursery-book label { display: grid; gap: 2px; font-size: 12px; color: var(--town-muted); }
.nursery-heading select { width: 156px; max-width: 100%; font-size: 13px; color: var(--town-ink); background: var(--town-plain); border: 1px solid var(--town-line); border-radius: 7px; padding-inline: 8px 24px !important; background-position: right 6px center !important; }
.nursery-book .town-link { flex-shrink: 0; }
.seed-detail, .formula { display: flex; gap: 9px; align-items: center; }
.seed-detail { padding-top: 4px; }
.seed-detail .farm-art { width: 63px; }
.current-plant .trial-art { width: 40px; }
.seed-detail h3 {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 21px;
  scroll-margin-top: calc(var(--fp-nav-h, 64px) + 8px);
}
.seed-detail h3 small, .condition-met { color: var(--town-green); font-size: 13px; }
.formula { background: var(--town-tint); padding: 7px 10px; font-size: 13px; border-radius: 9px; }
.formula .farm-art { width: 30px; }
.current-plant small { display: block; }
.current-plant div { flex: 1; }
.catalog-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 6px; }
.catalog-grid button { background: var(--town-plain); border: 1px solid var(--town-line); border-radius: 11px; display: grid; justify-items: center; padding: 5px 1px; }
.catalog-grid button[aria-pressed=true] { background: var(--town-tint); border-color: var(--town-green); box-shadow: inset 0 0 0 1px var(--town-green); }
.catalog-grid button:hover { border-color: var(--town-green); }
.catalog-grid .farm-art { width: 36px; }
.catalog-grid small { font-size: 11px; }
@container farm-sheet (max-width: 340px) {
  .nursery-heading { display: grid; grid-template-columns: auto minmax(0,1fr); gap: 2px 6px; }
  .nursery-heading > div { display: contents; }
  .nursery-heading .town-kicker { grid-column: 1 / -1; }
  .nursery-heading label { justify-self: end; max-width: 100%; grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 360px) { .seed-detail .farm-art { width: 48px; } }
</style>
