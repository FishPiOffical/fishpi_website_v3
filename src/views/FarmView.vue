<script setup lang="ts">
import { farmBackdrops } from '@/components/town/backdrops'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import TownReturn from '@/components/town/TownReturn.vue'
import { usePageSeo } from '@/composables/usePageSeo'
import { useGameClock } from '@/composables/useGameClock'
import { useFarmStore } from '@/stores/farm'
import type { CropId } from '@/api/v3-farm'
import FarmArt from '@/components/farm/FarmArt.vue'
import PondArt from '@/components/town/pond/PondArt.vue'
import FarmField from '@/components/farm/FarmField.vue'
import FarmBook from '@/components/farm/FarmBook.vue'
import type { SeedCounts } from '@/api/v3-farm-mix'
import { fpConfirm } from '@/composables/useDialog'
import FarmShop from '@/components/farm/shop/FarmShop.vue'
import FarmSeedFair from '@/components/farm/seedFair/FarmSeedFair.vue'
import FarmChallenges from '@/components/farm/FarmChallenges.vue'
import { choosePlot, openSpots, suggested } from '@/components/farm/nursery/nursery'
import { tasks, weatherNames, type FarmTab } from '@/components/farm/farm'
import GameStatus from '@/components/town/GameStatus.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import '@/components/town/scene.css'
import '@/components/farm/farm.css'
import '@/components/farm/seedFair/seed-fair.css'

const props = defineProps<{ inTown?: boolean }>()
if (!props.inTown) usePageSeo(() => ({ title: '溪畔农场', path: '/farm', robots: 'noindex' }))
const route = useRoute()
const router = useRouter()
const store = useFarmStore()
const now = useGameClock(store)
const farm = computed(() => store.state)
const fromTown = props.inTown || route.query.from === 'town'
const tab = ref<FarmTab>('field')
const preview = ref<Partial<Record<number, CropId>>>({})
const planning = computed(() => ['mix', 'supper', 'trial', 'nursery', 'workshop'].includes(tab.value))
const selected = ref(0)
const seed = ref<CropId>()
const breeding = ref<CropId>()
const highlighted = computed(() => {
  if (tab.value === 'trial' && farm.value?.trial) return selected.value || farm.value.trial.plot || 1
  if (tab.value === 'nursery' && farm.value?.nursery) return choosePlot(farm.value, breeding.value ?? 'lettuce', selected.value)
  return selected.value
})
const hints = computed(() => {
  const data = farm.value
  const id = tab.value === 'nursery' ? breeding.value : tab.value === 'field' ? seed.value : undefined
  const n = data?.nursery
  const l = id && n?.lines.find(c => c.crop === id)
  if (!data || !n || !l) return
  const targets = openSpots(data, l)
  const neighbors = l.tries || !l.adjacent ? [] : highlighted.value
    ? n.soil[highlighted.value - 1]!.neighbors
    : n.soil.flatMap(s => s.neighbors).filter(p => data.beds[p - 1]?.crop === l.partner)
  return { targets, neighbors, partner: l.partner }
})
const meadow = ref<HTMLElement>()
const book = ref<HTMLElement>()
const sheet = ref<HTMLElement>()
const tabs = [
  ['field', '种植', 'sow'], ['warehouse', '仓库', 'warehouse'], ['shop', '商店', 'shop'],
  ['expand', '扩建', 'expand'], ['friends', '好友', 'friends'],
] as const
type MenuTab = typeof tabs[number][0]
function isMenuTab(value: unknown): value is MenuTab {
  return tabs.some(([id]) => value === id)
}
const challenge = computed(() => tab.value === 'challenge' && !!farm.value?.revision && !!farm.value.puzzles)
const atFair = computed(() => tab.value === 'seed-fair' && !!farm.value?.revision && !!farm.value.seedFair)
const atShop = computed(() => tab.value === 'old-shop' && !!farm.value?.revision && !!farm.value.oldShop)
const atTable = computed(() => challenge.value || atFair.value || atShop.value)
defineExpose({ canRecoverOffline: computed(() => atShop.value && !!store.identity) })
const draft = ref<SeedCounts>({})
let importing: AbortController | undefined
watch(atFair, open => { if (!open) importing?.abort() }, { flush: 'sync' })
onBeforeUnmount(() => importing?.abort())
async function tryMix(counts: SeedCounts) {
  const current = farm.value
  if (importing || !current?.mix || !atFair.value || store.blocked) return
  if (Object.keys(draft.value).length) {
    const controller = importing = new AbortController()
    try {
      const ok = await fpConfirm({ title: '换成这页种法？', message: '会替换当前混种试排。已存的种法和田里的作物都不会变。',
        confirmText: '替换试排', signal: controller.signal })
      if (!ok || controller.signal.aborted || farm.value !== current || store.blocked) return
    } finally { importing = undefined }
  }
  draft.value = counts
  await leaveTable('mix')
}
async function leaveTable(next: 'field' | 'mix') {
  const entry = atShop.value ? '.farm-shop-entry' : atFair.value ? '.farm-fair-entry' : '.farm-challenge-entry'
  selected.value = 0
  tab.value = next
  await nextTick()
  const focus = book.value?.querySelector<HTMLElement>(next === 'field' ? entry : '.farm-modes [aria-pressed="true"]')
  focus?.focus({ preventScroll: true })
  focus?.scrollIntoView({ block: 'nearest' })
}
const ready = computed(() => farm.value ? tasks(farm.value, now.value) : null)
const tools = [
  ['sow', '播种'], ['water', '浇水'], ['fertilize', '施肥'], ['harvest', '收获'],
] as const
type Tool = typeof tools[number][0]
function pick(plot: number) {
  selected.value = plot
  tab.value = 'field'
}
function replaceTab(next: FarmTab) {
  const mode = next === 'field' ? undefined : next
  void router.replace({ query: { ...route.query, tab: mode, plot: undefined, puzzle: undefined }, hash: route.hash })
}
function openTab(id: MenuTab) {
  if (id === 'field') pick(0)
  else {
    tab.value = id
    // 主动点顶栏要能刷新回原页。手记内临时去补种、清仓仍保留原手记地址。
    if (fromTown && route.query.tab !== id) replaceTab(id)
  }
  resetSheet()
}
function resetSheet() {
  if (sheet.value) sheet.value.scrollTop = 0
}
function showControls(plot: number) {
  if (plot && (tab.value === 'trial' || tab.value === 'nursery')) selected.value = plot
  else pick(plot)
  void nextTick(() => {
    if (!book.value) return
    const control = book.value.querySelector<HTMLElement>('.nursery-book select, .farm-trial select, .farm-items [aria-pressed="true"], .town-cta:not(:disabled)')
    control?.focus({ preventScroll: true })
    book.value.scrollIntoView({ block: 'nearest' })
    control?.scrollIntoView({ block: 'nearest' })
  })
}
async function showExpansion(plots: number) {
  selected.value = 0
  tab.value = 'expand'
  await nextTick()
  const tier = book.value?.querySelector<HTMLElement>(`[data-farm-plots="${plots}"]`)
  tier?.focus({ preventScroll: true })
  tier?.scrollIntoView({ block: 'nearest' })
}
function count(tool: Tool) {
  return ready.value?.[tool === 'sow' ? 'empty' : tool] ?? 0
}
function use(tool: Tool) {
  const data = farm.value
  if (!data || store.blocked) return
  if (tool === 'sow') return showControls(0)
  if (!planning.value) pick(0)
  if ((tool === 'fertilize' && count(tool) > data.fertilizer) || (tool === 'harvest' && data.used + count(tool) > data.tier.capacity)) {
    tab.value = 'warehouse'
    store.notice = tool === 'fertilize' ? '肥料不足，可以堆肥或点选单块田地。' : '仓库空间不足，请先卖出或加工一些作物。'
    return
  }
  void store.submit(tool, { plot: 0 }, tool === 'fertilize'
    ? { title: '全部施肥', message: '用 ' + count(tool) + ' 袋肥料，为所有未施肥的作物缩短 ' + data.boostPercent + '% 生长时间。' }
    : undefined)
}
watch(() => store.identity, () => {
  preview.value = {}
  draft.value = {}
  seed.value = breeding.value = undefined
  pick(0)
}, { flush: 'sync' })
// 换页时只复位手记正文。等内容挂载后再定位扩建档位或选中的种子。
watch([tab, () => tab.value === 'field' ? selected.value : 0], resetSheet, { flush: 'post' })
// 从未开垦变为已开垦时，手机上原来的按钮可能已经在田地下面一整屏。
watch(() => farm.value?.revision, (revision, previous) => {
  if (previous !== 0 || !revision || !meadow.value) return
  resetSheet()
  meadow.value.querySelector<HTMLButtonElement>('.farm-tools button')?.focus({ preventScroll: true })
  meadow.value.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })
// 手记也可从地块、出题和活动桌进入，统一在这里记录。
watch(tab, (next, before) => {
  if (before === 'trial') selected.value = 0
  if (next === 'nursery' && farm.value?.nursery && !breeding.value) {
    breeding.value = suggested(farm.value, selected.value)?.crop ?? farm.value.nursery.growing[0] ?? 'lettuce'
  }
  if (!farm.value || (next !== 'field' && isMenuTab(next))) return
  if (next === 'field' && !route.query.tab) return
  // 从小院带来的地号只定位一次。玩家移牌后刷新应以存档中的牌位为准。
  if (route.query.tab === next && (next !== 'trial' || route.query.plot == null)) return
  // 同页来回切换不会重新挂载农场。回种子会时先核对好友种袋，不能凭上次显示的六格继续操作。
  if (next === 'seed-fair' && farm.value.seedFair?.active?.source === 'friend'
    && !store.loading && !store.busy && !store.pending) void store.reload()
  replaceTab(next)
})
// 服务器回到未支持题桌的版本时，落回正常的种植手记。
watch(farm, current => {
  if (current?.revision && ((!current.puzzles && tab.value === 'challenge') || (!current.seedFair && tab.value === 'seed-fair')
    || (!current.oldShop && tab.value === 'old-shop') || (!current.nursery && ['nursery', 'workshop'].includes(tab.value)))) pick(0)
})
// 手机上提交按钮与错误提示可能相隔一整屏。失败后把核对入口带回可视区。
watch(() => store.error, message => {
  if (message && !atTable.value) book.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
// 只定位手记和田地，不触发播种或收获。换号、刷新存档后不重复选中。
watch(farm, (current, previous) => {
  if (previous || !current) return
  const { plot, tab: target } = route.query
  if (target === 'old-shop' && current.oldShop) tab.value = 'old-shop'
  else if (target === 'seed-fair' && current.seedFair) tab.value = 'seed-fair'
  else if (target === 'challenge' && current.puzzles) tab.value = 'challenge'
  else if (target === 'workshop' && current.nursery) tab.value = 'workshop'
  else if ((target === 'trial' && current.trial) || (target === 'nursery' && current.nursery)) {
    tab.value = target
    if (current.revision && typeof plot === 'string' && /^[1-9]\d?$/.test(plot) && Number(plot) <= current.beds.length)
      selected.value = Number(plot)
  } else if ((target === 'supper' || target === 'mix') && current.mix) tab.value = target
  else if (fromTown && isMenuTab(target)) tab.value = target
  else if (current.revision && fromTown && target == null && typeof plot === 'string' && /^[123]$/.test(plot)) pick(Number(plot))
}, { once: true })
onMounted(() => void store.enter())
onBeforeUnmount(store.leave)
</script>

<template>
  <main class="town-play farm-page" :style="farmBackdrops">
    <nav class="town-path" aria-label="农场导航">
      <template v-if="!inTown">
        <TownReturn v-if="fromTown" class="town-return"><PetIcon name="chevron" /></TownReturn>
        <RouterLink v-else to="/games" class="town-return"><PetIcon name="chevron" />游戏大厅</RouterLink>
      </template>
      <RouterLink to="/garden" class="town-purse"><PetIcon name="coin" />{{ farm?.balance == null ? '游园钱包' : farm.balance.toLocaleString('zh-CN') + ' 游园币' }}</RouterLink>
      <button type="button" :disabled="store.loading || store.busy" @click="store.reload()"><PetIcon name="refresh" />刷新</button>
    </nav>
    <FarmShop v-if="atShop && farm?.oldShop" :key="store.identity" :farm="farm" :shop="farm.oldShop"
      @back="leaveTable('field')" />
    <FarmSeedFair v-if="atFair && farm?.seedFair" :key="store.identity" :farm="farm" :fair="farm.seedFair"
      @back="leaveTable('field')" @mix="tryMix" />
    <FarmChallenges v-if="challenge && farm?.puzzles" :key="store.identity" :farm="farm" :puzzles="farm.puzzles"
      @back="leaveTable('field')" @mix="leaveTable('mix')" />
    <!-- 暂离田地时只保留手记里的混种、备菜草稿。田地操作和状态提示只挂载一份。 -->
    <div v-if="farm" v-show="!atTable" class="town-board farm-board" :aria-busy="store.loading || store.busy">
      <section v-if="!atTable" ref="meadow" class="town-scene farm-meadow" :data-weather="farm.weather" aria-label="溪畔田地">
        <div class="farm-landscape" aria-hidden="true"></div>
        <div class="town-hud">
          <div class="town-badge farm-heading">
            <div><h1>溪畔农场</h1><p v-if="farm.revision">{{ farm.level }} 级 <progress :value="farm.nextXp ? farm.xp - farm.startXp : 1" :max="(farm.nextXp ?? farm.xp) - farm.startXp || 1" aria-label="农场等级进度"></progress></p></div>
          </div>
          <span v-if="planning && Object.keys(preview).length" class="farm-preview-label">试排中<span> · 尚未播种</span></span>
          <div class="town-badge"><PetIcon :name="farm.weather === 'rain' ? 'water' : 'wake'" />{{ farm.season }} · {{ weatherNames[farm.weather] }}</div>
        </div>
        <FarmField :farm="farm" :now="now" :selected="highlighted" :experiment="tab === 'trial' || tab === 'nursery'" :hints="hints"
          :preview="planning ? preview : undefined"
          @pick="showControls" @reset="selected = 0" @expand="showExpansion" />
        <div v-if="farm.revision" class="town-tools farm-tools" role="group" aria-label="全部田地操作">
          <button v-for="[id, name] in tools" :key="id" type="button" class="town-tool"
            :disabled="store.blocked || !count(id)" :aria-label="'全部田地' + name + '，' + count(id) + ' 块'" @click="use(id)">
            <FarmArt :name="id" />{{ name }}<b v-if="count(id)">{{ count(id) }}</b>
          </button>
        </div>
      </section>
      <aside ref="book" class="town-book farm-journal" aria-label="农场手记">
        <nav v-if="farm.revision && !atTable" class="farm-tabs" :class="{ 'with-challenge': farm.puzzles }" aria-label="农场功能">
          <button v-for="[id, label, art] in tabs" :key="id" type="button"
            :aria-pressed="id === tab || (id === 'field' && planning)" @click="openTab(id)">
            <FarmArt :name="art" />{{ label }}
          </button>
          <button v-if="farm.puzzles" class="farm-challenge-entry" type="button" aria-label="街坊出题"
            @click="tab = 'challenge'"><PondArt name="letter" />出题</button>
        </nav>
        <div ref="sheet" class="farm-sheet">
          <GameStatus v-if="!atTable" :game="store" />
          <RouterLink v-if="!atTable && store.crossPending" class="town-link" to="/town">请先回小镇核对上次的操作</RouterLink>
          <FarmBook :key="store.identity" v-model:tab="tab" v-model:draft="draft" v-model:seed="seed" v-model:breeding="breeding"
            :farm="farm" :now="now" :selected="highlighted"
            @target="selected = $event" @pick="pick" @preview="preview = $event" />
        </div>
      </aside>
    </div>
    <GameStatus v-else-if="store.error || store.pending" :game="store" />
    <p v-else class="town-empty" role="status">正在打开农场…</p>
    <div v-if="farm?.revision" class="farm-summary">
      <span><PetIcon name="growth" />{{ farm.nextXp ? farm.xp + ' / ' + farm.nextXp + ' 经验' : '农场满级' }}</span>
      <span><FarmArt name="fertilize" />肥料 {{ farm.fertilizer }}</span>
      <span><FarmArt name="warehouse" />仓库 {{ farm.used }} / {{ farm.tier.capacity }}</span>
      <span v-if="ready?.harvest">成熟 {{ ready.harvest }} 块</span>
      <RouterLink class="town-link" to="/town?page=delivery">去驿站送货</RouterLink>
      <RouterLink class="town-link" to="/town?page=pet">找种子、换口粮</RouterLink>
    </div>
  </main>
</template>
