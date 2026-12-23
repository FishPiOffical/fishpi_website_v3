<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import GardenGameHeader from '@/components/garden/GardenGameHeader.vue'
import { petSpeciesChoices } from '@/components/pets/species'
import { petBattlePoster, petPortrait } from '@/components/pets/animations'
import { mountAssets } from '@/utils/mounts'
import PetIcon from '@/components/pets/PetIcon.vue'
import FpDialog from '@/components/FpDialog.vue'
import ParkingPaintStudio from '@/components/ParkingPaintStudio.vue'
import ShowcaseLink from '@/components/garden/ShowcaseLink.vue'
import ParkingCarImage from '@/components/ParkingCarImage.vue'
import { parkingPaintSwatch } from '@/utils/parkingPaint'
import { usePageSeo } from '@/composables/usePageSeo'
import { useGeetest4 } from '@/composables/useGeetest4'
import { useAuthStore } from '@/stores/auth'
import { useParkingStore } from '@/stores/parking'
import { getAuthContextVersion } from '@/api/http'
import type { ParkingCar, ParkingSession } from '@/api/v3-parking'

const props = defineProps<{ inTown?: boolean }>()
if (!props.inTown) usePageSeo(() => ({ title: '抢车位', path: '/parking', robots: 'noindex' }))
const game = useParkingStore(), auth = useAuthStore()
const route = useRoute()
const note = ref('')
const passengerId = ref('')
const availablePet = computed(() => game.state?.availablePet)
const speciesName = (id: string) => petSpeciesChoices.find(pet => pet.id === id)?.name
watch(() => availablePet.value?.id, () => { passengerId.value = '' })
function fallbackPortrait(event: Event, species: string) {
  const img = event.currentTarget as HTMLImageElement
  const fallback = petBattlePoster(species)
  if (fallback && img.getAttribute('src') !== fallback) img.src = fallback
}
function park(hostId: string) {
  if (locked.value || !activeCar.value || game.state?.driving) return
  const petId = passengerId.value
  void game.submit({ action: 'park', car: activeCar.value, hostId, ...(note.value ? { note: note.value } : {}),
    ...(petId && petId === availablePet.value?.id ? { petId } : {}) })
}
const notes: Record<string, string> = { hello: '来串个门', thanks: '谢谢你的车位', coffee: '请你喝杯咖啡' }
const target = computed(() => typeof route.query.host === 'string' && /^[1-9][0-9]{0,18}$/.test(route.query.host) ? route.query.host : '')
const spaceHead = ref<HTMLElement | null>(null)
const showroomHead = ref<HTMLElement | null>(null)
const feedback = ref<HTMLElement | null>(null)
function jumpTo(head: HTMLElement | null) {
  head?.focus({ preventScroll: true })
  head?.scrollIntoView({ block: 'start' })
}
const emptySpaces = computed(() => {
  if (game.loading) return '正在读取车位…'
  if (target.value) return '这位鱼友尚未开放车位。'
  if (game.page > 1) return '本页暂时没有空车位，可以返回上一页。'
  return game.scope === 'following' ? '关注的鱼友暂时没有空车位。' : '目前没有空车位。'
})
function setScope(value: 'all' | 'following') {
  if (game.scope === value || game.busy || game.pending) return
  game.scope = value
  void game.load()
}
async function turnPage(page?: number) {
  const result = await (page === undefined ? game.retry() : game.changePage(page))
  if (!result) return
  await nextTick()
  const head = spaceHead.value
  if (head && head.getBoundingClientRect().top < parseFloat(getComputedStyle(head).scrollMarginTop)) {
    head.scrollIntoView({ block: 'start' })
  }
}
function mountArt(style: string) {
  return Object.hasOwn(mountAssets, style) ? mountAssets[style] : undefined
}
// 费率按本次停车快照计算，页面只预估。结算仍使用服务器回执与最新余额。
const hour = 3600000, duration = 8 * hour
const serverTime = computed(() => (game.state?.serverNow ?? 0) + Math.max(0, current.value - game.receivedAt))
function billing(session: ParkingSession) {
  const elapsed = Math.max(0, Math.min(duration, serverTime.value - session.startedAt))
  const remaining = Math.ceil((duration - elapsed) / 1000)
  return {
    ...session, elapsed, full: elapsed === duration,
    estimate: Math.max(session.earned, Math.floor(elapsed * session.rate / hour)),
    countdown: [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60]
      .map(n => String(n).padStart(2, '0')).join(':'),
  }
}
const bays = computed(() => (['driving', 'occupant'] as const).map(side => {
  const session = game.state?.[side]
  return { driving: side === 'driving', trip: session ? billing(session) : null }
}))
const historyClock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const expanded = ref(false)
const recent = computed(() => {
  const entries = game.state?.recent ?? []
  return expanded.value ? entries : entries.slice(0, 3)
})
const selected = ref(''), purchase = ref<ParkingCar | null>(null), captchaEl = ref<HTMLElement | null>(null)
const captcha = useGeetest4(captchaEl, proof => { void game.verification(proof) })
const current = ref(0), mounted = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
const activeCar = computed(() => game.state?.owned.includes(selected.value) ? selected.value : game.state?.owned[0] || '')
const activeRate = computed(() => game.state?.catalog.find(car => car.id === activeCar.value)?.rate)
const paintCarId = ref('')
const locked = computed(() => game.busy || !!game.pending || game.loading)
const carName = (id: string) => game.state?.catalog.find(c => c.id === id)?.name || id
const showroom = computed(() => {
  const state = game.state
  return state?.catalog.filter(car => state.owned.includes(car.id) || (car.enabled && (state.owned.length || car.starter))) ?? []
})
const paintCar = computed(() => showroom.value.find(car => car.id === paintCarId.value && hasPaints(car.id)))
const fleetFilter = ref<'全部车型' | '我的车' | '未入库'>('全部车型')
const fleet = computed(() => {
  const owned = game.state?.owned
  if (!owned?.length || fleetFilter.value === '全部车型') return showroom.value
  return showroom.value.filter(car => owned.includes(car.id) === (fleetFilter.value === '我的车'))
})
function hasPaints(car: string) {
  return game.state?.paintShop?.catalog.some(p => p.car === car && !!parkingPaintSwatch(car, p.paint))
}
function equippedPaint(car: string) {
  return game.state?.paintShop?.equipped.find(p => p.car === car)?.paint
}
function confirmPurchase() {
  const car = purchase.value
  purchase.value = null
  if (car && !locked.value) void game.submit({ action: 'buy', car: car.id, expectedPrice: car.price })
}
watch(() => game.challenge, async c => {
  captcha.destroy()
  if (c) { await nextTick(); if (game.challenge === c) await captcha.mount('float', c.captchaId) }
}, { flush: 'post' })
function refresh() {
  if (mounted.value && auth.accessToken && auth.account?.oId && !game.busy && !game.loading && !game.readError) void game.load()
}
watch([getAuthContextVersion, () => auth.account?.oId, () => !!auth.accessToken], () => {
  paintCarId.value = ''
  expanded.value = false; fleetFilter.value = '全部车型'
  passengerId.value = ''; selected.value = ''; note.value = ''; purchase.value = null; game.host = target.value; refresh()
})
watch(target, id => { game.host = id; game.scope = 'all'; if (mounted.value) void game.load() })
// 选中较远的车位或车型时，让结果和断线核对入口回到视野内。
watch(() => game.busy, busy => {
  if (busy || paintCar.value || (!game.message && !game.pending)) return
  const panel = feedback.value
  if (panel && panel.getBoundingClientRect().top < parseFloat(getComputedStyle(panel).scrollMarginTop)) {
    panel.scrollIntoView({ block: 'start' })
  }
}, { flush: 'post' })
watch(() => mounted.value && bays.value.some(bay => bay.trip && !bay.trip.full), active => {
  clearInterval(timer)
  if (active) timer = setInterval(() => { current.value = Date.now() }, 1000)
})
onMounted(() => {
  game.host = target.value; game.scope = 'all'
  mounted.value = true; current.value = Date.now(); refresh()
  window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => { clearInterval(timer); window.removeEventListener('focus', refresh) })
</script>

<template>
  <main class="parking fp-page fp-page--wide fp-ui garden-game">
    <GardenGameHeader game="parking" :in-town="inTown" :balance="game.state?.coins" :loading="game.loading" :disabled="locked" @refresh="game.load()" />
    <div v-if="game.message || game.pending" ref="feedback" class="notice game-panel">
      <p v-if="game.message" role="status">{{ game.message }}</p>
      <div v-if="game.pending && !game.busy" class="controls">
        <button v-if="game.needsProof" @click="game.verification()">完成安全验证</button>
        <button v-else @click="game.run()">{{ game.pending.input.action === 'paint-buy' ? '核对已购车漆' : '继续原操作' }}</button>
        <button v-if="game.needsProof" @click="game.cancelVerifiedFailure()">暂不停车</button>
      </div>
      <p v-else-if="game.pending" role="status">正在处理…</p>
    </div>
    <p v-if="game.readError && !game.state" role="alert">{{ game.readError }} <button @click="game.retry()">重新读取</button></p>
    <p v-else-if="!game.state" role="status">正在读取车库…</p>
    <template v-if="game.state">
      <section v-if="game.state.owned.length" class="lot">
        <article v-for="{ driving, trip } in bays" :key="driving ? 'driving' : 'occupant'" class="game-panel bay">
          <header class="bay-heading">
            <h2>{{ driving ? '我的车辆' : '我的车位' }}
              <span class="bay-status" :class="{ active: trip, full: trip?.full }">
                {{ trip ? trip.full ? '已满 8 小时' : driving ? '计费中' : '有车停放' : driving ? '已回库' : '空闲' }}
              </span>
            </h2>
            <button v-if="driving && hasPaints(trip?.car || activeCar)" class="text-action" type="button" aria-haspopup="dialog" @click="paintCarId = trip?.car || activeCar">换车漆</button>
            <button v-else-if="!driving" class="text-action" type="button" @click="jumpTo(showroomHead)">逛车行 ↓</button>
          </header>
          <div class="bay-body">
            <div class="bay-art" :class="{ vacant: !driving && !trip }">
              <ParkingCarImage v-if="trip" :car="trip.car" :paint="trip.paint" alt="" width="156" height="112" small />
              <ParkingCarImage v-else-if="driving" :car="activeCar" :paint="equippedPaint(activeCar)" alt="" width="156" height="112" small />
              <svg v-else viewBox="0 0 160 110" aria-hidden="true">
                <path fill="#aedccc" d="M0 83 160 36v74H0Z"/>
                <path fill="#67ad99" d="M0 82 160 35v6L0 88Z"/>
                <path fill="#61988c" d="m17 86 78-26 48 25-66 25H58Z"/>
                <path d="m73 109-49-23 70-23 46 22" fill="none" stroke="#f8ffed" stroke-width="3"/>
                <path d="m83 96 19-7m10-4 8-3" stroke="#f4d181" stroke-width="3" stroke-linecap="round"/>
                <path d="M45 42v29" stroke="#35685d" stroke-width="5" stroke-linecap="round"/>
                <rect x="28" y="19" width="34" height="35" rx="7" fill="#247865" stroke="#f4fffb" stroke-width="3"/>
                <path d="M41 45V28h6a5 5 0 0 1 0 10h-6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
                <path d="M114 49v13m21-24v17" stroke="#3e7662" stroke-width="4" stroke-linecap="round"/>
                <ellipse cx="135" cy="28" rx="13" ry="20" fill="#35856f"/>
                <ellipse cx="114" cy="37" rx="14" ry="20" fill="#6ab087"/>
                <path d="M115 49V36m0 7-5-4" fill="none" stroke="#328564" stroke-width="3" stroke-linecap="round"/>
              </svg>
            </div>
            <div class="bay-info">
              <template v-if="trip">
                <h3>{{ carName(trip.car) }}</h3>
                <p>{{ driving ? '停在 ' + trip.otherName + ' 的车位' : '车主 · ' + trip.otherName }}</p>
                <p class="forecast">{{ driving ? '预计收入' : '预计车主收入' }} <strong>{{ trip.estimate.toLocaleString() }}</strong> 游园币</p>
              </template>
              <template v-else-if="driving">
                <h3>{{ carName(activeCar) }}</h3>
                <p v-if="activeRate !== undefined">{{ activeRate }} 币 / 小时 · 最多 {{ (activeRate * 8).toLocaleString() }} 币</p>
                <button class="start" type="button" @click="jumpTo(spaceHead)">找车位 ↓</button>
              </template>
              <template v-else>
                <h3>等待鱼友来停</h3>
                <p>鱼友停好车后，你可以贴条清位，或放行至计费结束。收益归车主。</p>
              </template>
            </div>
          </div>
          <template v-if="trip">
            <div class="trip-details">
              <span v-if="trip.passengerSpecies && speciesName(trip.passengerSpecies)" class="passenger">
                <img :src="petPortrait(trip.passengerSpecies)" @error="fallbackPortrait($event, trip.passengerSpecies)" width="30" height="30" alt="">
                副驾 · {{ speciesName(trip.passengerSpecies) }}
              </span>
              <span v-if="mountArt(trip.mountStyle)" class="passenger">
                <img :src="mountArt(trip.mountStyle)" width="30" height="30" alt="">座驾外观
              </span>
              <span v-if="notes[trip.note]">便签 · {{ notes[trip.note] }}</span>
            </div>
            <div class="meter">
              <div><span>{{ trip.rate }} 币 / 小时</span>
                <b v-if="trip.full" role="status">{{ driving ? '收益已满，可收车' : '计费结束，可清位' }}</b>
                <span v-else>计费剩余 {{ trip.countdown }}</span>
              </div>
              <progress :value="trip.elapsed" :max="duration" :aria-label="driving ? '停车计费进度' : '访客计费进度'" />
            </div>
            <div class="trip-actions">
              <small v-if="trip.pardoned && !trip.full">已放行，计费期满后可清位。</small>
              <button v-if="!driving && !trip.pardoned && !trip.full" :disabled="locked" @click="game.submit({ action: 'pardon', sessionId: trip.id })">放你一马</button>
              <button class="start" :disabled="locked || (!driving && trip.pardoned && !trip.full)" @click="game.submit({ action: driving ? 'collect' : 'ticket', sessionId: trip.id })">{{ driving ? '收车结算' : '贴条清位' }}</button>
            </div>
          </template>
        </article>
      </section>
      <section v-if="target || (game.state.owned.length && !game.state.driving)" class="spaces game-panel">
        <div ref="spaceHead" class="space-head" tabindex="-1"><h2><PetIcon name="outing" />{{ target ? '鱼友停车场' : '邻居的空车位' }}</h2>
          <RouterLink v-if="target" to="/parking">全部车位</RouterLink>
          <div v-else class="filters"><button v-for="item in (['all','following'] as const)" :key="item" :disabled="game.busy || !!game.pending" :aria-pressed="game.scope === item" @click="setScope(item)">{{ item === 'all' ? '全部' : '我关注的' }}</button></div>
        </div>
        <p v-if="target && !activeCar">领取初始车后即可停车。</p>
        <p v-else-if="target && game.state.driving">先收回当前车辆，即可停入其他车位。</p>
        <div v-if="activeCar && !game.state.driving" class="trip-options">
          <label>选择车辆 <select v-model="selected" :disabled="locked"><option value="">{{ carName(game.state.owned[0]!) }}</option><option v-for="id in game.state.owned.slice(1)" :key="id" :value="id">{{ carName(id) }}</option></select></label>
          <label>随车便签 <select v-model="note" :disabled="locked"><option value="">不留便签</option><option v-for="(label, key) in notes" :key="key" :value="key">{{ label }}</option></select></label>
          <label v-if="availablePet && speciesName(availablePet.speciesId)" class="passenger-choice">
            <input v-model="passengerId" type="checkbox" :true-value="availablePet.id" false-value="" :disabled="locked">
            <img :src="petPortrait(availablePet.speciesId)" @error="fallbackPortrait($event, availablePet.speciesId)" width="28" height="28" alt="">
            带{{ speciesName(availablePet.speciesId) }}坐副驾
          </label>
        </div>
        <p v-if="activeCar && !game.state.driving" class="rule">按停放时长计费，最多 8 小时，收车或被贴条时到账。</p>
        <ul class="neighbors"><li v-for="space in game.state.spaces" :key="space.id"><span class="neighbor-name"><i aria-hidden="true">P</i>{{ space.name }}</span><button :disabled="locked || !space.free || !activeCar || !!game.state.driving" @click="park(space.id)">{{ space.free ? '停在这里' : '车位已占用' }}</button></li></ul>
        <p v-if="!game.state.spaces.length" role="status">{{ emptySpaces }}</p>
        <p v-if="game.readError" role="alert">{{ game.readError }} <button type="button" @click="turnPage()">重新读取</button></p>
        <nav v-if="!target && (game.page > 1 || game.state.next)" class="fp-pagination" aria-label="空车位分页" :aria-busy="game.loading">
          <button type="button" :disabled="locked || game.page === 1" @click="turnPage(game.page - 1)">上一页</button>
          <span aria-live="polite">第 {{ game.page }} 页</span>
          <button type="button" :disabled="locked || !game.state.next" @click="turnPage(game.page + 1)">下一页</button>
        </nav>
      </section>
      <section v-if="game.state.recent.length" class="history game-panel">
        <header class="bay-heading">
          <h2><PetIcon name="history" />最近结算</h2>
          <button v-if="game.state.recent.length > 3" class="text-action" type="button" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起' : '展开全部' }}</button>
        </header>
        <ol class="settlements"><li v-for="entry in recent" :key="entry.id">
          <span><b>{{ carName(entry.car) }}</b><small>{{ historyClock.format(entry.endedAt) }} · {{ entry.ending === 'ticket' ? '被贴条' : '主动收车' }}</small></span>
          <strong>+{{ entry.paid.toLocaleString() }} 游园币</strong>
        </li></ol>
      </section>
      <ShowcaseLink v-if="game.state.owned.length" section="garage" />
      <section class="showroom game-panel">
        <header ref="showroomHead" class="bay-heading" tabindex="-1">
          <h2><PetIcon name="shop" />{{ game.state.owned.length ? '游园车行' : '免费选一辆初始车' }}</h2>
          <div v-if="game.state.owned.length" class="filters">
            <button v-for="filter in (['全部车型', '我的车', '未入库'] as const)" :key="filter" type="button"
              :aria-pressed="filter === fleetFilter" @click="fleetFilter = filter">{{ filter }}</button>
          </div>
        </header>
        <p class="muted">按实际停放时间计费，每次最多 8 小时。收车或被贴条时，收益进入车主钱包。</p>
        <p v-if="!fleet.length" role="status">{{ fleetFilter === '未入库' && game.state.owned.length ? '在售车型均已入库。' : '暂无可选车辆。' }}</p>
        <div class="cars"><article v-for="car in fleet" :key="car.id">
          <ParkingCarImage :car="car.id" :paint="equippedPaint(car.id)" :alt="car.name" loading="lazy" width="320" height="188" />
          <div class="details"><h3>{{ car.name }}</h3><dl class="rates"><div><dt>每小时</dt><dd>{{ car.rate }} 币</dd></div><div><dt>单次最多</dt><dd>{{ car.rate * 8 }} 币</dd></div></dl>
            <div class="car-actions">
              <button v-if="!game.state.owned.length" :disabled="locked" @click="game.submit({ action: 'starter', car: car.id })">免费领取</button>
              <span v-else-if="game.state.owned.includes(car.id)" class="owned"><PetIcon name="check" />已入库</span>
              <button v-else :disabled="locked || game.state.coins < car.price" @click="purchase = car">{{ car.price.toLocaleString() }} 游园币购买</button>
              <button v-if="hasPaints(car.id)" type="button" aria-haspopup="dialog" @click="paintCarId = car.id">{{ game.state.owned.includes(car.id) ? '车库喷漆' : '免费试色' }}</button>
            </div>
            <small v-if="game.state.owned.length && !game.state.owned.includes(car.id) && game.state.coins < car.price">还差 {{ (car.price - game.state.coins).toLocaleString() }} 游园币</small>
          </div>
        </article></div>
      </section>
      <ParkingPaintStudio v-if="paintCar" :key="paintCar.id" :car="paintCar" :state="game.state" :locked="locked" :busy="game.busy"
        :pending-purchase="game.pending?.input.action === 'paint-buy'" :message="game.message"
        @close="paintCarId = ''" @submit="game.submit" @recover="game.run()" />
    </template>
    <FpDialog :open="!!purchase" title="确认购车" @close="purchase = null">
      <div v-if="purchase" class="purchase-summary">
        <ParkingCarImage :car="purchase.id" alt="" width="80" height="80" small />
        <div><strong>{{ purchase.name }}</strong><p>需支付 {{ purchase.price.toLocaleString() }} 游园币</p></div>
      </div>
      <template #footer>
        <div class="fp-ui trip-actions">
          <button type="button" class="fp-control" @click="purchase = null">取消</button>
          <button type="button" class="fp-control" data-tone="primary" :disabled="locked" @click="confirmPurchase">确认购买</button>
        </div>
      </template>
    </FpDialog>
    <FpDialog :open="!!game.challenge" title="停车验证" @close="game.challenge = null">
      <div ref="captchaEl" /><p v-if="captcha.error.value" role="alert">{{ captcha.error.value }}</p>
    </FpDialog>
  </main>
</template>

<style scoped src="./parking.css"></style>
