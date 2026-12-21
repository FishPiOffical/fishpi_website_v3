<script setup lang="ts">
import { useChatScrollFollow } from '@/composables/useChatScrollFollow'
import { useUpdateGuard } from '@/updates/drafts'
import { useScrollPagination } from '@/composables/useScrollPagination'
import { useSakuraArrivals } from '@/composables/useSakuraArrivals'
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, provide, ref, watch, type ComponentPublicInstance, type Ref } from 'vue'
import { RouterLink,useRoute,useRouter } from 'vue-router'
import { CHAT_MENTION, chatMentionText } from '@/chat/mention'
import { CHAT_QUICK_QUOTE } from '@/chat/messageShortcuts'
import ChatToolDialog from '@/components/chat/ChatToolDialog.vue'
import ChatContextPanel from '@/components/chat/ChatContextPanel.vue'
import { useChatQuoteNavigation } from '@/composables/useChatQuoteNavigation'
import { useLoginLink } from '@/composables/useLoginLink'
import ChatQuotePreview from '@/components/chat/ChatQuotePreview.vue'
import { breezemoonQuoteMarkdown, chatMessageQuotePreview, createBreezemoonQuote, type ChatQuote, type BreezemoonQuoteSource } from '@/utils/chatQuote'
import ChatRoomNotice from '@/components/chat/ChatRoomNotice.vue'
import ChatRepeatList from '@/components/chat/ChatRepeatList.vue'
import ChatMessageEntry from '@/components/chat/ChatMessageEntry.vue'
import { useV3ChatTimelineStore } from '@/stores/v3ChatTimeline'
import ChatConnectionStatus from '@/components/chat/ChatConnectionStatus.vue'
import { storeToRefs } from 'pinia'
import {useChatMessageSource} from '@/composables/useChatMessageSource'
import {getAuthContextVersion} from '@/api/http'
import {useV3ChatPublicationStore} from '@/stores/v3ChatPublication'
import ChatRepeatAction from '@/components/chat/ChatRepeatAction.vue'
import ChatRevokeAction from '@/components/chat/ChatRevokeAction.vue'
import ChatRevokeRecovery from '@/components/chat/ChatRevokeRecovery.vue'
import ChatPublicationRecovery from '@/components/chat/ChatPublicationRecovery.vue'
import ChatTopicEditor from '@/components/chat/ChatTopicEditor.vue'
import ChatTopicRecovery from '@/components/chat/ChatTopicRecovery.vue'
import ChatOnlineList from '@/components/chat/ChatOnlineList.vue'
import ChatSidebar from '@/chat/sidebar/ChatSidebar.vue'
import ChatRedPacketCard from '@/components/chat/ChatRedPacketCard.vue'
import ChatBubble from '@/components/ChatBubble.vue'
import ChatCard from '@/components/ChatCard.vue'
import ChatComposer from '@/components/ChatComposer.vue'
import V3ReactionBar from '@/components/V3ReactionBar.vue'
import ReportDialog from '@/components/ReportDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { useClientStartupStore } from '@/stores/clientStartup'
import { useChatStore } from '@/stores/chat'
import { useChatPreferencesStore } from '@/stores/chatPreferences'
import { useChatFilterStore } from '@/stores/chatFilter'
import FpLoading from '@/components/FpLoading.vue'

const auth = useAuthStore()
const startup = useClientStartupStore()
const loginLink = useLoginLink()
const chat = useChatStore(),publication=useV3ChatPublicationStore()
const chatFilter = useChatFilterStore()
const timeline = useV3ChatTimelineStore()
const { notices } = storeToRefs(timeline)
const chatPreferences = useChatPreferencesStore()
const { simpleMode } = storeToRefs(chatPreferences)
const { account, isLoggedIn, accessToken } = storeToRefs(auth)
// 两个版式均按位置移动同一组节点，组件引用保持为单个实例。
function sectionRef<T>(target: Ref<T | null>) {
  return (value: Element | ComponentPublicInstance | null) => { target.value = value as T | null }
}
const composerRef = ref<InstanceType<typeof ChatComposer> | null>(null)
const setComposerRef = sectionRef(composerRef)
provide(CHAT_MENTION, {
  enabled: () => isLoggedIn.value && !!composerRef.value && !publication.pending,
  insert: userName => {
    const text = chatMentionText(userName)
    if (!isLoggedIn.value || publication.pending || !text) return
    composerRef.value?.insert(text)
    composerRef.value?.reveal()
  },
})
const composerReady = ref(false)
const classicComposerArea = ref<HTMLElement | null>(null)
const setClassicComposerArea = sectionRef(classicComposerArea)
const classicComposerAboveView = ref(false)

watch(classicComposerArea, (area, _, onCleanup) => {
  classicComposerAboveView.value = false
  if (!area || typeof IntersectionObserver === 'undefined') return
  const observer = new IntersectionObserver(([entry]) => {
    classicComposerAboveView.value = !!entry && !entry.isIntersecting && entry.boundingClientRect.bottom <= 0
  })
  observer.observe(area)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
const {
  messages,
  sending,
  loading,
  loadingMore,
  hasMore,
  error,
  discuss,
  onlineTotal,
  chatStyle,
} = storeToRefs(chat)
const composerAtTop = computed(() => {
  const position = chatPreferences.inputPosition
  return position === 'top' || (position !== 'bottom' && chatStyle.value === 'classic')
})
const roomSections = computed(() => composerAtTop.value ? ['composer', 'messages'] as const : ['messages', 'composer'] as const)
const visibleMessages = computed(() => messages.value.filter((line) => chatFilter.modeFor(line) === 'show'))

const route=useRoute(),router=useRouter(),contextId=ref('')
const room = ref<HTMLElement | null>(null)
const contextPanel = ref<InstanceType<typeof ChatContextPanel> | null>(null)
const setContextPanel = sectionRef(contextPanel)
useChatQuoteNavigation((id, duplicated) => {
  // 编辑器预览、历史列表或浮窗点击同一引用时，路由不变也能再次定位。
  if (duplicated && id === contextId.value) contextPanel.value?.reveal()
})
const classicHistoryEnd = ref<HTMLElement | null>(null)
const setClassicHistoryEnd = sectionRef(classicHistoryEnd)
useScrollPagination(
  classicHistoryEnd,
  () => chatStyle.value === 'classic' && !contextId.value && !loading.value && !loadingMore.value && !error.value && hasMore.value,
  () => chat.loadMore(),
  () => [route.fullPath, getAuthContextVersion(), account.value?.oId || ''].join(':'),
)

const draft = ref('')
const breezemoonQuotes = ref<ChatQuote[]>([])
watch(()=>JSON.stringify([getAuthContextVersion(),!!accessToken.value,account.value?.oId||'']),()=>{
  draft.value = ''
  breezemoonQuotes.value = []
},{flush:'sync'})
const scroller = ref<HTMLElement | null>(null)
const setScroller = sectionRef(scroller)
const activeTool = ref<''|'packet'|'barrage'|'paint'>('')
const chatTools = [
  { id: 'packet', label: '红包', title: '发放红包', path: 'M5 3h14v18H5z M5 8l7 4 7-4 M9 15h6' },
  { id: 'paint', label: '涂鸦', title: '涂鸦画板', path: 'm14 5 5 5 M4 20l4-1L21 6l-4-4L4 15v5Z M13 20h8' },
  { id: 'barrage', label: '弹幕', title: '发送弹幕', path: 'M4 4h16v13H9l-5 4V4Z M8 9h8 M8 13h5' },
] as const
function toolOpen(id: typeof chatTools[number]['id']) { return activeTool.value === id }
function togglePanel(panel: typeof chatTools[number]['id']) { activeTool.value = activeTool.value === panel ? '' : panel }
watch(()=>JSON.stringify([getAuthContextVersion(),!!accessToken.value,account.value?.oId||'']),()=>{activeTool.value=''},{flush:'sync'})

const {quote,quoteBusy,quoteErr,quoteMessage:readQuote,clearQuote}=useChatMessageSource()
useUpdateGuard('chat', () => !!draft.value.trim() || !!quote.value || breezemoonQuotes.value.length > 0)
provide(CHAT_QUICK_QUOTE, {
  enabled: id => isLoggedIn.value && !!composerRef.value && !sending.value && !publication.pending && quoteBusy.value !== id,
  quote: id => { void quoteMessage({oId:id}) },
})
const composerQuotes = computed(() => quote.value
  ? [chatMessageQuotePreview(quote.value), ...breezemoonQuotes.value]
  : breezemoonQuotes.value)

const editingTopic = ref(false)

const me = computed(() => account.value?.userName)

const timelineEntries = computed(() => {
  const messageEntries = visibleMessages.value.map(message => ({
    key: `message:${message.oId}`,
    time: Date.parse(message.time || '') || 0,
    message,
    notice: null,
  }))
  const noticeEntries = notices.value.flatMap(notice => {
    if (simpleMode.value && notice.kind !== 'claim') return []
    const participants = notice.kind === 'claim' ? [notice.actor, notice.sender] : [notice.actor]
    const card = notice.kind === 'claim' ? undefined : { text: notice.text }
    if (participants.some(user => chatFilter.modeFor({ ...user, userOId: user.id, card }) !== 'show')) return []
    return [{ key: `notice:${notice.id}`, time: notice.createdAt, message: null, notice }]
  })
  return noticeEntries.length ? [...messageEntries, ...noticeEntries].sort((a, b) => a.time - b.time) : messageEntries
})
// 消息按时间分组后，经典版反向显示各组，简约版保持正序。

function syncContextHash(){const match=/^#chatroom(\d{1,32})$/.exec(route.hash);contextId.value=accessToken.value&&account.value?.oId&&match?match[1]!:''}
watch(()=>JSON.stringify([route.hash,!!accessToken.value,account.value?.oId||'']),syncContextHash,{immediate:true})
async function closeContext(){contextId.value='';if(/^#chatroom\d{1,32}$/.test(route.hash))await router.replace({hash:''})}
async function latestFromContext(){
  await closeContext()
  await nextTick()
  // 实时连接与内存历史一直保留，返回时直接显示，不重新拉取整窗消息。
  if(chatStyle.value==='modern')scrollBottom()
  else document.querySelector('.cr-classic-list')?.scrollIntoView({block:'start'})
}

onMounted(() => {
  composerReady.value = true
  if (isLoggedIn.value && !route.hash) contextId.value = timeline.readingAnchor
  timeline.readingAnchor = ''
  chat.acquire('room')
})

watch([composerReady, isLoggedIn, () => chat.connecting], ([mounted, loggedIn, connecting]) => {
  if (mounted && loggedIn && connecting) timeline.primeRoom()
})

// 必须在旧 DOM 被替换前取位置。只记录可见消息的 ID，不缓存历史正文或把滚动像素套到新列表。
function readingPosition() {
  if (!isLoggedIn.value || !room.value) return ''
  const modern = chatStyle.value === 'modern'
  const area = room.value.querySelector<HTMLElement>('.chat-context, .chat-messages-scroll, .cr-classic-list')
  if (!area) return ''
  const bounds = area.getBoundingClientRect()
  if (!contextId.value && (modern
    ? followingLatest.value || area.scrollHeight - area.scrollTop - area.clientHeight <= 80
    : bounds.top > -80)) return ''
  const top = Math.max(bounds.top, 0), bottom = Math.min(bounds.bottom, window.innerHeight)
  if (bottom <= top) return ''
  const middle = (top + bottom) / 2
  let id = '', distance = Infinity
  for (const row of area.querySelectorAll<HTMLElement>('.fp-msg[id^="chatroom"], li[data-anchor]')) {
    const rect = row.getBoundingClientRect()
    if (rect.bottom <= top || rect.top >= bottom || !/^chatroom\d{1,32}$/.test(row.id)) continue
    const delta = Math.max(middle - rect.bottom, rect.top - middle, 0)
    if (delta < distance) {
      id = row.id.slice('chatroom'.length)
      distance = delta
      if (!distance) break
    }
  }
  return id
}

onBeforeUnmount(() => {
  timeline.readingAnchor = readingPosition()
})

// 同步最新 20 条时，正在读历史的用户继续看原消息；上下文独立重读，避免复活已撤回的内容。
watch(() => timeline.latestRevision, () => {
  if (contextId.value || route.hash || route.path !== '/cr') return
  const anchor = readingPosition()
  if (anchor && !visibleMessages.value.some(message => message.oId === anchor)) contextId.value = anchor
})
watch(() => timeline.syncRevision, () => {
  if (!contextId.value || !isLoggedIn.value || route.path !== '/cr') return
  const anchor = route.hash ? contextId.value : readingPosition()
  if (anchor && anchor !== contextId.value) contextId.value = anchor
  else contextPanel.value?.reveal()
})

onUnmounted(() => {
  chat.release('room')
})

const hasNewMessages = ref(false)
const sentMessageId = ref('')
const scrollFollow = useChatScrollFollow(scroller, '.messages-container', onModernScroll)
const followingLatest = scrollFollow.following
watch(followingLatest, value => { if (value) hasNewMessages.value = false })
const firstVisibleId = computed(() => visibleMessages.value[0]?.oId)
const latestVisibleKey = computed(() => timelineEntries.value.at(-1)?.key)
const animatedEntryKeys = ref(new Set<string>())
const sakuraArrivals = useSakuraArrivals(() => isLoggedIn.value && !simpleMode.value && !contextId.value)
watch([timelineEntries, simpleMode], ([entries, simple], [previous, wasSimple]) => {
  animatedEntryKeys.value = new Set()
  if (simple !== wasSimple || !previous?.length || loading.value || loadingMore.value || contextId.value) return
  if (chatStyle.value === 'modern' && !followingLatest.value) return
  // 翻阅经典模式的历史记录时不扩张布局，避免阅读位置受到动画干扰。
  if (chatStyle.value === 'classic' && typeof document !== 'undefined') {
    const list = document.querySelector('.cr-classic-list')
    if (list && list.getBoundingClientRect().top < -100) return
  }
  const previousKeys = new Set(previous.map(entry => entry.key))
  const newestTime = Math.max(...previous.map(entry => entry.time))
  animatedEntryKeys.value = new Set(entries
    .filter(entry => !previousKeys.has(entry.key) && entry.time >= newestTime)
    .slice(-10).map(entry => entry.key))
})

watch([latestVisibleKey, simpleMode], async ([key, simple], [previous, wasSimple]) => {
  const el = scroller.value
  if (!el || simple !== wasSimple) return
  if (!key) { hasNewMessages.value = false; return }
  // Measure against the previous layout before Vue inserts the new message.
  const follow = !previous || followingLatest.value
  await nextTick()
  if (el !== scroller.value || key !== latestVisibleKey.value) return
  if (follow && followingLatest.value) scrollFollow.refresh()
  else if (timelineEntries.value.some(entry => entry.key === previous)) hasNewMessages.value = true
})

function scrollBottom() {
  scrollFollow.jump()
  hasNewMessages.value = false
}

watch(
  () => visibleMessages.value.find(message => message.oId === sentMessageId.value)?.oId,
  (id) => {
    if (!id) return
    sentMessageId.value = ''
    if (chatStyle.value === 'modern') scrollBottom()
    else (document.getElementById(`chatroom${id}`) || document.querySelector(`[data-repeat-messages~="${id}"]`))?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)

function revealComposer() {
  composerRef.value?.reveal()
}

function composedContent() {
  return [draft.value, ...breezemoonQuotes.value.map(breezemoonQuoteMarkdown)].filter(Boolean).join('\n\n')
}

async function submit() {
  const content = composedContent()
  const replyToMessageId = quote.value?.messageId
  if ((!content.trim() && !replyToMessageId) || quoteBusy.value) return
  const reader=JSON.stringify([getAuthContextVersion(),!!accessToken.value,account.value?.oId||''])
  if(await chat.send(content, replyToMessageId)&&reader===JSON.stringify([getAuthContextVersion(),!!accessToken.value,account.value?.oId||'']))acceptConfirmed(content.trim(), replyToMessageId)
}

function acceptConfirmed(content: string, replyToMessageId?: string) {
  if (composedContent().trim() !== content || quote.value?.messageId !== replyToMessageId || quoteBusy.value) return
  draft.value = ''
  breezemoonQuotes.value = []
  clearQuote()
  sentMessageId.value = publication.receipt?.id ?? ''
}

async function quoteMessage(msg:{oId:string}){
 await readQuote(msg.oId)
 if(quote.value?.messageId!==msg.oId)return
 await nextTick()
 if(quote.value?.messageId===msg.oId)composerRef.value?.reveal()
}

function quoteBreezemoon(source: BreezemoonQuoteSource) {
  if (!composerRef.value || !isLoggedIn.value) return
  const entry = createBreezemoonQuote(source, window.location.origin)
  if (!entry) return
  if (!breezemoonQuotes.value.some(quote => quote.href === entry.href)) breezemoonQuotes.value.push(entry)
  revealComposer()
}

function removeComposerQuote(href: string) {
  if (composerQuotes.value[0]?.kind === 'message' && composerQuotes.value[0].href === href) {
    clearQuote()
    return
  }
  breezemoonQuotes.value = breezemoonQuotes.value.filter(quote => quote.href !== href)
}

provide('quoteBreezemoonInChat', { enabled: isLoggedIn, insert: quoteBreezemoon })

function onBreezemoonDragOver(event: DragEvent) {
  if (event.dataTransfer?.types.includes('application/x-fishpi-breezemoon')) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
}

function onBreezemoonDrop(event: DragEvent) {
  const payload = event.dataTransfer?.getData('application/x-fishpi-breezemoon')
  if (!payload) return
  event.preventDefault()
  event.stopPropagation()
  try {
    const source = JSON.parse(payload) as Partial<BreezemoonQuoteSource> | null
    if (source && typeof source.id === 'string' && typeof source.userName === 'string'
      && typeof source.nickname === 'string' && typeof source.excerpt === 'string') {
      quoteBreezemoon({ id: source.id, userName: source.userName, nickname: source.nickname, excerpt: source.excerpt })
    }
  } catch { /* Ignore malformed drag data. */ }
}

function insertPaint(md: string) {
  if (!syncComposer()) return false
  draft.value += (draft.value && !draft.value.endsWith('\n') ? '\n' : '') + md
  return true
}

function onModernScroll() {
  const el = scroller.value
  if (!el) return
  if (followingLatest.value) hasNewMessages.value = false
  else if (el.scrollTop <= 50) void loadOlder()
}

async function loadOlder() {
  const el = scroller.value
  if (!el || loading.value || loadingMore.value || !hasMore.value) return
  scrollFollow.pause()
  const first = firstVisibleId.value
  const anchor = first && document.getElementById(`chatroom${first}`)
  const offset = anchor && anchor.getBoundingClientRect().top - el.getBoundingClientRect().top
  await chat.loadMore()
  await nextTick()
  if (el === scroller.value && anchor && anchor.isConnected && first !== firstVisibleId.value && typeof offset === 'number') {
    el.scrollTop += anchor.getBoundingClientRect().top - el.getBoundingClientRect().top - offset
  }
}

function useTopic() {
  if (!syncComposer()) return
  // 用斜体行内代码引用话题，动态分隔符兼容话题本身含反引号。
  const topic = discuss.value.trim()
  if (!topic) return
  const fence = '`'.repeat(Math.max(0, ...(topic.match(/`+/g) || []).map(value => value.length)) + 1)
  draft.value += ` *${fence}# ${topic} #${fence}* `
}

function syncComposer() {
  const value = composerRef.value?.flush()
  if (value === null) return false
  if (value !== undefined) draft.value = value
  return true
}

function toggleChatStyle() {
  if (!syncComposer()) return
  chat.toggleChatStyle()
}

function clearScreen() {
  chat.clearScreen()
}
</script>

<template>
  <div ref="room" class="cr-page" :class="`theme-${chatStyle}`">
    <p v-if="isLoggedIn && chat.topicError" role="alert">{{ chat.topicError }} <button type="button" class="btn small" @click="timeline.readTopic">重试话题</button></p>
    <p v-if="quoteErr" role="alert">{{ quoteErr }}</p>
    <div v-if="!isLoggedIn" class="chat-login-hint" role="status">
      <template v-if="startup.error">
        {{ startup.error }}
        <button type="button" class="btn small" :disabled="startup.pending" @click="startup.start(router)">重试恢复登录</button>
      </template>
      <span v-else-if="!composerReady || !auth.initialized">正在恢复登录状态…</span>
      <RouterLink v-else :to="loginLink" class="login-link">登录后查看消息并参与聊天</RouterLink>
    </div>
    <!-- ==================== 版本 A: 经典版本 (Classic，对齐现网 chat-room.ftl) ==================== -->
    <div v-else-if="chatStyle === 'classic'" class="cr-classic-layout fp-sidebar-layout">
      <main class="cr-classic-main">
        <div class="cr-classic-card" :class="{'composer-below': !composerAtTop}">
          <template v-for="part in roomSections" :key="part">
          <section v-if="part === 'composer'" :ref="setClassicComposerArea" class="cr-classic-reply" @dragover.capture="onBreezemoonDragOver" @drop.capture="onBreezemoonDrop">
            <ChatPublicationRecovery @confirmed="acceptConfirmed" />
            <ChatRevokeRecovery />
            <ChatComposer
              :height="100"
              :resize-edge="composerAtTop ? 'bottom' : 'top'"
              v-if="composerReady && isLoggedIn"
              :ref="setComposerRef"
              v-model="draft"
              :cache-id="account?.oId?`chatContent:${account.oId}`:''"
              placeholder="说点什么吧！"
              :sending="sending" :chat-send-shortcut="chatPreferences.sendShortcut"
              :disabled="!!publication.pending"
              :allow-empty="Boolean(quote) || breezemoonQuotes.length > 0"
              @submit="submit"
            >
              <template #top>
                <ChatQuotePreview :quotes="composerQuotes" @remove="removeComposerQuote" />
              </template>
              <template #tools>
                <button v-for="tool in chatTools" :key="tool.id" type="button" class="composer-tool-btn" :class="{'is-active':toolOpen(tool.id)}" :title="tool.title" :aria-label="tool.title" :aria-expanded="toolOpen(tool.id)" aria-haspopup="dialog" @click="togglePanel(tool.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="tool.path" /></svg><span>{{ tool.label }}</span>
                </button>
                <ChatConnectionStatus />
              </template>
              <template #inline-context>
                <div class="classic-topic-pill" :title="discuss">
                  <button type="button" class="topic-quote" :title="discuss || '引用话题'" aria-label="引用话题" :aria-description="discuss" :disabled="!discuss" @click="useTopic">
                    <span class="topic-hash" aria-hidden="true">#</span>
                    <span class="topic-text">{{ discuss || '聊点什么？' }}</span>
                  </button>
                  <button type="button" class="topic-action-btn" title="编辑话题" aria-label="编辑话题" :aria-expanded="editingTopic" @click="editingTopic = !editingTopic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 4 5 5 M4 20l5-1L21 7l-4-4L5 15l-1 5Z" /></svg></button>
                </div>
              </template>
              <template #actions>
                <button type="button" class="classic-btn style-toggle toolbar-icon" aria-label="切换到简约模式" title="切换到简约模式" @click="toggleChatStyle">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18M8 8h8"/></svg>
                </button>
                <button type="button" class="classic-btn toolbar-icon" title="清屏，保留最近 10 条消息" aria-label="清屏，保留最近 10 条消息" @click="clearScreen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m14 3 7 7-10 10H5l-3-3L14 3ZM8 9l7 7M11 20h11"/></svg></button>
              </template>
            </ChatComposer>

            <!-- 话题编辑展开表单 -->
            <ChatTopicEditor v-if="editingTopic" @close="editingTopic=false" />
            <ChatTopicRecovery />


            <div v-if="isLoggedIn" class="classic-online-bar" aria-label="在线成员" role="region">
              <ChatOnlineList avatars-only />
            </div>
            <span v-if="error" class="top-error-tip" role="alert">{{ error }} <button v-if="!messages.length" class="cr-top-btn" type="button" :disabled="loading" @click="chat.refreshMessages">重试</button></span>
          </section>

          <ChatContextPanel v-else-if="contextId" :ref="setContextPanel" :message-id="contextId" reverse @close="closeContext" @latest="latestFromContext" />
          <section v-else class="cr-classic-list">
            <FpLoading v-if="(loading || chat.connecting) && !messages.length" />
            <p v-else-if="messages.length && !timelineEntries.length" class="empty-hint">当前消息已被屏蔽或移入隐藏会话</p>
            <p v-else-if="!error && !timelineEntries.length" class="empty-hint">暂无消息，打破宁静发一条吧！</p>

            <ChatRepeatList :entries="timelineEntries" :own-name="me" reverse v-slot="{ entry, alignSelf }">
            <ChatMessageEntry :key="entry.key" :animate="animatedEntryKeys.has(entry.key)">
              <ChatRoomNotice v-if="entry.notice" :notice="entry.notice" />
              <ChatBubble
                v-else-if="entry.message"
                :id="`chatroom${entry.message.oId}`"
                :user-id="entry.message.userOId"
                :user-name="entry.message.userName"
                :nickname="entry.message.userNickname"
                vip-nickname
                chatroom
                :standalone="Boolean(entry.message.redPacket || entry.message.card)" :envelope="entry.message.envelope"
                :avatar="entry.message.userAvatarURL"
                :medals="entry.message.sysMetal"
                :appearance="entry.message.appearance"
                :animate-sakura="sakuraArrivals.has(entry.message.oId)"
                :tail="entry.message.tail" :pet-status="entry.message.petStatus" :message-id="entry.message.oId"
                :time="entry.message.time"
                :client="entry.message.client"
                :html="entry.message.html || ''"
                :source="entry.message.content"
                :self="entry.message.userName === me"
                :align-self="alignSelf"
              >
                <ChatRedPacketCard v-if="entry.message.redPacket" :packet="entry.message.redPacket" :packet-id="entry.message.oId" />
                <ChatCard v-else-if="entry.message.card" :card="entry.message.card" />
                <template #reactions>
                  <V3ReactionBar kind="chat" :target-id="entry.message.oId" :initial-state="entry.message.reactions" :reactions-unavailable="entry.message.reactionsUnavailable" :initial-read-started="entry.message.reactionReadStarted" />
                </template>
                <template #repeat>
                  <ChatRepeatAction v-if="!entry.message.redPacket && !entry.message.card" :content="entry.message.content" />
                </template>
                <template #actions>
                  <ChatRevokeAction :id="entry.message.oId" :author-id="entry.message.userOId" :red-packet="!!entry.message.redPacket" />
                  <template v-if="!entry.message.redPacket && accessToken">
                    <button type="button" title="引用消息" :disabled="quoteBusy === entry.message.oId" @click="quoteMessage(entry.message!)">
                      {{ quoteBusy === entry.message.oId ? '…' : '引用' }}
                    </button>
                  </template>
                  <ReportDialog compact v-if="entry.message.userOId !== auth.account?.oId && auth.accessToken" :data-id="entry.message.oId" :data-type="3" />
                </template>
              </ChatBubble>
            </ChatMessageEntry>
            </ChatRepeatList>

            <!-- 底部查看更早记录 -->
            <div class="classic-load-bottom">
              <button
                v-if="hasMore && messages.length"
                :ref="setClassicHistoryEnd"
                type="button"
                class="classic-more-btn"
                :disabled="loadingMore"
                @click="chat.loadMore"
              >
                {{ loadingMore ? '加载中…' : '查看更早记录' }}
              </button>
              <span v-else-if="messages.length" class="no-more-tip">已加载全部历史消息</span>
            </div>
          </section>
          </template>
        </div>
      </main>

      <!-- 经典版右侧边栏（自然流式排布） -->
      <aside class="cr-sidebar-col classic-sidebar">
        <ChatSidebar />
      </aside>
    </div>

    <!-- ==================== 版本 B: 现代气泡版本 (Modern，对齐现网 chat-room-2.ftl) ==================== -->
    <div v-else class="cr-modern-layout fp-sidebar-layout">
      <section class="cr-modern-main">
        <!-- 顶部操作栏 -->
        <header class="cr-header">
          <ChatConnectionStatus />

          <div class="cr-header-right">
            <span v-if="error" class="top-error-tip" role="alert">{{ error }} <button v-if="!messages.length" class="cr-top-btn" type="button" :disabled="loading" @click="chat.refreshMessages">重试</button></span>
            <button
              type="button"
              class="cr-top-btn style-toggle"
              title="切换到经典模式（新消息在最上）"
              @click="toggleChatStyle"
            >
              经典模式
            </button>
            <button v-if="isLoggedIn" type="button" class="cr-top-btn" @click="clearScreen">
              清屏置底
            </button>
            <span class="online-indicator">可见 <b>{{ onlineTotal===null?'—':onlineTotal }}</b></span>
          </div>
        </header>

        <template v-for="part in roomSections" :key="part">
        <ChatContextPanel v-if="part === 'messages' && contextId" :ref="setContextPanel" :message-id="contextId" contained @close="closeContext" @latest="latestFromContext" />
        <div v-else-if="part === 'messages'" :ref="setScroller" class="chat-messages-scroll" tabindex="0" aria-label="聊天室消息">
          <button
            v-if="hasMore && messages.length"
            type="button"
            class="more-btn"
            :disabled="loadingMore"
            @click="loadOlder"
          >
            {{ loadingMore ? '加载中…' : '查看更早记录' }}
          </button>

          <FpLoading v-if="(loading || chat.connecting) && !messages.length" />
          <p v-else-if="messages.length && !timelineEntries.length" class="empty-hint">当前消息已被屏蔽或移入隐藏会话</p>
          <p v-else-if="!error && !timelineEntries.length" class="empty-hint">暂无新消息，快来打破宁静吧！</p>

          <div class="messages-container">
            <ChatRepeatList :entries="timelineEntries" :own-name="me" v-slot="{ entry, alignSelf }">
            <ChatMessageEntry :key="entry.key" :animate="animatedEntryKeys.has(entry.key)">
              <ChatRoomNotice v-if="entry.notice" :notice="entry.notice" />
              <ChatBubble
                v-else-if="entry.message"
                :id="`chatroom${entry.message.oId}`"
                :user-id="entry.message.userOId"
                :user-name="entry.message.userName"
                :nickname="entry.message.userNickname"
                vip-nickname
                chatroom
                :standalone="Boolean(entry.message.redPacket || entry.message.card)" :envelope="entry.message.envelope"
                :avatar="entry.message.userAvatarURL"
                :medals="entry.message.sysMetal"
                :appearance="entry.message.appearance"
                :animate-sakura="sakuraArrivals.has(entry.message.oId)"
                :tail="entry.message.tail" :pet-status="entry.message.petStatus" :message-id="entry.message.oId"
                :time="entry.message.time"
                :client="entry.message.client"
                :html="entry.message.html || ''"
                :source="entry.message.content"
                :self="entry.message.userName === me"
                :align-self="alignSelf"
              >
                <ChatRedPacketCard v-if="entry.message.redPacket" :packet="entry.message.redPacket" :packet-id="entry.message.oId" />
                <ChatCard v-else-if="entry.message.card" :card="entry.message.card" />
                <template #reactions>
                  <V3ReactionBar kind="chat" :target-id="entry.message.oId" :initial-state="entry.message.reactions" :reactions-unavailable="entry.message.reactionsUnavailable" :initial-read-started="entry.message.reactionReadStarted" />
                </template>
                <template #repeat>
                  <ChatRepeatAction v-if="!entry.message.redPacket && !entry.message.card" :content="entry.message.content" />
                </template>
                <template #actions>
                  <ChatRevokeAction :id="entry.message.oId" :author-id="entry.message.userOId" :red-packet="!!entry.message.redPacket" />
                  <template v-if="!entry.message.redPacket && accessToken">
                    <button type="button" title="引用消息" :disabled="quoteBusy === entry.message.oId" @click="quoteMessage(entry.message!)">
                      {{ quoteBusy === entry.message.oId ? '…' : '引用' }}
                    </button>
                  </template>
                  <ReportDialog compact v-if="entry.message.userOId !== auth.account?.oId && auth.accessToken" :data-id="entry.message.oId" :data-type="3" />
                </template>
              </ChatBubble>
            </ChatMessageEntry>
            </ChatRepeatList>
          </div>

        </div>

        <div v-else class="cr-composer-panel" :class="{'composer-above': composerAtTop}" @dragover.capture="onBreezemoonDragOver" @drop.capture="onBreezemoonDrop">
          <button v-if="!followingLatest && !contextId" type="button" class="cr-top-btn jump-latest" @click="scrollBottom">{{ hasNewMessages ? '↓ 查看新消息' : '↓ 回到最新消息' }}</button>
          <div v-if="composerReady && isLoggedIn" class="composer-inner">
            <ChatPublicationRecovery @confirmed="acceptConfirmed" />
            <ChatRevokeRecovery />
            <ChatComposer
              adaptive-height
              :height="150"
              :resize-edge="composerAtTop ? 'bottom' : 'top'"
              :ref="setComposerRef"
              v-model="draft"
              :cache-id="account?.oId?`chatContent:${account.oId}`:''"
              placeholder="说点什么吧！"
              :sending="sending" :chat-send-shortcut="chatPreferences.sendShortcut"
              :disabled="!!publication.pending"
              :allow-empty="Boolean(quote) || breezemoonQuotes.length > 0"
              @submit="submit"
            >
              <template #top>
                <ChatQuotePreview :quotes="composerQuotes" @remove="removeComposerQuote" />
              </template>
              <template #tools>
                <button v-for="tool in chatTools" :key="tool.id" type="button" class="composer-tool-btn" :class="{'is-active':toolOpen(tool.id)}" :title="tool.title" :aria-label="tool.title" :aria-expanded="toolOpen(tool.id)" aria-haspopup="dialog" @click="togglePanel(tool.id)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="tool.path" /></svg><span>{{ tool.label }}</span>
                </button>
              </template>
              <template #inline-context>
                <div class="classic-topic-pill" :title="discuss">
                  <button type="button" class="topic-quote" :title="discuss || '引用话题'" aria-label="引用话题" :aria-description="discuss" :disabled="!discuss" @click="useTopic">
                    <span class="topic-hash" aria-hidden="true">#</span>
                    <span class="topic-text">{{ discuss || '聊点什么？' }}</span>
                  </button>
                  <button type="button" class="topic-action-btn" title="编辑话题" aria-label="编辑话题" :aria-expanded="editingTopic" @click="editingTopic = !editingTopic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 4 5 5 M4 20l5-1L21 7l-4-4L5 15l-1 5Z" /></svg></button>
                </div>
              </template>
            </ChatComposer>

            <!-- 话题编辑表单 -->
            <ChatTopicEditor v-if="editingTopic" @close="editingTopic=false" />
            <ChatTopicRecovery />

          </div>

        </div>
        </template>
      </section>

      <!-- 现代版右侧侧边栏（内部滚动） -->
      <aside class="cr-sidebar-col modern-sidebar">
        <ChatSidebar />
      </aside>
    </div>

    <button v-if="isLoggedIn && chatStyle === 'classic' && classicComposerAboveView && !contextId" type="button" class="cr-top-btn classic-jump-latest" @click="latestFromContext">↑ 回到最新消息</button>
    <button
      v-if="composerReady && isLoggedIn && (chatStyle === 'modern' || classicComposerAboveView)"
      type="button"
      class="composer-return"
      aria-label="回到输入框"
      title="回到输入框"
      @click="revealComposer"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 15h4v6h6v-6h4l-7-8zM4 3h16v2H4z" /></svg>
    </button>

    <ChatToolDialog v-if="isLoggedIn" :tool="activeTool" :insert-paint="insertPaint" @close="activeTool=''" />
  </div>
</template>

<style scoped lang="scss">
.chat-login-hint {
  padding: 36px 16px;
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius);
  background: var(--fp-card);
  text-align: center;
  color: var(--fp-muted);
}

:deep(video),
:deep(iframe) {
  max-width: min(320px, 100%) !important;
  max-height: 200px !important;
  border-radius: 6px;
}

:deep(pre) {
  max-width: 100%;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--fp-bg);
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 12px;
}

/* =========================================================
   版本 A：经典版本（Classic，对齐现网 chat-room.ftl）
   ========================================================= */
.cr-classic-main {
  min-width: 0;
}

/* 统一的外层卡片（.module） */
.cr-classic-card {
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius);
  box-shadow: var(--fp-card-shadow);
}

/* 输入区域 */
.cr-classic-reply {
  padding: 16px var(--fp-panel-padding) 12px;
}
.composer-below .cr-classic-reply {
  position: sticky;
  bottom: 0;
  z-index: 5;
  border-top: 1px solid var(--fp-border);
  background: var(--fp-card);
  border-radius: 0 0 var(--fp-panel-radius) var(--fp-panel-radius);
}
.composer-below .cr-classic-list { border-top: 0; }

.classic-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  min-height: 34px; padding: 6px 10px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--fp-muted); font-size: 12px; cursor: pointer;
  transition: background-color .16s, color .16s;
  &:hover { background: var(--fp-hover); color: var(--fp-title); }
  &.style-toggle { background: var(--fp-surface-subtle,var(--fp-bg)); color: var(--fp-text); }
}

.cr-classic-reply :deep(.composer),
.cr-composer-panel :deep(.composer) {
  scroll-margin-top: calc(var(--fp-nav-h, 58px) + 12px);
  scroll-margin-bottom: max(12px, env(safe-area-inset-bottom));
}

.login-link {
  color: var(--fp-accent);
  font-weight: 600;
  text-decoration: underline;
  margin: 0 4px;
}

/* 工具栏与操作行（经典版） */

.toolbar-icon { width: 34px; height: 34px; padding: 7px !important; display: inline-flex; align-items: center; justify-content: center; svg { width: 18px; height: 18px; } }
.composer-tool-btn {
  span { display: none; }
  display: inline-flex; align-items: center; gap: 0; min-height: 34px; padding: 6px 8px;
  background: transparent; border: 1px solid transparent; color: var(--fp-muted); border-radius: 8px;
  font-size: 12px; cursor: pointer; transition: background-color .16s, color .16s;
  svg { width: 17px; height: 17px; flex: none; }
  &:hover { background: var(--fp-hover); color: var(--fp-title); }
  &.is-active { background: var(--fp-accent-soft,var(--fp-hover)); color: var(--fp-accent); }
}
.classic-topic-pill {
  display: flex; align-items: center; gap: 2px; min-width: 0; width: fit-content; max-width: 100%; margin-inline: 0; box-sizing: border-box;
  padding: 2px 3px 2px 8px; border: 1px solid color-mix(in srgb, var(--fp-accent) 22%, var(--fp-border)); border-radius: 9px;
  background: color-mix(in srgb, var(--fp-accent) 5%, var(--fp-card)); font-size: 12px;
}
.topic-quote {
  display: inline-flex; align-items: center; gap: 6px; min-width: 0; padding: 4px 2px; border: 0;
  background: transparent; font: inherit; color: var(--fp-text); cursor: pointer; text-align: left;
  .topic-hash { color: var(--fp-accent); font-size: 15px; font-weight: 600; flex: none; }
  .topic-text { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.6; }
  &:hover { color: var(--fp-accent); }
  &:disabled { cursor: default; }
}
.topic-action-btn {
  display: inline-flex; align-items: center; justify-content: center; flex: none; width: 26px; height: 26px;
  background: transparent; border: 0; border-radius: 6px; cursor: pointer; font-size: 16px; color: var(--fp-muted);
  svg { width: 14px; height: 14px; }
  &:hover, &[aria-expanded='true'] { background: var(--fp-hover); color: var(--fp-accent); }
}
@media(max-width:600px){.composer-tool-btn { padding: 6px 10px; gap: 0; span { display: none; } }}
@container chat-composer (max-width: 600px) {
  .classic-topic-pill { gap: 6px; }
}

.classic-online-bar {
  margin-top: 12px;
  border-top: 1px dashed var(--fp-border);
}

/* 下方消息列表 */
.cr-classic-list {
  scroll-margin-top: calc(var(--fp-nav-h, 58px) + 12px);
  border-top: 1px solid var(--fp-border);
  padding: 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* =========================================================

/* 消息气泡框 */

/* 气泡尖角 */

/* 经典版底部加载更多 */
.classic-load-bottom {
  display: flex;
  justify-content: center;
  align-items: center;
  padding-top: 16px;
  border-top: 1px dashed var(--fp-border);
}

.classic-more-btn {
  padding: 6px 20px;
  font-size: 12px;
  background: var(--fp-hover);
  border: 1px solid var(--fp-border);
  color: var(--fp-title);
  border-radius: 16px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.classic-more-btn:hover {
  border-color: var(--fp-accent);
  color: var(--fp-accent);
}

.no-more-tip {
  color: var(--fp-muted);
  font-size: 12px;
}

.classic-sidebar {
  position: sticky;
  top: calc(var(--fp-nav-h) + var(--fp-page-top));
  max-height: calc(100dvh - var(--fp-nav-h) - 2 * var(--fp-page-top));
  overflow-y: auto;
  scrollbar-width: thin;
  overflow-anchor: none;
}

/* =========================================================
   版本 B：现代气泡版本 (Modern，对齐现网 chat-room-2.ftl)
   ========================================================= */
.cr-page.theme-modern {
  --cr-viewport-space: calc(100dvh - var(--fp-nav-h) - var(--fp-page-top));
  display: flex;
  flex-direction: column;
  height: calc(var(--cr-viewport-space) - 16px);
}

.cr-modern-layout {
  flex: 1;
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
  padding-bottom: 8px;
}

.cr-modern-main {
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-panel-radius);
  box-shadow: var(--fp-card-shadow);
  position: relative;
}

.modern-sidebar {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: var(--fp-border) transparent;
  overflow-anchor: none;
}

.modern-sidebar::-webkit-scrollbar {
  width: 5px;
}

.modern-sidebar::-webkit-scrollbar-thumb {
  background: var(--fp-border);
  border-radius: 3px;
}

.cr-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 16px;
  border-bottom: 1px solid var(--fp-border);
  background: var(--fp-card);
  flex-shrink: 0;
}

.cr-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cr-top-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: var(--fp-bg);
  border: 1px solid var(--fp-border);
  color: var(--fp-title);
  border-radius: 4px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.cr-top-btn:hover {
  background: var(--fp-hover);
  border-color: var(--fp-accent);
  color: var(--fp-accent);
}

.cr-top-btn.style-toggle {
  background: var(--fp-hover);
  border-color: var(--fp-accent);
  color: var(--fp-accent);
  font-weight: 600;
}

.online-indicator {
  font-size: 13px;
  color: var(--fp-muted);
}

.online-indicator b {
  color: var(--fp-accent);
}

.top-error-tip {
  color: #e74c3c;
  font-size: 12px;
}

.top-packet-tip {
  color: #e59230;
  font-size: 12px;
}

/* 现代消息滚动区域 */
.chat-messages-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-anchor: none;
  scroll-behavior: auto;
  padding: 16px 24px;
  display: flex;
  flex-direction: column;
}

.more-btn {
  align-self: center;
  margin-bottom: 14px;
  padding: 4px 14px;
  font-size: 12px;
  background: var(--fp-hover);
  border: 1px solid var(--fp-border);
  color: var(--fp-muted);
  border-radius: 12px;
  cursor: pointer;
}

.more-btn:hover {
  color: var(--fp-accent);
  border-color: var(--fp-accent);
}

.empty-hint {
  text-align: center;
  padding: 40px 0;
  color: var(--fp-muted);
  font-size: 13px;
}

.messages-container {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 两种模式共用居中的阅读宽度，编辑器和消息滚动容器仍铺满主栏。 */
.cr-classic-list > .repeat-list,
.messages-container {
  width: 100%;
  max-width: 880px;
  min-width: 0;
  margin-inline: auto;
}

@media (max-width: 600px) {
  .cr-classic-list,
  .chat-messages-scroll {
    padding-inline: 12px;
  }
}

.composer-return {
  position: fixed;
  right: max(16px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  z-index: 20;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: var(--fp-card);
  box-shadow: var(--fp-card-shadow);
  color: var(--fp-text);
  cursor: pointer;
}
.composer-return:hover { background: var(--fp-hover); }
.composer-return svg { width: 18px; height: 18px; }
.jump-latest { position: absolute; right: 16px; bottom: calc(100% + 8px); }
.classic-jump-latest {
  position: fixed;
  bottom: max(20px, env(safe-area-inset-bottom));
  right: calc(max(16px, env(safe-area-inset-right)) + 52px);
  z-index: 20;
  background: var(--fp-card);
  box-shadow: var(--fp-card-shadow);
}
/* 让工具栏菜单可以超出编辑器，同时避免内部背景盖住聚焦描边的圆角。 */
.cr-classic-reply :deep(.vditor:not(.vditor--fullscreen)),
.cr-composer-panel :deep(.vditor:not(.vditor--fullscreen)) {
  overflow: visible;
  > .vditor-toolbar { border-radius: 7px 7px 0 0; }
  > .vditor-content :is(.vditor-sv, .vditor-ir > pre, .vditor-wysiwyg > pre, .vditor-preview) {
    border-radius: 0 0 7px 7px;
  }
}
.cr-composer-panel:not(.composer-above) :deep(.vditor:not(.vditor--fullscreen) .vditor-toolbar__item > .vditor-panel--arrow),
.composer-below .cr-classic-reply :deep(.vditor:not(.vditor--fullscreen) .vditor-toolbar__item > .vditor-panel--arrow) {
  top: auto;
  bottom: 100%;
  margin-bottom: 6px;
}

/* 现代版吸底输入区域 */
.cr-composer-panel {
  position: relative;
  border-top: 1px solid var(--fp-border);
  background: var(--fp-card);
  padding: 12px 16px;
  flex-shrink: 0;
}
.cr-composer-panel.composer-above {
  z-index: 1;
  border-top: 0;
  border-bottom: 1px solid var(--fp-border);
}
.composer-above .jump-latest { top: calc(100% + 8px); bottom: auto; }

.composer-inner {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 辅助表单与画板 */
.pop-sub-form {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 10px;
  background: var(--fp-hover);
  border-radius: 6px;
  font-size: 12px;
  flex-wrap: wrap;
}

.pop-sub-form input,
.pop-sub-form select {
  border: 1px solid var(--fp-border);
  background: var(--fp-card);
  color: var(--fp-text);
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 12px;
}

.pop-btn {
  border: 0;
  padding: 4px 10px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.pop-btn.green {
  background: var(--fp-accent);
  color: #fff;
}

.pop-btn.ghost {
  background: transparent;
  border: 1px solid var(--fp-border);
  color: var(--fp-muted);
}

.barrage-cost-hint {
  font-size: 11px;
  color: var(--fp-muted);
}

/* =========================================================
   弹窗与浮层
   ========================================================= */

.packet-detail-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 240px;
  overflow-y: auto;
}

.packet-detail-list li {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid var(--fp-border);
  font-size: 13px;
}

.packet-detail-list .money {
  color: var(--fp-accent);
  font-weight: 600;
}

/* 响应式适配 */
@media (max-width: 960px) {
  .classic-sidebar {
    position: static;
    max-height: none;
    overflow: visible;
  }

  .cr-page.theme-modern {
    display: block;
    height: auto;
  }

  .cr-modern-layout {
    grid-template-rows: none;
  }

  .cr-modern-main {
    height: calc(var(--cr-viewport-space) - 12px);
  }

  .cr-composer-panel :deep(.bar) {
    padding-right: calc(52px + env(safe-area-inset-right));
  }

  .modern-sidebar {
    height: auto;
  }
}
</style>
