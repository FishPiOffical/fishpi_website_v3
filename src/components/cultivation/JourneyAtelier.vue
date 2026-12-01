<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CultivationAtelier, CultivationCatalog, CultivationInput, CultivationJourneyPage, CultivationPrint } from '@/api/v3-cultivation'
import { formatDateTime } from '@/utils/time'
import FramedJourneyArt from './FramedJourneyArt.vue'

const props = defineProps<{
  atelier: CultivationAtelier; catalog: CultivationCatalog; locked: boolean
  initialSource?: string; initialWork?: string
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; travel: [] }>()
type Shelf = '装裱画页' | '我的画册' | '待领同行画'
const shelves: Shelf[] = ['装裱画页', '我的画册', '待领同行画']
const shelf = ref<Shelf>('装裱画页'), sourceId = ref(''), workId = ref(''), giftId = ref('')
const frame = ref<CultivationPrint['frame']>('plain'), inscription = ref<CultivationPrint['inscription']>('story')
const signature = ref(true), edition = ref<'single'|'pair'>('single')
const pending = ref<Extract<CultivationInput, {action:'trip-print'|'trip-frame-buy'}>>()
const source = computed(() => props.atelier.sources.find(s => s.id === sourceId.value))
const album = computed(() => shelf.value === '待领同行画' ? props.atelier.gifts : props.atelier.works)
const work = computed(() => album.value.find(w => w.id === (shelf.value === '待领同行画' ? giftId.value : workId.value)))
const existing = computed(() => props.atelier.works.find(w => w.source === source.value?.id))
const matchingGift = computed(() => props.atelier.gifts.find(w => w.source === source.value?.id))
const price = computed(() => props.atelier.prices[edition.value])
const displayedWork = computed(() => shelf.value === '装裱画页' ? (existing.value ?? matchingGift.value) : work.value)
const page = computed(() => displayedWork.value?.page ?? (shelf.value === '装裱画页' ? source.value?.page : undefined))
const bambooLocked = computed(() => frame.value === 'bamboo' && !props.atelier.bamboo)
const claiming = ref('')
function pageName(p: CultivationJourneyPage) {
  const route = props.catalog.journey.routes.find(r => r.id === p.route)?.name || p.route
  const companion = [p.petName, p.vehicle?.name, p.travelers?.guestName].filter(Boolean).join('、')
  return [route, companion, p.completedAt ? formatDateTime(p.completedAt) : '时间未记录'].filter(Boolean).join(' · ')
}
function chooseWork(id: string) {
  shelf.value = '我的画册'
  workId.value = id
}
watch(() => [props.initialSource, props.initialWork] as const, ([initialSource, initialWork]) => {
  if (initialWork && props.atelier.works.some(w => w.id === initialWork)) chooseWork(initialWork)
  else {
    sourceId.value = initialSource ?? props.atelier.sources[0]?.id ?? ''
    shelf.value = '装裱画页'
  }
}, { immediate: true })
watch(() => props.atelier, a => {
  if (claiming.value && a.works.some(w => w.id === claiming.value) && !a.gifts.some(w => w.id === claiming.value)) {
    chooseWork(claiming.value)
    claiming.value = ''
  }
  if (!a.sources.some(s => s.id === sourceId.value)) sourceId.value = a.sources[0]?.id ?? ''
  if (!a.works.some(w => w.id === workId.value)) workId.value = a.works[0]?.id ?? ''
  if (!a.gifts.some(w => w.id === giftId.value)) giftId.value = a.gifts[0]?.id ?? ''
}, { immediate: true })
watch([sourceId, () => source.value?.pairEligible], () => { if (!source.value?.pairEligible) edition.value = 'single' }, { flush: 'sync' })
watch([shelf, sourceId, workId, giftId, frame, edition, inscription, signature, price, existing, matchingGift,
  () => props.atelier.prices.bamboo, () => props.atelier.bamboo, () => props.atelier.coins], () => { pending.value = undefined }, { flush: 'sync' })
function buyFrame() {
  if (!props.locked && !props.atelier.bamboo && props.atelier.coins >= props.atelier.prices.bamboo) {
    pending.value = { action: 'trip-frame-buy', price: props.atelier.prices.bamboo }
  }
}
function preparePrint() {
  if (props.locked || !source.value || existing.value || matchingGift.value || bambooLocked.value || props.atelier.coins < price.value) return
  pending.value = { action: 'trip-print', source: source.value.id, edition: edition.value, frame: frame.value, inscription: inscription.value, signature: signature.value, price: price.value }
}
function confirm() {
  if (!pending.value || props.locked || props.atelier.coins < pending.value.price) return
  const command = pending.value
  pending.value = undefined
  emit('command', command)
}
function claim(gift: CultivationPrint) {
  if (props.locked || !props.atelier.gifts.some(w => w.id === gift.id)) return
  shelf.value = '待领同行画'
  giftId.value = gift.id
  claiming.value = gift.id
  emit('command', { action: 'trip-print-claim', work: gift.id })
}
function restyle(next: CultivationPrint['frame']) {
  if (!work.value || props.locked || next === work.value.frame || (next === 'bamboo' && !props.atelier.bamboo)) return
  emit('command', { action: 'trip-print-style', work: work.value.id, frame: next })
}
</script>

<template>
  <section class="atelier" aria-label="山海装裱铺">
    <header class="atelier-head">
      <nav aria-label="装裱铺分区">
        <button v-for="tab in shelves" :key="tab" type="button" :aria-pressed="shelf === tab" @click="shelf = tab">{{ tab }}<template v-if="tab === '待领同行画' && atelier.gifts.length"> · {{ atelier.gifts.length }}</template></button>
      </nav>
      <span class="atelier-balance">游园币 <b>{{ atelier.coins.toLocaleString('zh-CN') }}</b></span>
    </header>
    <div v-if="page" class="atelier-bench">
      <FramedJourneyArt :catalog="catalog" :page="page" :frame="displayedWork?.frame ?? frame"
        :inscription="displayedWork?.inscription ?? inscription" :signature="displayedWork?.signature ?? signature" />
      <div class="atelier-options">
        <template v-if="shelf === '装裱画页' && source">
          <label>青竹谷旅程<select v-model="sourceId"><option v-for="s in atelier.sources" :key="s.id" :value="s.id">{{ pageName(s.page) }}</option></select></label>
          <template v-if="existing">
            <p>这段旅程已收入你的画册。</p>
            <button type="button" class="cult-primary" @click="chooseWork(existing.id)">查看作品</button>
          </template>
          <template v-else-if="matchingGift">
            <p>搭子已为这次同行装裱了一幅画。</p>
            <button type="button" class="cult-primary" :disabled="locked" @click="claim(matchingGift)">领取同行画</button>
          </template>
          <template v-else>
            <fieldset><legend>画框</legend><button type="button" :aria-pressed="frame === 'plain'" @click="frame = 'plain'">素木框</button>
              <button type="button" :aria-pressed="frame === 'bamboo'" @click="frame = 'bamboo'">青竹溪石框</button></fieldset>
            <fieldset><legend>题签</legend><button type="button" :aria-pressed="inscription === 'story'" @click="inscription = 'story'">旅途见闻</button>
              <button type="button" :aria-pressed="inscription === 'place'" @click="inscription = 'place'">仅留地名</button></fieldset>
            <label class="sign-check"><input v-model="signature" type="checkbox">题写落款</label>
            <fieldset><legend>份数</legend><button type="button" :aria-pressed="edition === 'single'" @click="edition = 'single'">单幅</button>
              <button v-if="source.pairEligible" type="button" :aria-pressed="edition === 'pair'" @click="edition = 'pair'">双份同行画</button></fieldset>
            <small v-if="edition === 'pair'">一幅自留，另一幅由当时同行的搭子在驿站领取。</small>
            <small v-else-if="source.pairEligible">这次若只做单幅，之后想做双份需再同游一次。</small>
            <button v-if="bambooLocked && !pending" class="cult-primary" type="button" :disabled="locked || atelier.coins < atelier.prices.bamboo" @click="buyFrame">解锁竹框 · {{ atelier.prices.bamboo.toLocaleString('zh-CN') }} 游园币</button>
            <button v-else-if="!pending" class="cult-primary" type="button" :disabled="locked || atelier.coins < price" @click="preparePrint">装裱{{ edition === 'pair' ? '双份' : '单幅' }} · {{ price }} 游园币</button>
            <small v-if="atelier.coins < (bambooLocked ? atelier.prices.bamboo : price)">游园币不足</small>
          </template>
        </template>
        <template v-else-if="work">
          <label v-if="shelf === '待领同行画'">待领画作<select v-model="giftId"><option v-for="g in album" :key="g.id" :value="g.id">{{ pageName(g.page) }}</option></select></label>
          <label v-else>已藏作品<select v-model="workId"><option v-for="w in album" :key="w.id" :value="w.id">{{ pageName(w.page) }}</option></select></label>
          <button v-if="shelf === '待领同行画'" type="button" class="cult-primary" :disabled="locked" @click="claim(work)">领取同行画</button>
          <template v-else>
            <fieldset><legend>作品换框</legend><button type="button" :disabled="locked" :aria-pressed="work.frame === 'plain'" @click="restyle('plain')">素木框</button>
              <button v-if="atelier.bamboo || work.frame === 'bamboo'" type="button" :disabled="locked || !atelier.bamboo" :aria-pressed="work.frame === 'bamboo'" @click="restyle('bamboo')">青竹溪石框</button>
              <button v-else type="button" :disabled="locked || atelier.coins < atelier.prices.bamboo" @click="buyFrame">解锁竹框 · {{ atelier.prices.bamboo.toLocaleString('zh-CN') }} 游园币</button></fieldset>
            <button type="button" class="cult-primary" :disabled="locked" @click="emit('command',{action:'trip-print-hang',work:atelier.mounted === work.id ? '' : work.id})">{{ atelier.mounted === work.id ? '从洞府收起' : '挂在洞府' }}</button>
          </template>
        </template>
        <div v-if="pending" class="atelier-confirm" role="group" aria-label="确认游园币消费">
          <strong>{{ pending.action === 'trip-frame-buy' ? '永久解锁青竹溪石框' : pending.edition === 'pair' ? '制作两幅同行画' : '制作这幅旅行画' }}</strong>
          <small v-if="pending.action === 'trip-frame-buy'">买框后可免费给青竹谷藏画换框，新作另付装裱费。</small>
          <div><button type="button" class="cult-primary" :disabled="locked" @click="confirm">确认支付 {{ pending.price.toLocaleString('zh-CN') }} 游园币</button>
            <button type="button" @click="pending = undefined">取消</button></div>
        </div>
      </div>
    </div>
    <div v-else class="atelier-empty">
      <p>{{ shelf === '待领同行画' ? '还没有搭子寄来的同行画。' : shelf === '我的画册' ? '画册里还没有装裱作品。' : '走完一次青竹谷旅行，就能用那次旅程制作画作。' }}</p>
      <button v-if="shelf === '装裱画页'" type="button" @click="emit('travel')">去青竹谷出游</button>
      <button v-else-if="shelf === '我的画册'" type="button" @click="shelf = '装裱画页'">去选画页</button>
    </div>
  </section>
</template>

<style scoped>
.atelier { container-type: inline-size; min-width: 0; }
.atelier-head, .atelier-head nav, .atelier-options fieldset, .atelier-confirm > div { display: flex; align-items: center; flex-wrap: wrap; gap: .3rem .45rem; }
.atelier-head { justify-content: space-between; padding-block-end: .48rem; border-block-end: 1px solid var(--cult-line); }
.atelier-head button { padding: .22rem .4rem; background: transparent; border-color: transparent; }
.atelier-head button[aria-pressed=true] { color: var(--cult-jade); border-block-end-color: var(--cult-gilt); border-radius: 0; font-weight: 650; }
.atelier-balance { font-size: .82rem; color: var(--cult-reading); }
.atelier-balance b { color: var(--cult-ink); font-variant-numeric: tabular-nums; }
.atelier-bench { display: grid; grid-template-columns: minmax(0,1.25fr) minmax(0,1fr); gap: clamp(.65rem,2cqi,1.35rem); margin-block-start: .68rem; align-items: start; }
.atelier-options { min-width: 0; display: grid; gap: .5rem; align-content: start; justify-items: start; }
.atelier-options label { width: 100%; margin: 0; color: var(--cult-reading); font-size: .9rem; }
.atelier-options select { width: 100%; }
.atelier-options fieldset { padding: 0; margin: 0; border: 0; }
.atelier-options legend { margin-block-end: .2rem; color: var(--cult-reading); font-size: .82rem; }
.atelier-options fieldset button { padding: .18rem .55rem; }
.atelier-options fieldset [aria-pressed=true] { background: var(--fp-primary-soft); color: var(--cult-jade); border-color: var(--cult-jade); }
.atelier-options .sign-check { display: flex; align-items: center; gap: .38rem; }
.atelier-options small { margin: 0; }
.atelier-confirm { display: grid; gap: .4rem; padding: .5rem; background: var(--cult-paper-deep); border-inline-start: 2px solid var(--cult-gilt); }
.atelier-empty { padding-block: .75rem; }
@container (max-width: 32rem) { .atelier-bench { grid-template-columns: minmax(0,1fr); } }
</style>
