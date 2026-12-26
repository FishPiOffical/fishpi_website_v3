<script setup lang="ts">
import { townBackdrops } from '@/components/town/backdrops'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import type { CropId } from '@/api/v3-farm'
import type { FarmTab } from '@/components/farm/farm'
import { townStop, type TownStop, type ValleyRoute } from '@/api/v3-town'
import { usePageSeo } from '@/composables/usePageSeo'
import { useGameClock } from '@/composables/useGameClock'
import { useTownStore } from '@/stores/town'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '@/components/town/GameStatus.vue'
import TownSection from '@/components/town/TownSection.vue'
import TownVisit from '@/components/town/TownVisit.vue'
import { recoverTownImage } from '@/components/town/townArtwork'
import { destinations, useTownVisits } from '@/components/town/useTownVisits'
import TownYard from '@/components/town/TownYard.vue'
import TownDiary from '@/components/town/TownDiary.vue'
import TownPet from '@/components/town/TownPet.vue'
import TownMarket from '@/components/town/TownMarket.vue'
import TownValley from '@/components/town/TownValley.vue'
import TownDelivery from '@/components/town/TownDelivery.vue'
import TownCollection from '@/components/town/TownCollection.vue'
import TownPond from '@/components/town/pond/TownPond.vue'
import { pondChapter, type PondPage, type PondTab } from '@/components/town/pond/pond'
import { farmNote, panelName, panels, petNote, townTrail, tripNote, type TownPanel } from '@/components/town/town'
import '@/components/town/scene.css'
import '@/components/town/town.css'

const loadPlot = () => import('@/components/town/TownPlot.vue')
const TownFlower = defineAsyncComponent(() => import('@/components/town/flower/TownFlower.vue'))
const TownHost = defineAsyncComponent(() => import('@/components/town/host/TownHost.vue'))
const TownExhibit = defineAsyncComponent(() => import('@/components/town/exhibit/TownExhibit.vue'))
const TownGuide = defineAsyncComponent(() => import('@/components/town/guide/TownGuide.vue'))
const TownShift = defineAsyncComponent(() => import('@/components/town/shift/TownShift.vue'))
const TownPost = defineAsyncComponent(() => import('@/components/town/post/TownPost.vue'))
const TownWindow = defineAsyncComponent(() => import('@/components/town/window/TownWindow.vue'))
const TownAlbum = defineAsyncComponent(() => import('@/components/town/album/TownAlbum.vue'))
const TownHarvest = defineAsyncComponent(() => import('@/components/town/harvest/TownHarvest.vue'))
const FerryLights = defineAsyncComponent(() => import('@/components/town/lights/FerryLights.vue'))
const PondTrail = defineAsyncComponent(() => import('@/components/town/pond/PondTrail.vue'))
const TownWalk = defineAsyncComponent(() => import('@/components/town/walk/TownWalk.vue'))
const route = useRoute()
const router = useRouter()
const game = useTownStore()
const pond = useTownPond()
const now = useGameClock(game)
const town = computed(() => game.state)
const book = ref<HTMLElement>()
const quick = ref<{ refresh: () => Promise<void> | undefined }>()
const panel = computed(() => panelName(route.query.page))
const storyPages = ['harvest', 'album', 'window', 'post', 'shift', 'guide', 'host', 'exhibit', 'flower']
const walking = computed(() => panel.value === 'walk')
const fromWindow = computed(() => walking.value && route.query.from === 'window' && !!town.value?.window)
const fromExhibit = computed(() => walking.value && route.query.from === 'exhibit' && !!town.value?.exhibit)
const lastStop = ref<TownStop>()
const fromAlbum = ref(false)
watch(panel, page => {
  if (page === 'home' || (storyPages.includes(page) && page !== 'harvest')) fromAlbum.value = false
})
function visitChapter(page: TownPanel) {
  fromAlbum.value = page !== 'home'
  return open(page)
}
const walletLink = computed(() => {
  if (walking.value) return { path: '/garden', query: { from: 'town', back: 'walk', stop: lastStop.value } }
  return storyPages.includes(panel.value) ? '/garden?from=town&back=' + panel.value : '/garden?from=town'
})
const decorations = computed(() => panel.value === 'home' || panel.value === 'market')
const board = computed(() => panel.value === 'pond' ? pond : game)
const pondScene = ref<HTMLElement>()
const storyScene = ref<HTMLElement>()
const pondTab = ref<PondTab>('story')
const path = ref<ValleyRoute>('foot')
const bed = ref(0)
// 进仓库或商店时，完整农场会接管同一个 store。手记只留下地块编号和刚选的种子。
const seed = ref<CropId>()
watch(bed, plot => { if (!plot) seed.value = undefined }, { flush: 'sync' })
let plotLink: HTMLElement | undefined
const { room, enter, leave, follow, backLabel, standalone, resetVisit, chapter, onTables } = useTownVisits({
  panel, stop: lastStop, trail: path, openPlot, open,
})
const visited = ref(!room.value)
const visitPage = ref<InstanceType<typeof TownVisit>>()
defineExpose({ canRecoverOffline: computed(() => room.value ? !!visitPage.value?.canRecoverOffline
  : !!game.identity && (panel.value === 'guide' || panel.value === 'host' || panel.value === 'exhibit') && !!town.value?.[panel.value]) })
usePageSeo(() => ({ title: room.value ? destinations[room.value] + ' · 摸鱼小镇' : '摸鱼小镇', path: '/town', robots: 'noindex' }))

function openPlot(plot: number, source: HTMLElement) {
  if (panel.value !== 'home' || !town.value?.farm?.preview || game.stale) return false
  plotLink = source
  bed.value = plot
  void nextTick(() => {
    const target = book.value
    if (!target || !bed.value || room.value) return
    target.scrollTop = 0
    target.focus({ preventScroll: true })
    if (matchMedia('(max-width: 940px)').matches) target.scrollIntoView({ block: 'start' })
  })
  return true
}
function closePlot() {
  bed.value = 0
  if (plotLink?.isConnected) {
    plotLink.focus({ preventScroll: true })
    plotLink.scrollIntoView({ block: 'nearest' })
  }
  plotLink = undefined
}
watch([panel, () => town.value?.farm?.preview], ([page, preview]) => {
  if (page !== 'home' || !preview) { bed.value = 0; plotLink = undefined }
})
watch(town, (s, previous) => {
  if (!previous && s) path.value = townTrail(route.query.trail) || s.tune || s.mountain?.pages[0]?.route || 'foot'
})
watch(() => route.query.trail, value => {
  const trail = townTrail(value)
  if (trail) path.value = trail
})
// 只记录玩家实际选中的路线，不把初始化时的默认路线写回地址。
function chooseTrail(trail: ValleyRoute) {
  path.value = trail
  if (!room.value && route.query.trail !== trail && (panel.value === 'valley' || panel.value === 'book')) {
    void router.replace({ query: { ...route.query, trail }, hash: route.hash })
  }
}
function rememberStop(stop: TownStop) {
  lastStop.value = stop
  // 只在到站时更新，走路中刷新仍能回到上一站，浏览器后退也不会逐站回放。
  if (walking.value && !room.value && route.query.stop !== stop) {
    void router.replace({ query: { ...route.query, stop }, hash: route.hash })
  }
}
let refreshDue = false
watch(() => game.identity, () => {
  resetVisit()
  refreshDue = false
  bed.value = 0
  plotLink = undefined
  path.value = 'foot'
  pondTab.value = 'story'
  lastStop.value = undefined
  fromAlbum.value = false
}, { flush: 'sync' })
async function open(page: TownPanel, initial: PondPage | 'tables' = 'story') {
  if (game.confirming || pond.confirming) return
  pondTab.value = initial === 'tables' || initial === 'lights' ? 'story' : initial
  const tables = page === 'harvest' && initial === 'tables'
  const pondPage = page === 'pond' ? pondChapter(initial) : undefined
  if (page !== panel.value || pondPage !== chapter.value
    || (page === 'harvest' && tables !== onTables.value)) {
    const query = page === 'home' ? {} : page === 'walk' && (panel.value === 'window' || panel.value === 'exhibit')
      ? { page, from: panel.value, stop: lastStop.value ?? 'home' } : page === 'walk' ? { page, stop: lastStop.value }
      : pondPage || tables ? { page, tab: initial }
      : page === 'book' || page === 'valley' ? { page, trail: path.value } : { page }
    await router.replace({ path: '/town', query })
  }
  await nextTick()
  if (page === 'walk') return
  if (page === 'pond' || storyPages.includes(page)) {
    const scene = page === 'pond' ? pondScene.value : storyScene.value
    scene?.focus({ preventScroll: true })
    scene?.scrollIntoView({ block: matchMedia('(max-width: 940px)').matches ? 'start' : 'nearest' })
    return
  }
  if (!game.state && townRead) {
    await townRead
    await nextTick()
  }
  if (page !== panel.value) return
  const target = book.value
  if (!target) return
  target.scrollTop = 0
  target.focus({ preventScroll: true })
  if (matchMedia('(max-width: 940px)').matches) {
    if (page === 'home') target.parentElement?.scrollIntoView({ block: 'start' })
    else target.scrollIntoView({ block: 'start' })
  }
}
// 直达第二章只读池塘。小院和夜市先显示原有内容，再读可选的船与祝福灯。
let townRead: Promise<void> | undefined
let visit = 0
async function show(page: TownPanel, previous?: TownPanel) {
  const current = ++visit
  if (page === 'pond') {
    if (!pond.loading) void pond.enter()
    return
  }
  if (!decorations.value) pond.leave()
  townRead ??= game.enter()
  await townRead
  if (current === visit && decorations.value && previous !== 'pond' && !pond.loading) void pond.enter()
}
async function refresh() {
  const current = visit
  await Promise.all([board.value.reload(), quick.value?.refresh()])
  if (current === visit && decorations.value && !pond.loading && !pond.busy) await pond.reload()
}
// 只观察已加载玩法的写入，不为监听而创建六个 store。离开后才完成的写入也要更新小镇。
const pinia = getActivePinia()!
const games = Object.keys(destinations)
const writing = computed(() => games.find(id => pinia.state.value[id]?.busy))
watch([writing, room, () => game.busy, () => game.confirming], ([busy, current, saving, confirming], [writer, leaving]) => {
  if (!townRead || !game.identity) { refreshDue = false; return }
  // 青竹谷自身的快捷游历会主动重读小镇。
  if (leaving || (writer && !busy && !(writer === 'cultivation' && panel.value === 'valley'))) refreshDue = true
  if (refreshDue && !busy && !current && !saving && !confirming) {
    refreshDue = false
    townRead = game.reload()
  }
})
// 走小路不会占活动位。回到渡口或重新出发时也要核对家园的最新状态。
watch([panel, room, chapter], ([page, current], [previous]) => {
  if (current) return
  visited.value = true
  if (page !== previous || !townRead || page === 'pond') void show(page, previous)
})
onMounted(() => { if (!room.value) void show(panel.value) })
onBeforeUnmount(() => {
  ++visit
  pond.leave()
  game.leave()
})
</script>

<template>
  <section v-if="room" ref="bar" class="town-visiting" tabindex="-1" :aria-label="destinations[room]" @error.capture="recoverTownImage">
    <TownVisit ref="visitPage" :key="game.identity" :room="room" :back-label="backLabel" :standalone="standalone"
      @back="leave" @enter="enter" @follow="follow" />
  </section>
  <main v-if="visited" v-show="!room" ref="home" class="town-play town-home" :style="townBackdrops" tabindex="-1"
    :inert="!!room" @click.capture="follow" @error.capture="recoverTownImage">
    <nav class="town-path" aria-label="小镇导航">
      <RouterLink to="/games" class="town-return" aria-label="游戏大厅"><PetIcon name="chevron" /><span>游戏大厅</span></RouterLink>
      <button v-if="fromWindow" type="button" class="town-walk-link" @click="open('window')">
        <PetIcon name="home" />回小展
      </button>
      <button v-else-if="fromExhibit" type="button" class="town-walk-link" @click="open('exhibit')">
        <PetIcon name="course" />回三年小展
      </button>
      <button v-else-if="fromAlbum" type="button" class="town-walk-link" @click="open('album')">
        <PetIcon name="course" />回画册
      </button>
      <button v-else type="button" class="town-walk-link" @click="open(walking ? 'home' : 'walk')">
        <PetIcon :name="walking ? 'home' : 'outing'" />{{ walking ? '回小院' : lastStop ? '继续逛' : '逛小镇' }}
      </button>
      <RouterLink :to="walletLink" class="town-purse">
        <PetIcon name="coin" /><span>{{ town?.balance == null ? '游园钱包' : town.balance.toLocaleString('zh-CN') + ' 游园币' }}</span>
      </RouterLink>
      <button type="button" class="town-reload" aria-label="刷新" :disabled="board.loading || board.busy || board.confirming || (decorations && pond.loading)"
        @click="refresh"><PetIcon name="refresh" /><span>刷新</span></button>
    </nav>
    <section v-if="panel === 'pond'" ref="pondScene" aria-label="池塘来信" class="town-pond" tabindex="-1">
      <FerryLights v-if="chapter === 'lights'" :key="pond.identity" :paused="!!room"
        @back="open('pond', 'ferry')" @home="open('home')" />
      <PondTrail v-else-if="chapter === 'trail'" :key="pond.identity" :paused="!!room"
        @back="open('pond')" @home="open('home')" />
      <TownPond v-else :key="pond.identity" :initial="chapter === 'ferry' ? 'ferry' : pondTab" @home="open('home')"
        @trail="open('pond', 'trail')" @lights="open('pond', 'lights')" />
    </section>
    <TownWalk v-else-if="town && walking" :key="game.identity" :paused="!!room" @farm="enter('farm')"
      :initial="townStop(route.query.stop)" :from-window="fromWindow" :from-exhibit="fromExhibit" :state="town" :now="now" @open="open" @remember="rememberStop" />
    <section v-else-if="town && storyPages.includes(panel)" ref="storyScene" class="town-story" :class="{ 'town-harvest': panel === 'harvest' }"
      tabindex="-1" :aria-label="panels[panel]">
      <TownFlower v-if="panel === 'flower' && town.fair" :key="game.identity" :state="town" :fair="town.fair" :paused="!!room" @open="open" />
      <TownExhibit v-else-if="panel === 'exhibit' && town.exhibit" :key="game.identity" :state="town"
        :exhibit="town.exhibit" :paused="!!room" @open="open" />
      <TownHost v-else-if="panel === 'host' && town.host" :key="game.identity" :state="town"
        :host="town.host" :paused="!!room" @open="open" />
      <TownGuide v-else-if="panel === 'guide' && town.guide" :key="game.identity" :state="town" :guide="town.guide"
        :paused="!!room" :now="now" @open="open" />
      <TownShift v-else-if="panel === 'shift' && town.shift" :key="game.identity" :state="town"
        :shift="town.shift" :paused="!!room" @open="open" />
      <TownPost v-else-if="panel === 'post' && town.post" :key="game.identity" :state="town"
        :post="town.post" :paused="!!room" @open="open" />
      <TownWindow v-else-if="panel === 'window' && town.window" :key="game.identity" :state="town"
        :exhibition="town.window" :paused="!!room" @open="open" />
      <TownAlbum v-else-if="panel === 'album' && town.album !== undefined" :key="game.identity"
        :state="town" :saved="town.album" @open="visitChapter" />
      <TownHarvest v-else-if="panel === 'harvest' && town.harvest" :key="game.identity" :state="town"
        :market="town.harvest" :tables="onTables" :now="now" @open="open" />
      <div v-else class="town-col town-empty">
        <GameStatus :game="game" />
        <p>当前版本还没开放{{ panels[panel] }}。</p>
        <button type="button" class="town-secondary" @click="open('home')">回小院</button>
      </div>
    </section>
    <template v-else-if="town">
      <div :key="game.identity" class="town-board" :aria-busy="game.loading || game.busy">
        <TownYard :paused="!!room" :bed="bed" :state="town" :now="now" :panel="panel" :path="path" @open="open" />
        <aside class="town-book" :class="{ detail: panel !== 'home' || bed }" ref="book" tabindex="-1" :aria-label="bed ? '菜畦手记' : panels[panel]">
          <div class="town-row town-book-title">
            <strong class="town-inline"><PetIcon :name="bed ? 'growth' : 'course'" />{{ bed ? '菜畦手记' : '小院手记' }}</strong>
            <button v-if="bed" type="button" class="town-inline" @click="closePlot"><PetIcon name="close" />收起</button>
            <button v-else-if="panel !== 'home'" type="button" class="town-inline" @click="open('home')"><PetIcon name="home" />回小院</button>
            <button v-else type="button" class="town-inline" @click="open('pet')"><PetIcon name="pet" />我的伙伴</button>
          </div>
          <GameStatus :key="panel" :game="game" />
          <RouterLink v-if="game.crossPending && !bed" class="town-link" to="/farm?from=town">请先去农场核对上次的操作</RouterLink>
          <template v-if="bed">
            <TownSection v-if="!room" :load="loadPlot" label="菜畦手记" compact v-slot="{ content }">
              <component :is="content" ref="quick" v-model:bed="bed" v-model:seed="seed" @enter="(tab: FarmTab) => enter('farm', { tab, plot: tab === 'trial' || tab === 'nursery' ? String(bed) : null })" />
            </TownSection>
          </template>
          <button v-if="town.fair?.active && !bed && panel !== 'home'" type="button" class="town-link" @click="open('flower')">回花市继续筹备</button>
          <TownDiary v-if="!bed && panel === 'home'" :state="town" :now="now" :path="path" @open="open" />
          <TownValley v-else-if="panel === 'valley'" :paused="!!room" :path="path" @update:path="chooseTrail" :state="town" :now="now" @open="open" />
          <TownMarket v-else-if="panel === 'market'" :state="town" @open="open" />
          <TownDelivery v-else-if="panel === 'delivery'" :state="town" :now="now" @post="open('post')" />
          <TownPet v-else-if="panel === 'pet'" ref="quick" :paused="!!room" :state="town" :now="now" />
          <TownCollection v-else-if="!bed" :state="town" :path="path" @update:path="chooseTrail" @open="open" />
        </aside>
      </div>
      <nav class="town-outings" aria-label="镇上近况">
        <RouterLink to="/farm?from=town"><PetIcon name="growth" /><span>溪畔农场</span><small>{{ farmNote(town.farm, now) }}</small></RouterLink>
        <RouterLink to="/pets?from=town"><PetIcon name="pet" /><span>宠物家园</span><small>{{ petNote(town.pet, now) }}</small></RouterLink>
        <RouterLink to="/cultivation?from=town"><PetIcon name="journey" /><span>灵宠修仙</span><small>{{ town.mountain ? '回洞府' : '初入仙途' }}</small></RouterLink>
        <button v-if="town.delivery" type="button" @click="open('delivery')"><PetIcon name="outing" /><span>溪畔驿站</span><small>{{ tripNote(town, now) }}</small></button>
        <RouterLink v-else to="/parking?from=town"><PetIcon name="outing" /><span>车库</span><small>{{ town.parking?.parkedUntil ? tripNote(town, now) : town.parking?.name || '去选辆车' }}</small></RouterLink>
        <RouterLink to="/partners?from=town"><PetIcon name="shop" /><span>搭子街</span><small>{{ town.market.joined ? '经营 ' + town.market.partners + ' 位搭子' : '去搭子社看看' }}</small></RouterLink>
      </nav>
    </template>
    <GameStatus v-else-if="game.error || game.pending" :game="game" />
    <p v-else class="town-empty" role="status">{{ walking ? '正在铺开地图…' : '正在打开小院…' }}</p>
  </main>
</template>

<style scoped>
.town-visiting, .town-home { outline: none; }
.town-visiting {
  --town-nav-offset: calc(var(--fp-nav-h, 64px) + 60px);
  scroll-margin-top: calc(var(--fp-nav-h, 64px) + var(--fp-page-top));
}
.town-story { scroll-margin-top: calc(var(--fp-nav-h, 64px) + 6px); outline: none; }
.town-path .town-walk-link {
  color: var(--town-green); background: var(--town-tint); gap: 6px; border-radius: 10px;
  padding: 5px 13px; margin-left: 10px; font-weight: 700; flex: none;
}
.town-path .town-walk-link:hover { box-shadow: inset 0 0 0 1px currentColor; }
.town-path .town-purse { min-width: 0; }
.town-path .town-purse span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 520px) {
  .town-path .town-walk-link { padding: 5px 8px; margin-left: 0; gap: 4px; }
  .town-path .town-reload span { display: none; }
  .town-path .town-purse { margin-right: 0; gap: 3px; }
  .town-path .town-reload { justify-content: center; width: 32px; }
}
@media (max-width: 390px) {
  .town-path .town-return span { display: none; }
  .town-path .town-return { min-width: 30px; }
}
/* 餐车和菜单在手机横屏并排显示，导航放到较矮的画面上方。 */
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .town-home:has(> .town-harvest) {
    --cart-width: clamp(240px, 150svh - 1.5 * var(--fp-nav-h, 88px) - 84px, 100% - 288px);
    position: relative; max-width: calc(150svh + 238px); margin-top: -10px;
  }
  .town-path:has(+ .town-harvest) {
    position: absolute; width: var(--cart-width); padding: 1px 9px 0; z-index: 1; top: 0; left: 0;
    gap: 3px; font-size: 12px; color: var(--town-muted);
  }
  .town-path:has(+ .town-harvest) :is(.town-return, .town-reload) { justify-content: center; width: 28px; }
  .town-path:has(+ .town-harvest) :is(.town-return, .town-reload) span { display: none; }
  .town-path:has(+ .town-harvest) .town-walk-link { padding: 2px 6px; gap: 4px; margin-left: 0; min-height: 30px; }
  .town-path:has(+ .town-harvest) .town-purse { margin-right: 0; gap: 3px; }
}
/* 手机横放时把小镇导航放在地图右侧，留出走路和盖章的位置。 */
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .town-home:has(> .walk-board) {
    --walk-width: clamp(274px, 150svh - 230px, 100% - 252px);
    position: relative; max-width: calc(150svh + 160px);
  }
  .town-path:has(+ .walk-board) {
    position: absolute; z-index: 1; top: 4px; left: calc(var(--walk-width) + 10px); right: 10px;
    gap: 4px; font-size: 12px; padding-bottom: 4px; border-bottom: 1px solid var(--town-line);
  }
  .town-path :is(.town-return, .town-reload) { width: 30px; justify-content: center; }
  .town-path :is(.town-return, .town-reload) span { display: none; }
  .town-path .town-walk-link { padding: 4px 6px; margin-left: 0; gap: 4px; }
  .town-path .town-purse { margin-right: 0; gap: 3px; }
}
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 350px) {
  .town-home:has(> .walk-board) { margin-top: -14px; }
}
</style>
