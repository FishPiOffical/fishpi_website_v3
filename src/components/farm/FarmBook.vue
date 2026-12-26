<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useFarmStore } from '@/stores/farm'
import type { CropId, Farm } from '@/api/v3-farm'
import type { TrialId } from '@/api/v3-farm-trial'
import type { SeedCounts, SupperRoute } from '@/api/v3-farm-mix'
import FarmArt from './FarmArt.vue'
import TrialArt from './TrialArt.vue'
import { plotArt } from './trial'
import BreedingBook from './nursery/BreedingBook.vue'
import FarmWorkshop from './nursery/FarmWorkshop.vue'
import SeedShelf from './nursery/SeedShelf.vue'
import { openSpots, suggested } from './nursery/nursery'
import { soils } from '@/api/v3-farm-nursery'
import FarmMixEditor from './FarmMixEditor.vue'
import FarmTrial from './FarmTrial.vue'
import FarmSupper from './FarmSupper.vue'
import SupperArt from './SupperArt.vue'
import { placement } from './mix'
import FarmMarket from './FarmMarket.vue'
import FarmFriends from './FarmFriends.vue'
import { duration, harvestXp, nextExpansion, remaining, tasks, weatherNames, type FarmTab } from './farm'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{ farm: Farm; now: number; selected: number; individual?: boolean }>()
const tab = defineModel<FarmTab>('tab', { required: true })
const emit = defineEmits<{ pick: [number]; target: [number]; preview: [Partial<Record<number, CropId>>] }>()
const store = useFarmStore()
const chosen = defineModel<CropId>('seed')
const breeding = defineModel<CropId>('breeding')
const soil = computed(() => props.farm.nursery?.soil[props.selected - 1])
const hint = computed(() => suggested(props.farm, props.selected))
const growing = computed(() => {
  const n = props.farm.nursery
  if (!n || props.selected || hint.value) return
  return n.lines.find(l => l.crop === n.growing[0])
})
const bookSeed = computed(() => breeding.value ?? hint.value?.crop ?? 'lettuce')
const stable = computed(() => props.farm.nursery?.lines.filter(l => l.grown === 2).length ?? 0)
function breed(id: CropId) {
  breeding.value = id
  tab.value = 'nursery'
}
function openBook() {
  breed(focus.value?.strain ? focus.value.crop : hint.value?.crop ?? growing.value?.crop ?? breeding.value ?? 'lettuce')
}
const focus = computed(() => props.farm.beds[props.selected - 1])
const plants = computed(() => props.farm.beds.map((_, i) => plotArt(props.farm, i + 1)))
const plant = computed(() => plants.value[props.selected - 1])
const current = computed(() => tasks(props.farm, props.now))
const available = computed(() => props.farm.crops.filter(c => c.unlocked))
const crop = computed(() => available.value.find(c => c.id === (focus.value?.crop ?? chosen.value))
  ?? available.value.find(c => c.seeds) ?? available.value[0]!)
const canBreed = computed(() => crop.value.line && openSpots(props.farm, crop.value.line)
  .some(n => !props.selected || props.selected === n))
const amount = computed(() => props.selected ? 1 : current.value.empty)
const missingSeeds = computed(() => Math.max(0, amount.value - crop.value.seeds))
const next = computed(() => nextExpansion(props.farm))
const options = [['field', '单种'], ['mix', '混种'], ['trial', '试验田'], ['supper', '渡口开饭']] as const
const modes = computed(() => options.filter(([id]) => id === 'field' || (id === 'trial' ? props.farm.trial : props.farm.mix)))
const planting = computed(() => modes.value.some(([id]) => id === tab.value))
const freeDraft = defineModel<SeedCounts>('draft', { default: () => ({}) })
const supperDraft = ref<SeedCounts>({})
const choice = ref<SupperRoute>()
const trialChoice = ref<TrialId>()
const trip = ref<{ back: 'supper' | 'trial' | 'mix' | 'nursery' | 'field' | 'workshop'; expansion?: boolean; seed?: { id: CropId; quantity: number } }>()
const journey = computed(() => props.farm.mix?.supper.journey)
const supper = computed(() => journey.value?.route ?? props.farm.mix?.supper.display ?? 'takeout')
function goMarket(id?: CropId, quantity?: number) {
  const here = tab.value
  const back = here === 'supper' || here === 'trial' || here === 'field' || here === 'nursery' ? here : 'mix'
  trip.value = { back, seed: id && quantity ? { id, quantity } : undefined }
  tab.value = id ? 'shop' : 'warehouse'
}
const backNames = { field: '种植', supper: '渡口开饭', trial: '试验田', mix: '混种', nursery: '种子册', workshop: '余粮工坊' }
watch(tab, next => {
  if (next !== (trip.value?.expansion ? 'expand' : trip.value?.seed ? 'shop' : 'warehouse')) trip.value = undefined
  if (next !== 'trial' && trip.value?.back !== 'trial') trialChoice.value = undefined
})
// 进度真的变化才清理本轮试排，买种、刷新、凭据轮换都保留同账号草稿。
watch([() => journey.value?.route, () => journey.value?.rounds.length, () => journey.value?.pending?.plantedAt], () => {
  choice.value = undefined
  supperDraft.value = {}
})
watch([tab, freeDraft, supperDraft, () => props.farm], () => {
  if (props.individual) return
  if (!props.farm.mix) return emit('preview', {})
  const draft = tab.value === 'mix' ? freeDraft.value : tab.value === 'supper' && !journey.value?.pending ? supperDraft.value : {}
  emit('preview', placement(props.farm, draft))
})
async function sow() {
  if (await store.submit('sow', { crop: crop.value.id, plot: props.selected }) && !props.individual) emit('pick', 0)
}
function expand() {
  const tier = next.value
  if (tier) void store.submit('expand', { plots: tier.plots, price: tier.price }, {
    title: '确认扩建', message: '花费 ' + tier.price + ' 游园币扩建到 ' + tier.plots + ' 块地。' + tier.benefit + '。',
  })
}
</script>

<template>
  <div v-if="!farm.revision && tab !== 'expand'" class="farm-start town-col">
    <FarmArt name="harvest" />
    <span class="town-kicker">溪畔农场 · 初来乍到</span>
    <h2>从六块田开始</h2>
    <p>小葱十分钟就能收，水稻八小时成熟。作物不会枯萎。点一点草地，看看几级能开垦。</p>
    <div class="farm-gifts town-line">
      <span v-for="c in available.filter(c => c.seeds)" :key="c.id"><FarmArt :name="c.id" />{{ c.name }} × {{ c.seeds }}</span>
    </div>
    <button type="button" class="town-cta" :disabled="store.blocked" @click="store.submit('open')">免费开垦 6 块地</button>
    <div class="town-row">
      <small>另送 {{ farm.fertilizer }} 袋肥料</small>
      <button type="button" class="town-link" @click="tab = 'expand'">查看扩建条件</button>
    </div>
  </div>
  <template v-else-if="tab !== 'challenge' && tab !== 'seed-fair' && tab !== 'old-shop'">
    <div v-if="modes.length > 1 && farm.revision && !individual && (!selected || tab === 'trial') && planting"
      class="farm-modes" :class="{ extended: farm.trial }" role="group" aria-label="种植方式">
      <button v-for="[id, label] in modes" :key="id" type="button" :aria-pressed="tab === id" @click="tab = id">
        <SupperArt v-if="id === 'supper'" :route="supper" />{{ label }}
        <span v-if="id === 'supper' && journey" :aria-label="'已收齐 ' + journey.rounds.length + ' 茬'">{{ journey.rounds.length }}/3</span>
      </button>
    </div>
    <div v-if="farm.nursery && farm.revision && !individual && ['field', 'nursery', 'workshop'].includes(tab)"
      class="nursery-tabs" role="group" aria-label="土地与留种">
      <button type="button" :aria-pressed="tab === 'nursery'" @click="tab === 'nursery' ? tab = 'field' : openBook()">
        <FarmArt :name="hint?.crop ?? growing?.crop ?? 'lettuce'" variant />
        <span>{{ tab === 'nursery' ? '返回种植' : '土地与育种' }}
          <small v-if="tab === 'nursery'">看田地</small>
          <small v-else-if="soil && !soil.need && !focus">{{ soil.cost ? '可改良' : '免费升沃土' }}</small>
          <small v-else-if="hint">{{ hint.found ? '待复种' : '可培育' }} · {{ hint.variant }}</small>
          <small v-else-if="growing">培育中 · {{ growing.variant }}</small>
          <small v-else-if="soil">{{ soils[soil.rank] }} · {{ soil.days }} 个收获日</small>
          <small v-else>{{ stable ? '已留种 ' + stable + ' / 48' : '先收小葱，试育生菜' }}</small>
        </span>
      </button>
      <button type="button" :aria-pressed="tab === 'workshop'" @click="tab = tab === 'workshop' ? 'field' : 'workshop'">
        <FarmArt name="sunflower" variant />
        <span>余粮工坊<small>已收藏 {{ farm.nursery.workshop.made.length }} / 3</small></span>
      </button>
    </div>
    <button v-if="individual && farm.nursery && selected" type="button" class="town-link" @click="openBook">
      {{ soil && soils[soil.rank] }} · {{ hint ? '可培育' + hint.variant : '土地与育种' }}
    </button>
    <div v-if="planting && !individual && (farm.tablePrep || farm.seedFair || farm.oldShop)" class="farm-events"
      :class="{ paired: [farm.seedFair, farm.tablePrep, farm.oldShop].filter(Boolean).length > 1,
        triple: farm.seedFair && farm.tablePrep && farm.oldShop }">
      <button v-if="farm.oldShop" class="farm-shop-entry" type="button" @click="tab = 'old-shop'">
        <FarmArt name="harvest" />
        <span>老铺新传</span>
        <small>{{ farm.oldShop.active?.first ? '换法重种' : farm.oldShop.active ? '继续试排'
          : farm.oldShop.completed ? '成单 ' + farm.oldShop.completed : '六格出题' }}</small>
        <PetIcon name="chevron" />
      </button>
      <button v-if="farm.seedFair" class="farm-fair-entry" type="button" @click="tab = 'seed-fair'">
        <FarmArt name="wheat" />
        <span>邻里种子会</span>
        <small>{{ farm.seedFair.active?.expired ? '换一袋' : farm.seedFair.active ? '继续试种' : '种子印 ' + farm.seedFair.seals.length + '/6' }}</small>
        <PetIcon name="chevron" />
      </button>
      <RouterLink v-if="farm.tablePrep" class="table-prep" to="/town?page=harvest&tab=tables">
        <PetIcon name="shop" />
        <span>丰收换桌<span v-if="!farm.oldShop || !farm.seedFair"> · {{ farm.tablePrep.plots.length }}/6</span></span>
        <small v-if="farm.tablePrep.plots.length === 6">去开席</small>
        <small v-else-if="selected && farm.tablePrep.plots.includes(selected)">这块已记过</small>
        <small v-else-if="farm.oldShop && farm.seedFair">已收 {{ farm.tablePrep.plots.length }}/6</small>
        <small v-else>查看本席</small>
        <PetIcon name="chevron" />
      </RouterLink>
    </div>
    <button v-if="tab === 'field' && farm.trial && selected" class="town-link trial-link" type="button" @click="tab = 'trial'">
      <PetIcon name="growth" />{{ selected === farm.trial.plot ? '查看试验田手记' : '在这块田试种' }}
    </button>
    <BreedingBook v-if="tab === 'nursery' && farm.nursery && selected" :farm="farm" :nursery="farm.nursery" :now="now" :plot="selected"
      :seed="bookSeed" @target="emit('target', $event)" @choose="breed" @shop="goMarket" @warehouse="goMarket()"
      @expand="trip = { back: 'nursery', expansion: true }; tab = 'expand'" />
    <FarmWorkshop v-else-if="tab === 'workshop' && farm.nursery" :farm="farm" :nursery="farm.nursery" @breed="breed"
      @expand="trip = { back: 'workshop', expansion: true }; tab = 'expand'" />
    <template v-else-if="tab === 'shop' || tab === 'warehouse'">
      <button v-if="trip" type="button" class="town-link trip-back" @click="tab = trip.back">
        返回{{ backNames[trip.back] }}
      </button>
      <FarmMarket :farm="farm" :buy="tab === 'shop'" :restock="trip?.seed" />
    </template>
    <FarmTrial v-else-if="tab === 'trial' && farm.trial && !individual" v-model:choice="trialChoice" :farm="farm" :trial="farm.trial"
      :plot="selected" :now="now" @target="emit('target', $event)" @shop="goMarket" @warehouse="goMarket()"
      @expand="trip = { back: 'trial', expansion: true }; tab = 'expand'" />
    <FarmMixEditor v-else-if="tab === 'mix' && farm.mix && !individual" v-model="freeDraft" :farm="farm" :now="now" :mix="farm.mix"
      @shop="goMarket" @planted="emit('pick', 0)" />
    <FarmSupper v-else-if="tab === 'supper' && farm.mix && !individual" v-model="supperDraft" v-model:choice="choice"
      :farm="farm" :mix="farm.mix" :now="now" @shop="goMarket" @warehouse="goMarket()" />
    <FarmFriends v-else-if="tab === 'friends'" />
    <template v-else-if="tab === 'expand'">
      <div class="town-row">
        <h2>农场扩建</h2>
        <small v-if="farm.revision">{{ farm.level }} 级 · 已开垦 {{ farm.beds.length }} / {{ farm.tiers.at(-1)?.plots }}</small>
        <button v-else type="button" class="town-link" @click="tab = 'field'">返回开垦</button>
      </div>
      <button v-if="trip?.expansion" type="button" class="town-link trip-back" @click="tab = trip.back">返回{{ backNames[trip.back] }}</button>
      <div class="farm-tiers">
        <div v-for="tier in farm.tiers" :key="tier.plots" :class="{ next: tier === next }" :data-farm-plots="tier.plots" tabindex="-1">
          <span>{{ tier.level }} 级</span>
          <div><strong>{{ tier.plots }} 块田 · 仓库 {{ tier.capacity }} 份</strong><p class="town-small">{{ tier.benefit }}</p></div>
          <PetIcon v-if="farm.revision && tier.plots <= farm.beds.length" name="check" />
          <span v-else>{{ tier.price ? tier.price + ' 币' : '免费' }}</span>
        </div>
      </div>
      <small v-if="!farm.revision">从 6 块田开始，达到相应等级后可按顺序扩建。</small>
      <button v-else-if="next" type="button" class="town-cta" :disabled="store.blocked || farm.level < next.level || (farm.balance ?? 0) < next.price" @click="expand">
        {{ farm.level < next.level ? '达到 ' + next.level + ' 级可扩建' : (farm.balance ?? 0) < next.price ? '扩建需要 ' + next.price + ' 币' : '扩建至 ' + next.plots + ' 块地 · ' + next.price + ' 币' }}
      </button>
      <small v-else>庄园已经全部建成，金穗稻种子在商店里等你。</small>
    </template>
    <template v-else-if="focus && plant">
      <div class="town-row"><h2>第 {{ selected }} 块地</h2><button type="button" class="town-link" @click="emit('pick', 0)">看全部</button></div>
      <div class="farm-selected">
        <TrialArt v-if="plant.recipe" :recipe="plant.recipe" kind="crop" class="farm-art" />
        <FarmArt v-else :name="crop.id" :variant="plant.variant" />
        <div>
          <h3>{{ plant.title }}</h3>
          <p class="town-small">{{ farm.nextXp === null ? '农场已满级，收获 1 份' : '收获后 +' + harvestXp(farm, focus.xp) + ' 经验' }}</p>
        </div>
      </div>
      <div class="town-row"><strong>{{ remaining(focus.readyAt - now) }}</strong><small>{{ focus.readyAt <= now ? '可放心留在地里' : '生长时间 ' + duration(crop.minutes) }}</small></div>
      <progress :value="now - focus.plantedAt" :max="focus.readyAt - focus.plantedAt || 1" aria-label="生长进度"></progress>
      <p class="town-small">{{ focus.watered ? '已浇水' : '未浇水' }} · {{ focus.fertilized ? '已施肥' : '未施肥' }}{{ focus.weeded ? ' · 好友已除草' : '' }}</p>
      <div v-if="focus.readyAt > now" class="town-col">
        <button type="button" class="town-cta" :disabled="store.blocked || focus.watered" @click="store.submit('water', { plot: selected })">
          {{ focus.watered ? '已浇水' : '浇水 · 缩短 ' + farm.waterPercent + '%' }}
        </button>
        <button type="button" class="town-secondary" :disabled="store.blocked || focus.fertilized || !farm.fertilizer"
          @click="store.submit('fertilize', { plot: selected })">{{ focus.fertilized ? '已施肥' : '施肥 · 消耗 1 袋，缩短 ' + farm.boostPercent + '%' }}</button>
      </div>
      <button v-else type="button" class="town-cta" :disabled="store.blocked || farm.used >= farm.tier.capacity" @click="store.submit('harvest', { plot: selected })">
        {{ farm.used >= farm.tier.capacity ? '仓库已满' : '收获' + plant.title }}
      </button>
    </template>
    <template v-else>
      <div class="town-row">
        <h2>{{ selected ? '第 ' + selected + ' 块地' : current.empty ? '种子袋' : '田间手记' }}</h2>
        <button v-if="selected" type="button" class="town-link" @click="emit('pick', 0)">看全部</button>
        <small v-else>空地 {{ current.empty }} / {{ farm.beds.length }}</small>
      </div>
      <template v-if="current.empty">
        <SeedShelf :crops="available" :current="crop.id" @select="chosen = $event">
          <template #default="{ items }">
            <div class="farm-items farm-seeds" role="group" aria-label="选择种子">
              <button v-for="c in items" :key="c.id" class="farm-option" type="button" :aria-pressed="crop.id === c.id" @click="chosen = c.id">
                <FarmArt :name="c.id" /><span>{{ c.name }}<small>{{ duration(c.minutes) }}</small></span><b>×{{ c.seeds }}</b>
              </button>
            </div>
          </template>
          <template #selection>
            <div class="town-col town-line farm-yield">
              <div class="town-row">
                <strong>{{ crop.name }} <span v-if="crop.inSeason">当季</span></strong>
                <button v-if="crop.line && canBreed && !individual" type="button" class="town-link" @click="breed(crop.id)">
                  {{ crop.line.grown === 2 ? '种下' : crop.line.found ? '复种' : '试育' }}{{ crop.line.variant }}
                </button>
                <small>{{ farm.nextXp === null ? '每块收获 1 份' : '每块 +' + harvestXp(farm, crop.xp) + ' 经验' }}</small>
              </div>
              <p class="town-small">每块用 1 份种子，收成可卖 {{ crop.sell }} 币。<template v-if="!selected && crop.seeds">点田地可单种。</template></p>
              <p v-if="!selected && missingSeeds" class="town-small">现有 {{ crop.seeds }} 份，种满 {{ amount }} 块还差 {{ missingSeeds }} 份。</p>
            </div>
            <button v-if="farm.relief" type="button" class="town-cta" :disabled="store.blocked" @click="store.submit('relief')">免费领 6 份应急葱种</button>
            <button v-else-if="missingSeeds" type="button" class="town-cta" @click="goMarket(crop.id, missingSeeds)">
              去商店补 {{ missingSeeds }} 份种子
            </button>
            <button v-else type="button" class="town-cta" :disabled="store.blocked" @click="sow">
              {{ selected ? '种下' + crop.name : '一键播种 · ' + amount + ' 块空地' }}
            </button>
          </template>
        </SeedShelf>
      </template>
      <template v-else>
        <div class="farm-list" aria-label="作物进度">
          <button v-for="(bed, i) in farm.beds" :key="i" type="button" class="town-row" @click="emit('pick', i + 1)">
            <span class="town-inline">
              <small>{{ i + 1 }}</small>
              <TrialArt v-if="plants[i]?.recipe" :recipe="plants[i].recipe" kind="crop" class="farm-art" />
              <FarmArt v-else-if="bed" :name="bed.crop" :variant="plants[i]?.variant" />
              {{ plants[i]?.title }}
            </span>
            <span class="town-inline">{{ bed && remaining(bed.readyAt - now) }}<PetIcon name="chevron" /></span>
          </button>
        </div>
        <button v-if="current.harvest && farm.used + current.harvest <= farm.tier.capacity" type="button" class="town-cta"
          :disabled="store.blocked" @click="store.submit('harvest', { plot: 0 })">收获 {{ current.harvest }} 块田</button>
        <button v-else-if="current.harvest" type="button" class="town-cta" @click="tab = 'warehouse'">空间不足，去仓库整理</button>
        <p v-else-if="Number.isFinite(current.next)" class="town-label"><PetIcon name="clock" />还有 {{ remaining(current.next - now) }} 可以收获</p>
      </template>
      <small>明日{{ weatherNames[farm.tomorrow] }} · {{ farm.weather === 'rain' ? '今天下雨，田地已自动浇水' : '浇水可缩短 ' + farm.waterPercent + '% 生长时间' }}。成熟后不会枯萎。</small>
    </template>
  </template>
</template>

<style scoped>
.nursery-tabs { display: grid; grid-template-columns: 1.25fr 1fr; gap: 7px; }
.nursery-tabs button {
  display: flex; align-items: center; gap: 6px; text-align: left; border: 1px solid var(--town-line);
  background: var(--town-plain); border-radius: 12px; font-weight: 750; padding: 6px 8px; line-height: 1.35;
}
.nursery-tabs button:hover, .nursery-tabs button[aria-pressed=true] { background: var(--town-tint); border-color: var(--town-green); }
.nursery-tabs .farm-art { width: 32px; }
.nursery-tabs small { display: block; font-size: 11px; font-weight: 500; }
@media (max-width: 380px) {
  .nursery-tabs button { font-size: 13px; padding-inline: 4px; gap: 4px; }
  .nursery-tabs .farm-art { width: 24px; }
}
@container farm-sheet (max-width: 295px) {
  .nursery-tabs button {
    display: grid; grid-template-columns: auto auto; justify-content: center;
    gap: 2px 4px; padding-inline: 3px; font-size: 13px;
  }
  .nursery-tabs .farm-art { width: 22px; }
  .nursery-tabs button > span:last-child { display: contents; }
  .nursery-tabs small { grid-column: 1 / -1; text-align: center; }
}
.farm-events { display: grid; gap: 7px; container-type: inline-size; }
.farm-events.paired { grid-template-columns: repeat(2, minmax(0,1fr)); }
.farm-events > * {
  display: flex; gap: 6px; align-items: center; min-height: 40px; padding: 6px 10px;
  border-block: 1px dashed var(--town-line); color: var(--town-green); font-size: 13px;
  text-decoration: none; font-weight: 700; background: var(--town-tint);
}
.farm-events small { margin-left: auto; color: inherit; font-size: 12px; }
.farm-events svg { width: 16px; height: 16px; }
.farm-events .table-prep { white-space: nowrap; }
.farm-events .farm-art { width: 25px; }
.farm-events .farm-fair-entry { color: var(--town-amber); background: color-mix(in srgb, var(--town-amber) 10%, transparent); }
.farm-events.paired > * { display: grid; text-align: left; grid-template-columns: auto 1fr; gap: 1px 6px; min-height: 48px; padding: 4px 7px; }
.farm-events.paired small { margin: 0; grid-column: 2; }
.farm-events.paired :is(.farm-art, svg:first-child) { grid-row: 1/3; width: 24px; height: 24px; }
.farm-events.paired svg:last-child { display: none; }
@container (max-width: 297px) {
  .farm-events.paired :is(.farm-art, svg:first-child) { display: none; }
  .farm-events.paired > * { display: flex; flex-direction: column; gap: 0; padding-inline: 1px; }
}
.farm-events.triple { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
.farm-events .farm-shop-entry { color: var(--town-amber); background: color-mix(in srgb, #e69b63 16%, transparent); }
@container farm-board (max-height: 675px) {
  @media (pointer: fine) {
    .farm-events.paired:not(.triple) > * {
      display: flex; justify-content: center; min-height: 36px; gap: 4px; padding: 3px;
    }
    .farm-events.paired:not(.triple) .farm-art { width: 20px; height: 20px; }
  }
}
@container (max-width: 356px) {
  .farm-events.triple > * { display: flex; flex-direction: column; gap: 0; padding-inline: 1px; justify-content: center; }
  .farm-events.triple :is(.farm-art, svg:first-child) { display: none; }
}
.farm-events > :hover span { text-decoration: underline; text-underline-offset: 3px; }
</style>
