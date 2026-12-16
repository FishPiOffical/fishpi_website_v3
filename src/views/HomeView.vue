<script setup lang="ts">
import { useChatFilterStore } from '@/stores/chatFilter'
import { useLoginLink } from '@/composables/useLoginLink'
import HomeArticleList from '@/components/home/HomeArticleList.vue'
import HomeCardSwitcher from '@/components/home/HomeCardSwitcher.vue'
import HomeContestCard from '@/components/home/HomeContestCard.vue'
import HomeSectionIcon from '@/components/home/HomeSectionIcon.vue'
import { useFunctionPreferencesStore } from '@/stores/functionPreferences'
import ImageLightbox from '@/components/ImageLightbox.vue'
import HomePreferenceRedirect from '@/components/home/HomePreferenceRedirect.vue'
import RecentMembers from '@/components/discovery/RecentMembers.vue'
import RankingBoard from '@/components/RankingBoard.vue'
import HomeReadStatus from '@/components/home/HomeReadStatus.vue'
import { consumeHomeRankingPayload, consumeHomeReadsPayload, consumeRepeaterPayload } from '@/seo/payload'
import { getAuthContextVersion, getHomeReadPause, resumeHomeReads } from '@/api/http'
import { useHomeRead, useHomeRecent } from '@/composables/useHomeRead'
import ChatPublicationRecovery from '@/components/chat/ChatPublicationRecovery.vue'
import { useV3ChatPublicationStore } from '@/stores/v3ChatPublication'
import BreezemoonPanel from '@/components/breezemoons/BreezemoonPanel.vue'
import { decodeEntities } from '@/utils/text'
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import type { TagItem } from '@/api/fishpi'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useHomeLayoutStore, type HomeRowView } from '@/stores/homeLayout'
import { useHomeDrag } from '@/home/useHomeDrag'
import DragGrip from '@/components/home/DragGrip.vue'
import PersonInfoCard from '@/components/sidebar/PersonInfoCard.vue'
import ClientDownloadCard from '@/components/sidebar/ClientDownloadCard.vue'
import CheckinPanel from '@/components/home/CheckinPanel.vue'
import HomeSideWidgets from '@/components/home/HomeSideWidgets.vue'
import HomeModuleDisclosure from '@/components/home/HomeModuleDisclosure.vue'
import HomeRepeaterStation from '@/components/home/HomeRepeaterStation.vue'
import { usePageSeo } from '@/composables/usePageSeo'
import { SITE_DEFAULT_DESC, SITE_NAME } from '@/seo/site'
import HomeChatPreview from '@/components/home/HomeChatPreview.vue'
import { imageThumbnail } from '@/utils/avatar'

const loginLink = useLoginLink()
const functionPreferences = useFunctionPreferencesStore()
const chatImagePreview = ref('')
const imagePreferencesMounted = ref(false)
onMounted(() => { imagePreferencesMounted.value = true })

const auth = useAuthStore(), chat = useChatStore(), publication = useV3ChatPublicationStore(), layout = useHomeLayoutStore()
const { accessToken, isLoggedIn } = storeToRefs(auth)
watch(() => JSON.stringify([getAuthContextVersion(), !!auth.accessToken, auth.account?.oId || '']), () => {
  chatImagePreview.value = ''
}, { flush: 'sync' })
const boot = consumeHomeReadsPayload()
const activeLongShelf = ref<'recent' | 'hot'>('recent')
const readPause = ref<ReturnType<typeof getHomeReadPause>>(null)
const recentModule = computed(() => {
  const names = layout.visibleRows.flatMap(row => row.cells).flatMap(cell => cell.modules.flatMap(mod => mod.slides?.map(m => m.id) ?? [mod.id]))
  if (names.includes('recentA')) return 'recentA'
  if (names.includes('recentB')) return 'recentB'
  return null
})
const { source: recentRead, count: newRecentCount, apply: showRecent } = useHomeRecent(
  boot.recent, boot.expires.recent, () => !!recentModule.value && !layout.editing && !readPause.value,
)
const hotRead = useHomeRead('hot', boot.hot, boot.expires.hot), tagsRead = useHomeRead('tags', boot.tags, boot.expires.tags)
const columnsRecentRead = useHomeRead('columnsRecent', boot.columnsRecent, boot.expires.columnsRecent), columnsHotRead = useHomeRead('columnsHot', boot.columnsHot, boot.expires.columnsHot, () => activeLongShelf.value === 'hot')
const homeReady = ref(false)
const YearbookInvite = defineAsyncComponent(() => import('@/components/yearbook/YearbookInvite.vue'))
// 预约前一天展示本地预告。跨零点和临时遮挡由邀请函自行处理。
const inviteOwner = computed(() => {
  if (!homeReady.value || !isLoggedIn.value || !auth.account?.oId) return
  if (Date.now() < Date.parse('2026-12-31T10:00:00+08:00')) return auth.account.oId
})
const retryTip = ref('')
const retryReady = ref(false)
let resumeTimer: ReturnType<typeof setTimeout> | undefined
let automaticRetry = true
function retryHomeReads(reconnected = false) {
  if (!readPause.value || !resumeHomeReads(reconnected)) return
  window.dispatchEvent(new Event('fp:retry-public'))
}
function syncReadPause() {
  clearTimeout(resumeTimer)
  const pause = getHomeReadPause()
  readPause.value = pause
  retryReady.value = false
  retryTip.value = ''
  if (!pause) return
  const remaining = pause.until - Date.now()
  const offline = window.navigator?.onLine === false
  if (offline) { retryTip.value = '等待网络恢复。'; return }
  if (remaining > 0) {
    const time = new Date(pause.until).toLocaleTimeString('zh-CN', { hour12: false })
    retryTip.value = time + (automaticRetry ? ' 后自动重试。' : ' 后可重试。')
    if (!document.hidden) resumeTimer = setTimeout(syncReadPause, Math.min(remaining, 2_147_483_647))
    return
  }
  if (!automaticRetry) { retryReady.value = true; return }
  if (document.hidden) return
  // 每次进首页只自动恢复一次。持续限流时等待用户重试，避免不断唤醒所有模块。
  automaticRetry = false
  retryHomeReads()
}
function networkRestored() {
  if (readPause.value && !readPause.value.rateLimited && automaticRetry && !document.hidden) {
    automaticRetry = false
    retryHomeReads(true)
  } else syncReadPause()
}
onMounted(() => {
  homeReady.value = true
  if (typeof window === 'undefined') return
  window.addEventListener('fp:home-reads-paused', syncReadPause)
  window.addEventListener('online', networkRestored)
  document.addEventListener?.('visibilitychange', syncReadPause)
  syncReadPause()
})
onUnmounted(() => {
  clearTimeout(resumeTimer)
  if (typeof window === 'undefined') return
  window.removeEventListener('fp:home-reads-paused', syncReadPause)
  window.removeEventListener('online', networkRestored)
  document.removeEventListener?.('visibilitychange', syncReadPause)
})
const compactHome = computed(() => layout.mode !== 'classic')
const left = computed(() => (recentRead.data || []).slice(0, 20))
const right = computed(() => recentModule.value === 'recentB' ? left.value : (recentRead.data || []).slice(20, 40))
const hot = computed(() => hotRead.data || []), tags = computed(() => tagsRead.data || [])
const repeaterItems = ref(consumeRepeaterPayload() || undefined)
const homeRanks = ref(consumeHomeRankingPayload())
let rankingSeedTimer: ReturnType<typeof setTimeout> | undefined
let repeaterSeedTimer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  // 恢复本机布局时社区模块可能重挂载，仍可沿用本次 SSR 的公开数据。
  if (repeaterItems.value) {
    repeaterSeedTimer = setTimeout(() => { repeaterItems.value = undefined }, Math.max(0, (boot.repeaterExpires ?? 0) - Date.now()))
  }
  // A saved layout may mount a ranking after hydration; keep its SSR seed until it ages out.
  if (homeRanks.value.checkin || homeRanks.value.online) {
    rankingSeedTimer = setTimeout(() => { homeRanks.value = { checkin: null, online: null, expires: undefined } }, 300_000)
  }
})
const chatDraft = ref(''), chatBusy = ref(false), chatMsg = ref('')
const onlineChatCnt = computed(() => chat.onlineTotal), discussing = computed(() => chat.discuss)
const hotMode = ref<'hot' | 'column'>('hot')
const hotState = computed(() => hotMode.value === 'hot' ? hotRead : columnsRecentRead)
const activeColumnsRead = computed(() => activeLongShelf.value === 'recent' ? columnsRecentRead : columnsHotRead)
const activeColumnsShelf = computed(() => activeColumnsRead.value.data || [])
const failedCovers = ref(new Set<string>())
watch(() => [columnsRecentRead.data, columnsHotRead.data], () => { failedCovers.value = new Set() })
const { editing } = storeToRefs(layout)
const { dragging, onDragStart, onDragEnd, onModuleOver, onGapOver, onDrop, edgeOf, gapActive, dropLabel, onHandleKeydown } = useHomeDrag()
let longShelfTimer: ReturnType<typeof setInterval> | undefined
const chatPreviewActive = ref(false)
const chatFilter = useChatFilterStore()
const chatLines = computed(() => chatPreviewActive.value ? chat.previewMessages.filter(line => chatFilter.modeFor(line) === 'show') : [])
let chatObserver: IntersectionObserver | undefined
function activateChatPreview() {
  if (chatPreviewActive.value) return
  chatObserver?.disconnect()
  chatObserver = undefined
  chatPreviewActive.value = true
  chat.acquire('home-preview')
}
// 模块可隐藏或拖到其他列。跟随实际节点观察，首屏、键盘聚焦与不支持观察器时直接加载。
const vChatPreview = {
  mounted(element: HTMLElement) {
    if (typeof IntersectionObserver === 'undefined') return activateChatPreview()
    chatObserver = new IntersectionObserver((entries, observer) => {
      if (observer === chatObserver && entries.some(entry => entry.isIntersecting)) activateChatPreview()
    }, { rootMargin: '320px 0px' })
    chatObserver.observe(element)
  },
  beforeUnmount() {
    chatObserver?.disconnect()
    chatObserver = undefined
    if (chatPreviewActive.value) chat.release('home-preview')
    chatPreviewActive.value = false
  },
}
watch(() => JSON.stringify([getAuthContextVersion(), !!accessToken.value, auth.account?.oId || '']), () => { chatDraft.value = ''; chatMsg.value = '' }, { flush: 'sync' })
onMounted(() => { chat.acquire('home', true); longShelfTimer = setInterval(() => scrollShelf('long-active', 1, true), 6000) })
onUnmounted(() => { clearTimeout(rankingSeedTimer); clearTimeout(repeaterSeedTimer); editing.value = false; if (longShelfTimer) clearInterval(longShelfTimer); chat.release('home') })
function isBareRow(row: HomeRowView) { return row.cells.length === 1 && row.cells[0].modules.every(m => m.id === 'long') }
watch(activeLongShelf, async () => { await nextTick(); document.getElementById('long-active')?.scrollTo({ left: 0 }) })
usePageSeo(() => ({ title: SITE_NAME, description: SITE_DEFAULT_DESC, path: '/' }))

function tagPath(tag: TagItem) {
  const uri = tag.tagURI || tag.tagTitle
  try {
    return `/tag/${encodeURIComponent(decodeURIComponent(uri))}`
  } catch {
    return `/tag/${encodeURIComponent(uri)}`
  }
}


async function postChat(){
 const content=chatDraft.value.trim()
 if(!content||!accessToken.value||chatBusy.value||publication.pending)return
 chatBusy.value=true;chatMsg.value='';const reader=JSON.stringify([getAuthContextVersion(),!!accessToken.value,auth.account?.oId||''])
 try{if(await chat.send(content)&&reader===JSON.stringify([getAuthContextVersion(),!!accessToken.value,auth.account?.oId||'']))acceptHomeChat(content)}finally{chatBusy.value=false}
}
function acceptHomeChat(content:string){if(chatDraft.value.trim()===content)chatDraft.value=''}

function scrollShelf(id: string, dir: -1 | 1, automatic = false) {
  const el = document.getElementById(id)
  if (!el || document.visibilityState !== 'visible' || editing.value) return
  if (automatic && (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    el.closest('.long-zone')?.matches(':hover, :focus-within'))) return
  const firstCard = el.querySelector<HTMLElement>('.long-card')
  const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0
  const step = (firstCard?.getBoundingClientRect().width || el.clientWidth) + gap
  if (dir > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
    el.scrollTo({ left: 0 })
    return
  }
  el.scrollBy({ left: dir * step })
}

</script>

<template>
  <ImageLightbox v-model="chatImagePreview" />
  <div class="home" :data-public-content="recentRead.data ? 'ready' : undefined" :class="{ editing, 'is-classic': !compactHome }">
    <h1 class="home-a11y-title">摸鱼派社区动态</h1>
    <HomePreferenceRedirect>
      <YearbookInvite v-if="inviteOwner" :key="inviteOwner" :owner="inviteOwner" :blocked="editing || !!readPause || !!chatImagePreview" />
    </HomePreferenceRedirect>
    <div v-if="readPause" class="home-read-pause" role="status">
      <span>{{ readPause.message }}{{ retryTip }}</span>
      <button v-if="retryReady" type="button" class="green" @click="retryHomeReads()">重试首页读取</button>
    </div>
    <div v-if="editing" class="edit-bar" role="toolbar" aria-label="首页布局编辑">
      <div class="edit-bar-copy"><strong>调整首页布局</strong><span>紧凑编辑 · 拖至屏幕边缘自动滚动 · 自动保存</span></div>
      <button type="button" @click="layout.resetPositions()">恢复默认位置</button>
      <button type="button" class="green" @click="editing = false">完成</button>
    </div>
    <template v-for="row in layout.visibleRows" :key="row.key">
      <div
        v-if="editing"
        class="row-gap"
        :data-home-row-gap="row.cells[0].modules[0].id"
        :class="{ on: gapActive(row.cells[0].modules[0].id) }"
        @dragover="onGapOver($event, row.cells[0].modules[0].id)"
        @drop="onDrop"
      ><span>＋ 放在这里，新建一行</span></div>
      <div class="board" :class="{ bare: isBareRow(row), 'board--aligned': row.cells.every(cell => cell.modules.length === 1) || row.cells[0]?.modules[0]?.id === 'recentA' }" :style="{ gridTemplateColumns: row.columns }">
        <div v-for="cell in row.cells" :key="cell.key" class="cell" :class="{ 'cell--narrow': cell.narrow, 'cell--feed': cell.modules.some(m => (m.slides ?? [m]).some(card => card.id === 'recentA')) }">
          <div
            v-for="item in cell.modules"
            :key="item.id"
            class="mod"
            :class="[edgeOf(item.id) ? `drop-${edgeOf(item.id)}` : '', { dragging: dragging === item.id }]"
            :data-home-module="item.id"
            :data-home-title="item.title"
            @dragover="onModuleOver($event, item.id)"
            @drop="onDrop"
          >
            <button v-if="editing" type="button" class="mod-drag-bar" draggable="true"
              :aria-label="`移动${item.title}，方向键调整位置，Escape 取消拖动`"
              title="拖动调整布局，或用方向键移动" @dragstart="onDragStart($event, item.id)"
              @dragend="onDragEnd" @keydown="onHandleKeydown($event, item.id)">
              <DragGrip /><span>{{ item.title }}</span><small>移动</small>
            </button>
            <span v-if="edgeOf(item.id)" class="drop-caption" aria-hidden="true">{{ dropLabel(item.id) }}</span>
            <HomeCardSwitcher :key="item.slides?.map(m => m.id).join('|') || item.id" :items="item.slides ?? [item]" v-slot="{ mod }">
              <div class="module-card" :class="{ 'tool-module': ['side:profile', 'side:income', 'checkin'].includes(mod.id), 'tool-module--profile': mod.id === 'side:profile', 'tool-module--income': mod.id === 'side:income', 'tool-module--checkin': mod.id === 'checkin' }" :data-card="mod.id">
                <section v-if="mod.id === 'recentA' || mod.id === 'recentB'" class="mod-body recent-body">
                  <div class="index-head">
                    <h2 v-if="mod.id === recentModule"><HomeSectionIcon name="latest" />最新帖子</h2>
                    <h2 v-else><HomeSectionIcon name="more" />更多新帖</h2>
                    <span v-if="mod.id === recentModule" aria-live="polite">
                      <button v-if="newRecentCount && !editing" type="button" class="recent-update" @click="showRecent">有 {{ newRecentCount }} 条新内容</button>
                    </span>
                    <RouterLink v-if="mod.id === recentModule" to="/recent">全部帖子</RouterLink>
                    <RouterLink v-else to="/pre-post">发帖</RouterLink>
                  </div>
                  <HomeReadStatus :label="mod.id === recentModule ? '最新文章' : '最新文章（续）'" :loading="recentRead.loading"
                    :error="recentRead.error" :ready="recentRead.data !== null" :empty="!(mod.id === 'recentA' ? left : right).length"
                    :empty-text="mod.id !== recentModule && left.length ? '本列暂无文章。' : '暂无可见文章。'" @retry="recentRead.read" />
                  <HomeArticleList :items="mod.id === 'recentA' ? left : right" />
                </section>

                <HomeContestCard v-else-if="mod.id === 'contests'" />

                <aside v-else-if="mod.id === 'rank'" class="mod-body">
                  <HomeModuleDisclosure v-if="compactHome && homeReady" class="home-person" module-key="rank:profile" module-id="profile" title="我的资料">
                    <PersonInfoCard :avatar-size="34" />
                  </HomeModuleDisclosure>
                  <div class="index-head">
                    <h2><HomeSectionIcon name="checkin" />今日连签排行</h2>
                    <RouterLink to="/top/checkin">更多</RouterLink>
                  </div>
                  <RankingBoard type="checkin" :initial="homeRanks.checkin" :initial-expires="homeRanks.expires?.checkin ?? 0" compact />
                </aside>

                <section v-else-if="mod.id === 'checkin'" class="mod-body home-tool home-checkin-tool">
                  <HomeModuleDisclosure v-if="homeReady && isLoggedIn" class="home-checkin" fixed-open module-key="rank:checkin" module-id="checkin" title="今日活跃与签到">
                    <template #default="{ reportSummary }">
                      <CheckinPanel dashboard @summary="reportSummary" />
                    </template>
                  </HomeModuleDisclosure>
                  <div v-else class="home-checkin-guest">
                    <h2><HomeSectionIcon name="checkin" />活跃与签到</h2>
                    <p>登录后查看今日活跃与签到奖励</p>
                    <RouterLink :to="loginLink">登录</RouterLink>
                  </div>
                </section>
                <section v-else-if="mod.id === 'download'" class="mod-body home-download-tool">
                  <ClientDownloadCard />
                </section>
                <section v-else-if="mod.id === 'onlineRank'" class="mod-body">
                  <div class="index-head">
                    <h2><HomeSectionIcon name="online" />在线时间排行</h2>
                    <RouterLink to="/top/online">更多</RouterLink>
                  </div>
                  <RankingBoard type="online" :initial="homeRanks.online" :initial-expires="homeRanks.expires?.online ?? 0" compact />
                </section>

                <section v-else-if="mod.id === 'long'" class="long-zone">
                  <div class="long-head">
                    <h2><HomeSectionIcon name="books" />长篇专区</h2>
                    <RouterLink to="/column">全部专栏</RouterLink>
                  </div>

                  <div class="long-tabs" role="tablist" aria-label="长篇专栏分类">
                    <button
                      type="button"
                      role="tab"
                      :aria-selected="activeLongShelf === 'recent'"
                      :class="{ active: activeLongShelf === 'recent' }"
                      @click="activeLongShelf = 'recent'"
                    >最近更新</button>
                    <button
                      type="button"
                      role="tab"
                      :aria-selected="activeLongShelf === 'hot'"
                      :class="{ active: activeLongShelf === 'hot' }"
                      @click="activeLongShelf = 'hot'"
                    >热门专栏</button>
                    <div class="long-nav">
                      <button type="button" aria-label="向左滚动专栏" :disabled="!activeColumnsShelf.length || activeColumnsRead.loading" @click="scrollShelf('long-active', -1)">‹</button>
                      <button type="button" aria-label="向右滚动专栏" :disabled="!activeColumnsShelf.length || activeColumnsRead.loading" @click="scrollShelf('long-active', 1)">›</button>
                    </div>
                  </div>
                  <div class="long-read-state"><HomeReadStatus :label="activeLongShelf === 'recent' ? '最近更新专栏' : '热门专栏'" :loading="activeColumnsRead.loading" :error="activeColumnsRead.error" :ready="activeColumnsRead.data !== null" :empty="!activeColumnsShelf.length" empty-text="暂无可见专栏。" @retry="activeColumnsRead.read" /></div>
                  <div id="long-active" class="long-shelf">
                    <article v-for="col in activeColumnsShelf" :key="activeLongShelf + '-' + col.id" class="long-card column">
                      <RouterLink class="long-cover" :to="`/column/${col.id}`" :aria-label="`阅读专栏：${decodeEntities(col.title)}`">
                        <img v-if="col.coverURL && !failedCovers.has(col.id)" :src="imageThumbnail(col.coverURL, 68, 91)" alt="" loading="lazy" @error="failedCovers.add(col.id)"><span v-else class="column-cover-placeholder" aria-hidden="true">卷</span>
                      </RouterLink>
                      <div class="long-copy">
                        <RouterLink class="long-title" :to="`/column/${col.id}`">{{ decodeEntities(col.title) }}</RouterLink>
                        <RouterLink v-if="col.chapters[0]" class="long-summary" :to="`/article/${col.chapters[0]!.id}`">{{ decodeEntities(col.chapters[0]!.preview || col.chapters[0]!.title) }}</RouterLink>
                        <div class="long-meta"><span>{{ activeLongShelf === 'recent' ? '最近更新' : '热门专栏' }}</span><span>{{ col.articleCount }} 章</span></div>
                      </div>
                    </article>
                  </div>
                </section>
                <section v-else-if="mod.id === 'chat'" v-chat-preview class="mod-body" @focusin="activateChatPreview" @pointerdown="activateChatPreview">
                  <div class="index-head">
                    <h2><HomeSectionIcon name="chat" />聊天室
                      <span v-if="onlineChatCnt != null" class="chat-online">(本次可见{{ onlineChatCnt }}人)</span>
                    </h2>
                    <RouterLink to="/cr">进入聊天室</RouterLink>
                  </div>
                  <p v-if="discussing" class="discuss">当前话题：{{ discussing }}</p>
                  <div v-if="isLoggedIn" class="chat-form">
                    <input
                      v-model="chatDraft"
                      type="text"
                      aria-label="聊天室消息"
                      maxlength="512"
                      placeholder="说点什么…"
                      :disabled="chatBusy || !!publication.pending"
                      @keydown.enter.prevent="postChat"
                    />
                    <button type="button" class="green" :disabled="chatBusy || !!publication.pending || !chatDraft.trim()" @click="postChat">
                      发送
                    </button>
                  </div>
                  <div v-else class="chat-guest">
                    <HomeSectionIcon name="chat" />
                    <p>登录后查看消息，和鱼友一起聊天。</p>
                    <RouterLink :to="loginLink">登录参与聊天</RouterLink>
                  </div>
                  <ChatPublicationRecovery @confirmed="acceptHomeChat" />
                  <p v-if="chatPreviewActive && isLoggedIn && chat.error" role="alert">{{ chat.error }} <button type="button" :disabled="chat.loading" @click="chat.refreshMessages">重读聊天室消息</button></p>
                  <p v-if="chatMsg" class="hint">{{ chatMsg }}</p>
                  <ol class="module-list chat-list">
                    <li v-for="m in chatLines" :key="m.oId" class="chat-item">
                      <HomeChatPreview :message="m" :blur-images="imagePreferencesMounted && functionPreferences.blurChatImages" @preview="chatImagePreview = $event" />
                    </li>
                    <li v-if="isLoggedIn && !chatLines.length && (!chatPreviewActive || !chat.error)" class="hint-li">
                      {{ !chatPreviewActive || chat.loading || chat.connecting ? '正在读取聊天室消息…' : '暂无消息，去聊天室看看' }}
                    </li>
                  </ol>
                </section>

                <section v-else-if="mod.id === 'hotQna'" class="mod-body">
                  <div class="index-head">
                    <div class="hot-switch">
                      <HomeSectionIcon name="hot" />
                      <button type="button" :aria-pressed="hotMode === 'hot'" @click="hotMode = 'hot'">热议</button>
                      <button type="button" :aria-pressed="hotMode === 'column'" @click="hotMode = 'column'">专栏</button>
                    </div>
                    <RouterLink :to="hotMode === 'hot' ? '/hot' : '/column'">更多</RouterLink>
                  </div>
                  <HomeReadStatus :label="hotMode === 'hot' ? '热议文章' : '专栏列表'" :loading="hotState.loading" :error="hotState.error" :ready="hotState.data !== null" :empty="!hotState.data?.length" :empty-text="hotMode === 'hot' ? '暂无可见热议文章。' : '暂无可见专栏。'" @retry="hotState.read" />
                  <HomeArticleList v-if="hotMode === 'hot'" :items="hot" replies />
                  <ol v-else class="module-list"><li v-for="col in columnsRecentRead.data || []" :key="col.id"><RouterLink class="title fn-ellipsis" :to="`/column/${col.id}`">{{ decodeEntities(col.title) }}</RouterLink><span class="count">{{ col.articleCount }} 章</span></li></ol>
                </section>

                <aside v-else-if="mod.id === 'community'" class="mod-body community-body">
                  <HomeModuleDisclosure class="home-moons" fixed-open module-key="community:breezemoons" module-id="breezemoons" title="清风明月">
                    <template #action>
                      <RouterLink to="/breezemoons" title="清风明月是什么？" class="home-moons-more">更多</RouterLink>
                    </template>
                    <BreezemoonPanel :size="8" :preview-limit="compactHome ? 3 : undefined" compact avatar-only ssr-scope="home" />
                  </HomeModuleDisclosure>
                  <HomeRepeaterStation :initial="repeaterItems" />

                  <RecentMembers :initial="boot.recentMembers" />

                  <div class="index-head spaced">
                    <h2><HomeSectionIcon name="tags" />标签</h2>
                    <RouterLink to="/tags">更多</RouterLink>
                  </div>
                  <HomeReadStatus label="标签" :loading="tagsRead.loading" :error="tagsRead.error" :ready="tagsRead.data !== null" :empty="!tags.length" empty-text="暂无标签。" @retry="tagsRead.read" />
                  <div class="tags">
                    <RouterLink v-for="t in tags" :key="t.tagURI || t.tagTitle" :to="tagPath(t)">
                      <span class="tag-mark" aria-hidden="true">#</span>
                      <span class="tag-name">{{ t.tagTitle }}</span>
                    </RouterLink>
                  </div>

                </aside>
                <HomeSideWidgets v-else-if="mod.sidebarId" :modules="[mod]" />
              </div>
            </HomeCardSwitcher>
          </div>
        </div>
      </div>
    </template>
    <div v-if="editing" class="row-gap end" data-home-row-gap="" :class="{ on: gapActive(null) }" @dragover="onGapOver($event, null)" @drop="onDrop">
      拖到这里新起一行
    </div>
  </div>
</template>

<style scoped lang="scss">
.home-read-pause {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px;
  margin-bottom: 12px;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: var(--fp-card);
}

.hint { color: var(--fp-muted); font-size: 13px; }
.home {
  --home-ink: #087569;
  --home-tint: #e6f6f1;
  --home-gap: 14px;
  --home-inset: clamp(12px, 1.12vw, 18px);
  --home-module-padding: var(--home-inset);
  --fp-panel-radius: 14px;
  --fp-card-shadow: 0 2px 5px rgb(30 58 70 / 4%);
  display: flex;
  flex-direction: column;
  gap: var(--home-gap);
}
html[data-theme='classic-dark'] .home {
  --home-ink: #78d9be;
  --home-tint: #1f403a;
  --fp-card-shadow: 0 2px 6px rgb(0 0 0 / 14%);
}
.home :is(a, button, input):focus-visible {
  outline: 2px solid var(--home-ink);
  outline-offset: 2px;
}
.edit-bar {
  position: sticky;
  top: calc(var(--fp-nav-h) + 6px);
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius, 12px);
  background: color-mix(in srgb, var(--fp-card) 92%, transparent);
  backdrop-filter: blur(10px);
  box-shadow: var(--fp-card-shadow);
  font-size: 13px;
  color: var(--fp-text);
}
.edit-bar-copy { display: grid; gap: 3px; flex: 1; min-width: 0; }
.edit-bar-copy strong { font-size: 14px; }
.edit-bar-copy span { color: var(--fp-muted); font-size: 12px; }
.edit-bar span {
  flex: 1;
  min-width: 0;
}
.edit-bar button {
  border: 1px solid var(--fp-border);
  border-radius: 6px;
  background: var(--fp-card);
  color: var(--fp-text);
  padding: 4px 12px;
  font-size: 12px;
  cursor: pointer;
}
.edit-bar button.green {
  border-color: transparent;
  background: var(--fp-primary);
  color: #fff;
}
.board {
  display: grid;
  gap: var(--home-gap);
  background: transparent;
  box-shadow: none;
  border: 0;
  padding: 0;
}
.mod-body {
  padding: var(--home-module-padding, clamp(12px, 1.1vw, 16px));
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius);
  box-shadow: var(--fp-card-shadow);
}
.board.bare {
  display: block;
  background: transparent;
  box-shadow: none;
  border: 0;
  padding: 0;
}
.cell {
  display: flex;
  flex-direction: column;
  gap: var(--home-gap);
  min-width: 0;
  padding: 0;
}
.board.bare .cell {
  padding: 0;
}
.cell:not(:last-child) {
  border-right: 0;
}
.mod {
  position: relative;
  min-width: 0;
}
@media (width > 960px) {
  .board { align-items: stretch; }
  /* 普通模块保持自然高度；等高行由每列末张卡片承接留白，不拉开列表条目。 */
  .board:not(.bare) .cell > .mod { flex: 0 0 auto; }
  .board--aligned:not(.bare) .cell > .mod:last-child { flex: 1; display: flex; flex-direction: column; }
  .board--aligned:not(.bare) .cell > .mod:last-child > .module-card { flex: 1; display: flex; flex-direction: column; }
  .board--aligned:not(.bare) .cell > .mod:last-child > .module-card > .mod-body { flex: 1; }
  .board--aligned:not(.bare) .cell > .mod:last-child > .module-card > .mod-body:has(.chat-guest) { flex: none; }
}
/* 首页只负责工具卡的等高与固定展开，共享内容排版见 tool-module.css。 */
.home-tool { min-height: 0; }
/* 签到的标题和正文由同一个展开容器负责留白。 */
.home-checkin-tool { --home-module-padding: 0px; }
.board--aligned [data-card="side:income"] :deep(.home-side-widget),
.board--aligned [data-card="side:profile"] :deep(.home-side-widget) { flex: 1; min-height: 0; }
.home [data-card="side:profile"] :deep(.home-side-widget),
.home [data-card="side:income"] :deep(.home-side-widget) { border-radius: var(--fp-panel-radius); }
.home [data-card="side:profile"] :deep(.home-disclosure),
.home [data-card="side:income"] :deep(.home-disclosure),
.home .home-checkin-tool > .home-disclosure { display: flex; flex-direction: column; height: 100%; margin: 0; }
.home [data-card="side:profile"] :deep(.disclosure-body),
.home [data-card="side:income"] :deep(.disclosure-body),
.home .home-checkin-tool :deep(.disclosure-body) { flex: 1; display: flex; }
.home .home-checkin-tool :deep(.checkin-section) { height: 100%; }
.home-checkin-guest { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: var(--fp-module-inset); }
.home-checkin-guest h2 { display: flex; gap: 7px; align-items: center; width: 100%; margin: 0; color: var(--fp-title); font-size: 14px; }
.home-checkin-guest p { flex: 1; color: var(--fp-muted); font-size: 12px; }
.home-checkin-guest a { padding: 7px 12px; background: var(--home-tint); border-radius: 8px; font-size: 13px; text-decoration: none; }
.switcher .module-card { container-type: inline-size; }
.switcher :deep(.contest-scene), .switcher .home-download-tool { min-height: clamp(132px, 34cqi, 162px); }
.switcher :deep(.contest-scene:focus-visible) { outline-offset: -3px; }
.home-download-tool { display: flex; align-items: center; padding-block: 13px; }
.home-download-tool :deep(.download-action) { background: var(--home-tint); color: var(--home-ink); }
.home-download-tool :deep(.download-copy strong) { font-size: 14px; }
.home-download-tool :deep(.download-copy p) { font-size: 12px; }
.home :deep(.home-side-widget) { border-radius: var(--fp-panel-radius); }
.recent-body { display: flex; flex-direction: column; padding-inline: calc(var(--home-inset) - 4px); }
.home .home-checkin-guest a, .home-moons-more { color: var(--home-ink); }
.home :deep(.fixed-heading), .home :deep(.card-toggle) { color: var(--fp-title); }
.home :deep(.fixed-heading svg) { color: var(--home-ink); }

.home :deep(.ranking-board.compact .ranking-rows li) { font-size: 13.5px; }
.home :deep(.ranking-board.compact .ranking-rows li:nth-child(n+4)) { padding: 6px 3px; }
.home-person, .home-moons { --fp-module-inset: 0px; }
.home-person { margin-bottom: 10px; }
.home-person :deep(.person-head) { margin-bottom: 8px; gap: 8px; }
.home-person :deep(.person-avatar) { width: 34px; height: 34px; }
.home-person :deep(.person-stats) { padding-top: 6px; }
.home-person :deep(.stat-col span) { font-size: 10px; }
.home-person :deep(.person-sub) { font-size: 10px; }
.home-person :deep(.guest-slogan) { margin-bottom: 8px; }
.home-person :deep(.role-tag) { display: none; }
.home-download { margin-bottom: 12px; }
.home-moons { margin-block: 12px; }
.home-moons :deep(.disclosure-head) { justify-content: space-between; margin-bottom: 8px; }
.home-moons :deep(.fixed-heading) { padding: 0; }
.home-moons :deep(.fixed-heading svg) { width: 20px; height: 20px; }
.home-moons-more { flex: none; color: var(--fp-muted); font-size: 12px; text-decoration: none; }
.home-moons-more:hover { text-decoration: underline; }
.home :deep(.breezemoon-list .moon-body) { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }

.home.editing .mod {
  border-radius: var(--fp-panel-radius, 12px);
  outline: 1px solid var(--fp-border);
  background: var(--fp-card);
  align-content: start;
}
/* 只隐藏内容，保留组件挂载、草稿和折叠状态；结束编辑即恢复。 */
.home.editing .board .cell > .mod {
  flex: 0 0 auto;
  display: block;
  min-height: 0;
}
.home.editing .board { align-items: start; }
.home.editing .mod > :not(.mod-drag-bar):not(.drop-caption) {
  display: none !important;
  pointer-events: none;
  user-select: none;
}
.home.editing .mod.dragging { opacity: 0.4; outline: 2px dashed var(--fp-primary); }
.mod-drag-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 56px;
  padding: 10px 12px;
  border: 0;
  border-radius: var(--fp-panel-radius, 12px);
  color: var(--fp-text);
  background: var(--fp-surface-subtle, var(--fp-bg));
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: grab;
  transition: background 150ms, color 150ms;
}
.mod-drag-bar:hover, .mod-drag-bar:focus-visible { background: var(--fp-primary-soft); color: var(--fp-primary-ink); }
.mod-drag-bar:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: 2px; }
.mod-drag-bar:active { cursor: grabbing; }
.mod-drag-bar span { flex: 1; }
.mod-drag-bar small { color: var(--fp-muted); font-size: 11px; }
.drop-caption {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  z-index: 4; padding: 6px 12px; border-radius: 8px; white-space: nowrap;
  background: var(--fp-primary-fill); color: #fff; font-size: 12px; pointer-events: none;
  box-shadow: var(--fp-card-shadow);
}
.mod::after {
  content: '';
  position: absolute;
  z-index: 3;
  border-radius: 3px;
  background: var(--fp-link);
  pointer-events: none;
  opacity: 0;
}
.mod.drop-top::after,
.mod.drop-bottom::after {
  left: 0;
  right: 0;
  height: 4px;
  opacity: 1;
}
.mod.drop-top::after {
  top: -10px;
}
.mod.drop-bottom::after {
  bottom: -10px;
}
.mod.drop-left::after,
.mod.drop-right::after {
  top: 0;
  bottom: 0;
  width: 4px;
  opacity: 1;
}
.mod.drop-left::after {
  left: -12px;
}
.mod.drop-right::after {
  right: -12px;
}
.row-gap {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  margin: -8px 0;
  border: 1px dashed var(--fp-border);
  border-radius: 8px;
  font-size: 12px;
  color: var(--fp-muted);
  transition: background-color 150ms, border-color 150ms;
}
.row-gap.on {
  color: var(--fp-primary-ink);
  background: var(--fp-primary-soft);
  border-color: var(--fp-primary);
}
.row-gap.end { margin: 0; }
@media (max-width: 600px) {
  .edit-bar { flex-wrap: wrap; }
  .edit-bar-copy { flex-basis: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .mod-drag-bar, .row-gap { transition: none; }
}
.index-head, .long-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--fp-border);
}
.recent-body .index-head { margin-inline: 4px; }
.index-head.spaced { margin-top: 20px; }
.index-head h2, .long-head h2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  font-size: 16px;
  line-height: 1.5;
  font-weight: 600;
  color: var(--fp-title);
}
.index-head > a, .long-head > a {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  gap: 4px;
  font-size: 12px;
  color: var(--fp-muted);
  text-decoration: none;
  white-space: nowrap;
}
.index-head > a::after, .long-head > a::after {
  content: '';
  display: inline-block;
  width: 6px; height: 6px;
  border-right: 1.5px solid currentColor;
  border-top: 1.5px solid currentColor;
  transform: rotate(45deg);
  margin-right: 2px;
}
.index-head > a:hover, .long-head > a:hover { color: var(--home-ink); }
.recent-update {
  padding: 4px 9px;
  font-size: 12px;
  color: var(--home-ink);
  background: var(--home-tint);
  border: none;
  border-radius: 8px;
  cursor: pointer;
  &:hover { text-decoration: underline; }
}
.chat-online, .discuss, .hint-li { color: var(--fp-muted); font-size: 12px; font-weight: 400; }
.discuss { margin: 0 0 12px; overflow-wrap: anywhere; }
.hot-switch { display: flex; align-items: center; gap: 6px; }
.hot-switch button {
  border: 0;
  border-radius: 7px;
  padding: 4px 10px;
  background: transparent;
  color: var(--fp-muted);
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
}
.hot-switch button[aria-pressed='true'] { color: var(--home-ink); background: var(--home-tint); }
.module-list { list-style: none; margin: 0; padding: 0; }
.module-list li {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px;
  min-height: 38px;
  font-size: 14px;
  border-radius: 6px;
}
.module-list li:hover { background: var(--fp-hover); }
.title { flex: 1; min-width: 0; color: var(--fp-title); text-decoration: none; }
.title:hover { color: var(--home-ink); }
.count { flex: none; color: var(--fp-muted); font-size: 12px; }
.green {
  margin-left: auto;
  border: 0;
  background: var(--fp-primary-fill);
  color: #fff;
  border-radius: 8px;
  padding: 4px 14px;
  cursor: pointer;
  height: 36px;
  flex-shrink: 0;
}
.green:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px 4px 2px;
}
.tags a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 26px;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--fp-elevated);
  color: var(--fp-head);
  font-size: 12px;
  line-height: 1.5;
  text-decoration: none;
}
.tag-mark { flex: none; color: var(--fp-primary-ink); font-weight: 600; }
.tag-name { min-width: 0; overflow-wrap: anywhere; }
.tags a:is(:hover, :focus-visible) { background: var(--fp-primary-soft); color: var(--fp-primary-ink); }
.tags a:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: 1px; }
@media (pointer: coarse) { .tags a { min-height: 44px; } }
.long-read-state { margin: 0 var(--long-gutter); }
.column-cover-placeholder { width: 100%; height: 100%; display: grid; place-items: center; font-size: 26px; color: #fff8ec; background: linear-gradient(145deg, #b38c61, #695039); }
.long-zone {
  --long-gutter: var(--home-inset);
  container: shelf / inline-size;
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  box-shadow: var(--fp-card-shadow);
  border-radius: var(--fp-panel-radius);
  padding-block: var(--long-gutter);
}
.long-head { margin-inline: var(--long-gutter); border: 0; margin-bottom: 0; }
.long-tabs {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin: 0 var(--long-gutter) 8px;
}
.long-tabs [role='tab'] {
  min-height: 32px;
  padding: 2px 12px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--fp-muted);
  font-size: 12px;
  cursor: pointer;
}
.long-tabs [role='tab'].active {
  background: var(--home-tint);
  color: var(--home-ink);
  font-weight: 600;
}
.long-nav {
  display: flex;
  gap: 5px;
  margin-left: auto;
}
.long-nav button {
  width: 32px;
  height: 32px;
  border: 1px solid var(--fp-border);
  border-radius: 5px;
  background: var(--fp-card);
  color: var(--fp-muted);
  cursor: pointer;
}
.long-nav button:hover {
  background: var(--fp-hover);
}
.long-shelf {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 0 var(--long-gutter) 2px;
  scroll-padding-inline: var(--long-gutter);
  scroll-snap-type: x mandatory;
  scroll-behavior: smooth;
  scrollbar-width: none;
  overscroll-behavior-inline: contain;
}
.long-shelf::-webkit-scrollbar {
  display: none;
}
.long-card {
  display: grid;
  flex: 0 0 calc((100% - 10px) / 2);
  grid-template-columns: 48px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 72px;
  padding: 4px 10px 4px 0;
  border-right: 1px solid var(--fp-border);
  scroll-snap-align: start;
}
.long-cover {
  display: block;
  width: 48px;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border-radius: 6px;
  background: var(--fp-hover);
  text-decoration: none;
  box-shadow: 0 2px 8px rgb(0 0 0 / 15%);
}
.long-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.long-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  align-self: stretch;
}
.long-title {
  display: -webkit-box;
  color: var(--fp-title);
  text-decoration: none;
  font-weight: 600;
  font-size: 14px;
  line-height: 1.4;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
}
.long-summary {
  display: -webkit-box;
  overflow: hidden;
  margin: 5px 0 0;
  color: var(--fp-muted);
  font-size: 12px;
  line-height: 1.45;
  text-decoration: none;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
}
.long-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 6px;
  font-size: 11.5px;
  color: var(--fp-muted);
}
.chat-form {
  display: flex;
  gap: 6px;
  align-items: center;
  margin: 12px 0 8px;
}
.chat-form input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--fp-border);
  background: var(--fp-search-bg);
  color: var(--fp-text);
  border-radius: 8px;
  padding: 4px 12px;
  height: 36px;
  font-size: 12.5px;
}
.chat-form .green {
  margin-left: 0;
}
.chat-guest {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding-block: 22px 14px;
  text-align: center;
}
.chat-guest svg { width: 36px; height: 36px; }
.chat-guest p { margin: 0; color: var(--fp-muted); font-size: 13px; }
.chat-guest a { padding: 8px 14px; font-size: 13px; color: var(--home-ink); background: var(--home-tint); border-radius: 8px; text-decoration: none; }
.chat-guest a:hover, .home-checkin-guest a:hover { text-decoration: underline; }
.chat-list .chat-item { padding: 3px 0; min-width: 0; }

.community-body { display:flex; flex-direction:column; }
.is-classic {
  --home-row-height: 46px;
  --home-post-size: 14px;
  .home-moons { order:1; }
  .long-card { flex-basis:calc((100% - 30px) / 4); grid-template-columns:64px minmax(0,1fr); min-height:96px; }
  .long-cover { width:64px; }
  .long-summary { -webkit-line-clamp:2; }
  .home-moons :deep(.moon-body) { display:block; overflow:visible; }
}

@media (max-width: 960px) {
  .board {
    grid-template-columns: minmax(0, 1fr) !important;
    padding: 0;
    gap: 10px;
  }
  .cell {
    padding: 0;
  }
  .cell:not(:last-child) {
    border-right: none;
    border-bottom: 0;
    padding-bottom: 0;
    margin-bottom: 0;
  }
  .long-zone {
    --long-gutter: 14px;
  }
}

@media (max-width: 680px) {
  .home { --home-gap: 12px; --home-inset: 14px; --home-post-size: 14px; --fp-panel-radius: 12px; }
  .cell--feed { order: -1; }
  .index-head { padding-bottom: 8px; margin-bottom: 6px; }
  .index-head h2 { font-size: 15px; gap: 5px; }
  .index-head > a { min-height: 32px; }
}
@container shelf (max-width: 1060px) {
  .is-classic .long-card { flex-basis: calc((100% - 20px) / 3); }
}
@container shelf (max-width: 760px) {
  .is-classic .long-card { flex-basis: calc((100% - 10px) / 2); }
}
@container shelf (max-width: 540px) {
  .long-card, .is-classic .long-card { flex-basis: 88%; }
}
@container shelf (max-width: 300px) {
  .long-card, .is-classic .long-card { flex-basis: 100%; grid-template-columns: 44px minmax(0, 1fr); padding-right: 0; border-right: 0; }
  .long-cover, .is-classic .long-cover { width: 44px; }
  .long-meta { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) { .long-shelf { scroll-behavior: auto; } }
.home-a11y-title{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
</style>

<style scoped src="../components/sidebar/tool-module.css"></style>
