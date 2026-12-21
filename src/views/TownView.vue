<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { ValleyRoute } from '@/api/v3-town'
import { usePageSeo } from '@/composables/usePageSeo'
import { useGameClock } from '@/composables/useGameClock'
import { useTownStore } from '@/stores/town'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '@/components/town/GameStatus.vue'
import TownYard from '@/components/town/TownYard.vue'
import TownDiary from '@/components/town/TownDiary.vue'
import TownPet from '@/components/town/TownPet.vue'
import TownMarket from '@/components/town/TownMarket.vue'
import TownValley from '@/components/town/TownValley.vue'
import TownDelivery from '@/components/town/TownDelivery.vue'
import TownCollection from '@/components/town/TownCollection.vue'
import TownPond from '@/components/town/pond/TownPond.vue'
import type { PondTab } from '@/components/town/pond/pond'
import { farmNote, panelName, panels, petNote, townTrail, tripNote, type TownPanel } from '@/components/town/town'
import '@/components/town/scene.css'
import '@/components/town/town.css'

usePageSeo(() => ({ title: '摸鱼小镇', path: '/town', robots: 'noindex' }))
const route = useRoute()
const router = useRouter()
const game = useTownStore()
const pond = useTownPond()
const now = useGameClock(game)
const town = computed(() => game.state)
const book = ref<HTMLElement>()
const panel = computed(() => panelName(route.query.page))
const decorations = computed(() => panel.value === 'home' || panel.value === 'market')
const board = computed(() => panel.value === 'pond' ? pond : game)
const pondScene = ref<HTMLElement>()
const pondTab = ref<PondTab>('story')
const path = ref<ValleyRoute>('foot')
watch(town, (s, previous) => {
  if (!previous && s) path.value = townTrail(route.query.trail) || s.tune || s.mountain?.pages[0]?.route || 'foot'
})
watch(() => route.query.trail, value => {
  const trail = townTrail(value)
  if (trail) path.value = trail
})
watch(() => game.identity, () => {
  path.value = 'foot'
  pondTab.value = 'story'
}, { flush: 'sync' })
async function open(page: TownPanel, initial: PondTab = 'story') {
  if (game.confirming || pond.confirming) return
  pondTab.value = initial
  if (page !== panel.value) await router.replace({ path: '/town', query: page === 'home' ? {} : { page } })
  await nextTick()
  if (page === 'pond') {
    pondScene.value?.focus({ preventScroll: true })
    pondScene.value?.scrollIntoView({ block: matchMedia('(max-width: 940px)').matches ? 'start' : 'nearest' })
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
  await board.value.reload()
  if (current === visit && decorations.value && !pond.loading && !pond.busy) await pond.reload()
}
watch(panel, show)
onMounted(() => show(panel.value))
onBeforeUnmount(() => {
  ++visit
  pond.leave()
  game.leave()
})
</script>

<template>
  <main class="town-play town-home">
    <nav class="town-path" aria-label="小镇导航">
      <RouterLink to="/games" class="town-return"><PetIcon name="chevron" />游戏大厅</RouterLink>
      <RouterLink to="/garden?from=town" class="town-purse">
        <PetIcon name="coin" />{{ town?.balance == null ? '游园钱包' : town.balance.toLocaleString('zh-CN') + ' 游园币' }}
      </RouterLink>
      <button type="button" :disabled="board.loading || board.busy || board.confirming || (decorations && pond.loading)"
        @click="refresh"><PetIcon name="refresh" />刷新</button>
    </nav>
    <section v-if="panel === 'pond'" ref="pondScene" aria-label="池塘来信" class="town-pond" tabindex="-1">
      <TownPond :key="pond.identity" :initial="pondTab" @home="open('home')" />
    </section>
    <template v-else-if="town">
      <div :key="game.identity" class="town-board" :aria-busy="game.loading || game.busy">
        <TownYard :state="town" :now="now" :panel="panel" :path="path" @open="open" />
        <aside class="town-book" :class="{ detail: panel !== 'home' }" ref="book" tabindex="-1" :aria-label="panels[panel]">
          <div class="town-row town-book-title">
            <strong class="town-inline"><PetIcon name="course" />小院手记</strong>
            <button v-if="panel !== 'home'" type="button" class="town-inline" @click="open('home')"><PetIcon name="home" />回小院</button>
            <button v-else type="button" class="town-inline" @click="open('pet')"><PetIcon name="pet" />我的伙伴</button>
          </div>
          <GameStatus :game="game" />
          <RouterLink v-if="game.crossPending" class="town-link" to="/farm?from=town">请先去农场核对上次的操作</RouterLink>
          <TownDiary v-if="panel === 'home'" :state="town" :now="now" :path="path" @open="open" />
          <TownValley v-else-if="panel === 'valley'" v-model:path="path" :state="town" :now="now" @open="open" />
          <TownMarket v-else-if="panel === 'market'" :state="town" @open="open" />
          <TownDelivery v-else-if="panel === 'delivery'" :state="town" :now="now" />
          <TownPet v-else-if="panel === 'pet'" :state="town" :now="now" />
          <TownCollection v-else :state="town" v-model:path="path" @open="open" />
        </aside>
      </div>
      <nav class="town-outings" aria-label="镇上近况">
        <RouterLink to="/farm?from=town"><PetIcon name="growth" /><span>溪畔农场</span><small>{{ farmNote(town.farm, now) }}</small></RouterLink>
        <button type="button" @click="open('pet')"><PetIcon name="pet" /><span>宠物家园</span><small>{{ petNote(town.pet, now) }}</small></button>
        <RouterLink to="/cultivation?from=town"><PetIcon name="journey" /><span>灵宠修仙</span><small>{{ town.mountain ? '回洞府' : '初入仙途' }}</small></RouterLink>
        <button type="button" @click="open('delivery')"><PetIcon name="outing" /><span>车库与驿站</span><small>{{ tripNote(town, now) }}</small></button>
        <RouterLink to="/partners?from=town"><PetIcon name="shop" /><span>搭子街</span><small>{{ town.market.joined ? '经营 ' + town.market.partners + ' 位搭子' : '去搭子社看看' }}</small></RouterLink>
      </nav>
    </template>
    <GameStatus v-else-if="game.error || game.pending" :game="game" />
    <p v-else class="town-empty" role="status">正在打开小院…</p>
  </main>
</template>
