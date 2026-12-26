<script setup lang="ts">
import { gardenBackdrops } from '@/components/town/backdrops'
import TownReturn from '@/components/town/TownReturn.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { GardenTab } from '@/api/v3-garden'
import PetIcon from '@/components/pets/PetIcon.vue'
import { usePageSeo } from '@/composables/usePageSeo'
import { coins, provideGardenAction } from '@/components/garden/WalletActions'
import GardenPanorama from '@/components/garden/GardenPanorama.vue'
import WalletPanel from '@/components/garden/WalletPanel.vue'
import CommissionPanel from '@/components/garden/CommissionPanel.vue'
import MarketPanel from '@/components/garden/MarketPanel.vue'
import EnvelopePanel from '@/components/garden/EnvelopePanel.vue'
import SectPanel from '@/components/garden/SectPanel.vue'
import GaragePanel from '@/components/garden/GaragePanel.vue'
import '@/components/garden/wallet.css'

const props = defineProps<{ inTown?: boolean }>()
const route = useRoute(), router = useRouter()
const tabs = [
  { key: 'wallet', label: '收支中心', icon: 'coin' },
  { key: 'commission', label: '委托大厅', icon: 'work' },
  { key: 'market', label: '游园集市', icon: 'shop' },
  { key: 'envelope', label: '游园红包', icon: 'gift' },
  { key: 'sect', label: '宗门建设', icon: 'home' },
  { key: 'garage', label: '豪华车库', icon: 'collection' },
] as const
const current = computed(() => tabs.find(t => t.key === route.query.tab) ?? tabs[0])
const tab = computed<GardenTab>(() => current.value.key)
const page = computed(() => {
  const raw = props.inTown ? route.query.ledgerPage : route.query.page
  return ['wallet','commission','market'].includes(tab.value) && typeof raw === 'string'
    && /^[1-9]\d{0,5}$/.test(raw) && Number(raw) <= 100000 ? Number(raw) : 1
})
const selected = computed(() => {
  const raw = route.query.id
  if (tab.value !== 'envelope' || raw === undefined) return ''
  return typeof raw === 'string' && /^[a-f0-9]{32}$/.test(raw) ? raw : null
})
if (!props.inTown) usePageSeo(() => ({ title: current.value.label + ' · 游园币', path: '/garden', robots: 'noindex' }))
const pageRoot = ref<HTMLElement>()
const notice = ref(''), status = ref<HTMLElement>()
const { store, confirming } = provideGardenAction(report)
const today = computed(() => store.wallet?.days.at(-1))
const disabled = computed(() => confirming.value || store.busy || store.loading || !!store.pending)
const ready = ref(false)
const formShortcut = computed(() => {
  if (tab.value === 'commission' && store.commission?.hasPet) return '去发布委托'
  if (tab.value === 'market' && store.market?.hasPet) return '去出售材料'
  if (tab.value === 'envelope' && store.envelope && !selected.value) return '去发红包'
  return ''
})
const actionNames: Record<string, string> = {
  'wallet-claim': '领取每周奖励', 'commission-post': '发布委托', 'commission-accept': '接取委托',
  'commission-deliver': '交付委托', 'commission-cancel': '取消委托', 'market-post': '上架材料',
  'market-buy': '购买材料', 'market-cancel': '下架材料', 'envelope-send': '发出红包',
  'envelope-claim': '领取红包', 'envelope-refund': '退回红包余额', 'sect-donate': '宗门捐献', 'garage-buy': '车库购买',
  'garage-equip': '调整车库装配',
}
function navigate(query: { tab: GardenTab; id?: string; page?: number }) {
  if (props.inTown) return router.replace({ path: '/town', query: {
    ...route.query, tab: query.tab, id: query.id, ledgerPage: query.page,
  } })
  return router.push({ path: '/garden', query })
}
function report(message: string, packetId?: string) {
  notice.value = message
  if (!packetId) return
  const owner = store.identity, before = route.fullPath
  function fallback() {
    if (ready.value && owner === store.identity && before === route.fullPath)
      notice.value = '红包已发出，详情打开失败。请到「我的红包」查看，无需重发。'
  }
  void navigate({ tab: 'envelope', id: packetId })
    .then(failure => { if (failure) fallback() }).catch(fallback)
}
async function recover() {
  if (!store.pending || store.busy || store.loading || confirming.value) return
  const owner = store.identity
  const before = route.fullPath
  const res = await store.recover()
  if (res && owner === store.identity && before === route.fullPath && ready.value)
    report('原操作已确认', res.action === 'envelope-send' ? res.id : undefined)
}
async function load(paging = false) {
  notice.value = ''
  if (!ready.value || !store.identity) return
  if (selected.value === null) return store.leave()
  const owner = store.identity, before = route.fullPath
  await store.load(tab.value, page.value, selected.value)
  if (paging) {
    await nextTick()
    if (ready.value && owner === store.identity && before === route.fullPath)
      pageRoot.value?.querySelector(tab.value === 'wallet' ? '#garden-ledger' : '#garden-orders')?.scrollIntoView()
  }
}
function changePage(p: number) {
  if (!disabled.value && p > 0) void navigate({ tab: tab.value, page: p === 1 ? undefined : p })
}
function goToForm() {
  const form = pageRoot.value?.querySelector('.gp-form')
  form?.scrollIntoView()
  form?.querySelector('select')?.focus({ preventScroll: true })
}
watch([tab, page, selected, () => store.identity], ([t, p, , owner], [oldTab, oldPage, , oldOwner]) =>
  load(t === oldTab && p !== oldPage && owner === oldOwner))
watch(() => store.busy, busy => { if (busy) notice.value = '' })
watch([notice, () => store.error, () => store.pending && !store.busy], async () => {
  await nextTick()
  if (status.value && status.value.getBoundingClientRect().top < 65) status.value.scrollIntoView({ block: 'start' })
})
onMounted(() => { ready.value = true; load() })
onBeforeUnmount(() => { ready.value = false; store.leave() })
</script>

<template>
  <main ref="pageRoot" class="garden-page fp-page fp-page--wide fp-ui" :style="gardenBackdrops">
    <header class="gp-mast">
      <GardenPanorama scene="garden" />
      <div class="gp-heading">
        <template v-if="!inTown">
          <RouterLink to="/games">鱼游</RouterLink>
          <PetIcon name="chevron" />
          <TownReturn />
          <PetIcon name="chevron" />
        </template>
        <h1>游园币</h1>
        <button type="button" :disabled="store.loading || store.busy || confirming || selected === null" @click="load()">
          <PetIcon name="refresh" />刷新
        </button>
      </div>
      <div class="gp-numbers">
        <div><small>当前余额</small><strong>{{ store.wallet ? coins(store.wallet.balance) : '—' }}</strong></div>
        <div><small>今日收入</small><b>{{ today ? '+' + coins(today.income) : '—' }}</b></div>
        <div><small>今日支出</small><b>{{ today ? '−' + coins(today.expense) : '—' }}</b></div>
      </div>
    </header>
    <nav class="gp-nav" aria-label="游园币栏目">
      <RouterLink v-for="item in tabs" :key="item.key" :to="{ path: '/garden', query: item.key === 'wallet' ? {} : { tab: item.key } }"
        :aria-current="tab === item.key ? 'page' : 'false'">
        <PetIcon :name="item.icon" />{{ item.label }}
      </RouterLink>
    </nav>
    <div v-if="store.pending || store.error || notice" ref="status" class="gp-feedback fp-card">
      <div>
        <p v-if="store.pending" role="status">{{ actionNames[store.pending.action] || '游园操作' }}{{ store.busy ? '处理中…' : '结果待确认。请勿重新下单。' }}</p>
        <p v-else-if="notice" role="status">{{ notice }}</p>
        <p v-if="store.error" role="alert">{{ store.error }}</p>
      </div>
      <button v-if="store.pending && !store.busy" type="button" class="fp-control" :disabled="store.loading || confirming" @click="recover">核对原操作</button>
      <button v-else-if="store.error && !store.pending" type="button" class="fp-control" :disabled="disabled" @click="load()">重新读取</button>
    </div>
    <div v-if="selected === null" class="fp-card" role="alert">
      红包链接无效。<RouterLink to="/garden?tab=envelope">查看我的红包</RouterLink>
    </div>
    <p v-else-if="!ready || !store.identity || store.loading" class="gp-empty fp-card" role="status">正在读取{{ current.label }}…</p>
    <template v-else>
      <button v-if="formShortcut" class="gp-shortcut fp-control" type="button" @click="goToForm">{{ formShortcut }} ↓</button>
      <WalletPanel v-if="tab === 'wallet' && store.wallet" @page="changePage" />
      <CommissionPanel v-else-if="tab === 'commission' && store.commission" @page="changePage" />
      <MarketPanel v-else-if="tab === 'market' && store.market" @page="changePage" />
      <EnvelopePanel v-else-if="tab === 'envelope' && store.envelope" :selected="selected" />
      <SectPanel v-else-if="tab === 'sect' && store.sect" />
    </template>
    <!-- 重读时隐藏车库数据，但保留本账号刚解锁的试装选择，便于直接装配。 -->
    <GaragePanel v-if="ready && store.identity && tab === 'garage'" :key="store.identity" />
  </main>
</template>
