<script setup lang="ts">
import { useChatScrollFollow } from '@/composables/useChatScrollFollow'
import { useUpdateGuard } from '@/updates/drafts'
import { useSakuraArrivals } from '@/composables/useSakuraArrivals'
import { useChatQuoteNavigation } from '@/composables/useChatQuoteNavigation'
import { useChatMessageSource } from '@/composables/useChatMessageSource'
import {getAuthContextVersion} from '@/api/http'
import { computed, nextTick, onUnmounted, provide, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { CHAT_MENTION, chatMentionText } from '@/chat/mention'
import { CHAT_QUICK_QUOTE } from '@/chat/messageShortcuts'
import ChatQuotePreview from '@/components/chat/ChatQuotePreview.vue'
import { chatMessageQuotePreview } from '@/utils/chatQuote'
import ChatRepeatList from '@/components/chat/ChatRepeatList.vue'
import ChatRepeatAction from '@/components/chat/ChatRepeatAction.vue'
import ChatBubble from '@/components/ChatBubble.vue'
import ChatRedPacketCard from '@/components/chat/ChatRedPacketCard.vue'
import ChatCard from '@/components/ChatCard.vue'
import ChatComposer from '@/components/ChatComposer.vue'
import FpLoading from '@/components/FpLoading.vue'
import ChatRevokeAction from '@/components/chat/ChatRevokeAction.vue'
import ChatRevokeRecovery from '@/components/chat/ChatRevokeRecovery.vue'
import ChatPublicationRecovery from '@/components/chat/ChatPublicationRecovery.vue'
import {useV3ChatPublicationStore} from '@/stores/v3ChatPublication'
import V3PrivateMessages from '@/components/chat/V3PrivateMessages.vue'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { matchesChatSendShortcut } from '@/utils/chatSendShortcut'
import { useChatPreferencesStore } from '@/stores/chatPreferences'
import { useChatFilterStore } from '@/stores/chatFilter'
import { usePrivateInboxStore } from '@/stores/privateInbox'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const auth = useAuthStore()
const chat = useChatStore(),publication=useV3ChatPublicationStore()
const chatFilter = useChatFilterStore()
const chatPreferences = useChatPreferencesStore()
const whispers = usePrivateInboxStore()
const route = useRoute()
const { account } = storeToRefs(auth)
const {inboxPeer,inboxPeerId}=storeToRefs(whispers)
const privateFullId=ref('')
const {
  messages: roomMessages,
  connected: roomConnected,
  connecting: roomConnecting,
  loading: roomLoading,
  error: roomError,
  sending: roomSending,
  hasMore: roomHasMore,
  loadingMore: roomLoadingMore,
} = storeToRefs(chat)
const CHATROOM_PEER = '__fishpi_chatroom__'
const CHATROOM_LABEL = '聊天室'
const selectedPeer = ref('__private__')
const draft = ref('')
const roomComposer = ref<InstanceType<typeof ChatComposer> | null>(null)
const roomInput = ref<HTMLTextAreaElement | null>(null)
const isChatroomSelected = computed(() => selectedPeer.value === CHATROOM_PEER)
const roomInputAvailable = () => props.modelValue && isChatroomSelected.value &&
  !!auth.accessToken && !publication.pending && !!(roomComposer.value || roomInput.value)
provide(CHAT_MENTION, {
  enabled: roomInputAvailable,
  insert: userName => {
    const text = chatMentionText(userName)
    if (!roomInputAvailable() || !text) return
    if (roomComposer.value) {
      roomComposer.value.insert(text)
      roomComposer.value.focus()
    } else if (roomInput.value) {
      const input = roomInput.value
      const start = input.selectionStart
      const end = input.selectionEnd
      draft.value = draft.value.slice(0, start) + text + draft.value.slice(end)
      void nextTick(() => { input.focus(); input.setSelectionRange(start + text.length, start + text.length) })
    }
  },
})
const { quote, quoteBusy, quoteErr, quoteMessage: readQuote, clearQuote } = useChatMessageSource()
useUpdateGuard('chat', () => !!draft.value.trim() || !!quote.value)
const roomQuotes = computed(() => quote.value ? [chatMessageQuotePreview(quote.value)] : [])
const roomIdentity = computed(() => JSON.stringify([getAuthContextVersion(), !!auth.accessToken, account.value?.oId || '']))
function canQuote(messageId: string) {
  return roomInputAvailable() && !!account.value?.oId && !roomSending.value && quoteBusy.value !== messageId
}
async function quoteRoomMessage(messageId: string) {
  if (!canQuote(messageId)) return
  await readQuote(messageId)
  if (quote.value?.messageId !== messageId) return
  await nextTick()
  if (quote.value?.messageId !== messageId || !canQuote(messageId)) return
  if (roomComposer.value) roomComposer.value.reveal()
  else roomInput.value?.focus({ preventScroll: true })
}
provide(CHAT_QUICK_QUOTE, { enabled: canQuote, quote: quoteRoomMessage })
const sakuraArrivals = useSakuraArrivals(() => props.modelValue && isChatroomSelected.value && !chatPreferences.simpleMode)
const roomRepeatEntries = computed(() => visibleRoomMessages.value.map(message => ({ key: message.oId, message })))
const visibleRoomMessages = computed(() => roomMessages.value.filter((line) => chatFilter.modeFor(line) === 'show'))
const canSend = computed(() => Boolean(draft.value.trim() || quote.value) && !roomSending.value && !publication.pending && !quoteBusy.value)
function onCompactComposerKeydown(event: KeyboardEvent) {
  if (!matchesChatSendShortcut(event, chatPreferences.sendShortcut)) return
  event.preventDefault()
  if (!event.repeat && canSend.value) void submit()
}
const roomConnectionLabel = computed(() => roomConnected.value ? '已连接' : roomConnecting.value ? '连接中' : '已断开')
const scroller = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const isCompactPanel = ref(false)
const PANEL_GEOMETRY_KEY = 'fp_whisper_panel_geometry_v1'
const PANEL_GAP = 8
const panelTop = ref(PANEL_GAP)
const headerControls = 'button, a, input, textarea, select, [contenteditable="true"]'

interface PanelGeometry {
  hasCustomPosition: boolean
  left: number
  top: number
  hasCustomSize: boolean
  width: number
  height: number
}

function readPanelGeometry(): PanelGeometry | null {
  if (import.meta.env.SSR || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(PANEL_GEOMETRY_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<PanelGeometry>
    const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
    if (
      typeof saved.hasCustomPosition !== 'boolean' ||
      typeof saved.hasCustomSize !== 'boolean' ||
      !finite(saved.left) || !finite(saved.top) || !finite(saved.width) || !finite(saved.height)
    ) return null
    return {
      hasCustomPosition: saved.hasCustomPosition,
      left: saved.left,
      top: saved.top,
      hasCustomSize: saved.hasCustomSize,
      width: Math.max(320, saved.width),
      height: Math.max(360, saved.height),
    }
  } catch {
    return null
  }
}

const savedGeometry = readPanelGeometry()
const hasCustomPosition = ref(savedGeometry?.hasCustomPosition ?? false)
const position = ref({ left: savedGeometry?.left ?? 0, top: savedGeometry?.top ?? 0 })
const hasCustomSize = ref(savedGeometry?.hasCustomSize ?? false)
const size = ref({ width: savedGeometry?.width ?? 700, height: savedGeometry?.height ?? 620 })
let draggingPointer: number | null = null
let dragOffset = { x: 0, y: 0 }
let resizingPointer: number | null = null
let resizeDirection: 'nw' | 'se' = 'se'
let resizeStart = { x: 0, y: 0, width: 0, height: 0, left: 0, top: 0 }
let panelResizeObserver: ResizeObserver | null = null
let navigationObserver: ResizeObserver | null = null

function close() {
  emit('update:modelValue', false)
}

// 只在引用定位导航成功后收起，避免浮窗继续遮挡原消息。
useChatQuoteNavigation(() => { if (props.modelValue) close() })

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.modelValue) close()
}

function clampPosition(left: number, top: number) {
  const element = panel.value
  if (!element) return { left, top }
  const { width, height } = element.getBoundingClientRect()
  return {
    left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
    top: Math.max(panelTop.value, Math.min(top, window.innerHeight - height - PANEL_GAP)),
  }
}

function startDragging(e: PointerEvent) {
  if (e.button !== 0 || (e.target as Element).closest(headerControls)) return
  const element = panel.value
  if (!element) return
  const bounds = element.getBoundingClientRect()
  position.value = { left: bounds.left, top: bounds.top }
  hasCustomPosition.value = true
  dragOffset = { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
  draggingPointer = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function dragPanel(e: PointerEvent) {
  if (draggingPointer !== e.pointerId) return
  position.value = clampPosition(e.clientX - dragOffset.x, e.clientY - dragOffset.y)
}

function stopDragging(e: PointerEvent) {
  if (draggingPointer !== e.pointerId) return
  draggingPointer = null
  savePanelGeometry()
  const header = e.currentTarget as HTMLElement
  if (header.hasPointerCapture(e.pointerId)) header.releasePointerCapture(e.pointerId)
}

function resetPanelPosition(e: MouseEvent) {
  if ((e.target as Element).closest(headerControls)) return
  hasCustomPosition.value = false
  position.value = { left: 0, top: 0 }
  savePanelGeometry()
}

async function keepPanelInView() {
  if (!panel.value) return
  const navBottom = document.querySelector('[data-site-navigation]')?.getBoundingClientRect().bottom ?? 0
  panelTop.value = Math.max(PANEL_GAP, Math.ceil(navBottom) + PANEL_GAP)
  await nextTick()
  if (!panel.value || !hasCustomPosition.value) return
  const adjusted = clampPosition(position.value.left, position.value.top)
  if (adjusted.left === position.value.left && adjusted.top === position.value.top) return
  position.value = adjusted
  savePanelGeometry()
}

function observeNavigation() {
  navigationObserver?.disconnect()
  if (!props.modelValue || !panel.value) return
  const nav = document.querySelector('[data-site-navigation]')
  if (nav && typeof ResizeObserver !== 'undefined') {
    navigationObserver = new ResizeObserver(keepPanelInView)
    navigationObserver.observe(nav)
  }
  void keepPanelInView()
}

function savePanelGeometry() {
  if (import.meta.env.SSR || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(PANEL_GEOMETRY_KEY, JSON.stringify({
      hasCustomPosition: hasCustomPosition.value,
      left: position.value.left,
      top: position.value.top,
      hasCustomSize: hasCustomSize.value,
      width: size.value.width,
      height: size.value.height,
    } satisfies PanelGeometry))
  } catch {
    // 浏览器禁用本地存储时，窗口仍可正常拖动和缩放。
  }
}

function startResizing(e: PointerEvent, direction: 'nw' | 'se') {
  if (e.button !== 0) return
  const element = panel.value
  if (!element) return
  const bounds = element.getBoundingClientRect()
  hasCustomPosition.value = true
  position.value = { left: bounds.left, top: bounds.top }
  hasCustomSize.value = true
  size.value = { width: bounds.width, height: bounds.height }
  resizeDirection = direction
  resizeStart = {
    x: e.clientX,
    y: e.clientY,
    width: bounds.width,
    height: bounds.height,
    left: bounds.left,
    top: bounds.top,
  }
  resizingPointer = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function resizePanel(e: PointerEvent) {
  if (resizingPointer !== e.pointerId) return
  const maxWidth = Math.max(1, window.innerWidth - 16)
  const maxHeight = Math.max(1, resizeDirection === 'nw'
    ? resizeStart.top + resizeStart.height - panelTop.value
    : window.innerHeight - resizeStart.top - PANEL_GAP)
  const minWidth = Math.min(320, maxWidth)
  const minHeight = Math.min(360, maxHeight)
  const direction = resizeDirection === 'se' ? 1 : -1
  const width = Math.max(minWidth, Math.min(resizeStart.width + direction * (e.clientX - resizeStart.x), maxWidth))
  const height = Math.max(minHeight, Math.min(resizeStart.height + direction * (e.clientY - resizeStart.y), maxHeight))
  size.value = { width, height }
  position.value = {
    left: Math.max(8, Math.min(
      resizeDirection === 'nw' ? resizeStart.left + resizeStart.width - width : resizeStart.left,
      window.innerWidth - width - 8,
    )),
    top: Math.max(panelTop.value, Math.min(
      resizeDirection === 'nw' ? resizeStart.top + resizeStart.height - height : resizeStart.top,
      window.innerHeight - height - 8,
    )),
  }
}

function stopResizing(e: PointerEvent) {
  if (resizingPointer !== e.pointerId) return
  resizingPointer = null
  savePanelGeometry()
  const handle = e.currentTarget as HTMLElement
  if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId)
}

function selectPrivate(){
 clearQuote()
 selectedPeer.value='__private__';chat.floatingChatroomOpen=false
}

async function selectChatroom() {
  selectedPeer.value = CHATROOM_PEER
  draft.value = ''
  clearQuote()
  chat.floatingChatroomOpen = true
  await nextTick()
  scrollFollow.jump()
}

function refreshInbox(){
 if(inboxPeer.value||inboxPeerId.value||!isChatroomSelected.value){selectPrivate();privateFullId.value=inboxPeerId.value}
 else void selectChatroom()
}

const scrollFollow = useChatScrollFollow(scroller, '.repeat-list')
watch(() => props.modelValue && isChatroomSelected.value ? roomMessages.value : null, async messages => {
  if (!messages) return
  await nextTick()
  scrollFollow.refresh()
}, { deep: true })

async function loadOlder() {
  const el = scroller.value
  const fromBottom = el ? el.scrollHeight - el.scrollTop : 0
  scrollFollow.pause()
  await chat.loadMore()
  await nextTick()
  if (el) el.scrollTop = el.scrollHeight - fromBottom
}

async function submit() {
  if (!canSend.value) return
  const text = draft.value, reader = roomIdentity.value
  const replyToMessageId = quote.value?.messageId
  if(await chat.send(text, replyToMessageId)&&reader===roomIdentity.value)acceptRoomConfirmed(text.trim(), replyToMessageId)
}

function acceptRoomConfirmed(content: string, replyToMessageId?: string) {
  if (draft.value.trim() !== content || quote.value?.messageId !== replyToMessageId || quoteBusy.value) return
  draft.value = ''
  clearQuote()
}

async function observePanelWidth() {
  await nextTick()
  panelResizeObserver?.disconnect()
  const element = panel.value
  if (!element) return
  const update = (width: number) => { isCompactPanel.value = width <= 520 }
  update(element.clientWidth)
  panelResizeObserver = new ResizeObserver(([entry]) => update(entry.contentRect.width))
  panelResizeObserver.observe(element)
}

watch(
  () => props.modelValue,
  (open, previous) => {
    if (open) {
      chat.floatingChatroomOpen = isChatroomSelected.value
      window.addEventListener('keydown', onKeyDown)
      window.addEventListener('resize', keepPanelInView)
      window.addEventListener('scroll', keepPanelInView, { passive: true })
      void nextTick(observeNavigation)
      void observePanelWidth()
      void refreshInbox()
    } else if (previous) {
      clearQuote()
      savePanelGeometry()
      chat.floatingChatroomOpen = false
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', keepPanelInView)
      window.removeEventListener('scroll', keepPanelInView)
      navigationObserver?.disconnect()
      panelResizeObserver?.disconnect()
      panelResizeObserver = null
      isCompactPanel.value = false
      draggingPointer = null
      resizingPointer = null
    }
  },
  { immediate: true },
)

// 浮窗只在展示聊天室时占用连接，切私信或关闭不会影响页面的订阅。
watch(() => props.modelValue && isChatroomSelected.value, open => {
  if (open) chat.acquire('floating')
  else chat.release('floating')
}, { flush: 'post' })

watch(() => route.path, () => {
  if (props.modelValue) observeNavigation()
}, { flush: 'post' })

watch(roomIdentity, () => { draft.value = ''; privateFullId.value = ''; selectedPeer.value = '__private__' })

onUnmounted(() => {
  chat.floatingChatroomOpen=false
  chat.release('floating')
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('resize', keepPanelInView)
  window.removeEventListener('scroll', keepPanelInView)
  navigationObserver?.disconnect()
  panelResizeObserver?.disconnect()
})
</script>

<template>
  <Teleport v-if="modelValue" to="body">
      <aside
      ref="panel"
      class="whisper-panel"
      :class="{ positioned: hasCustomPosition }"
      :style="{
        '--chat-panel-top': `${panelTop}px`,
        ...(hasCustomPosition ? { left: `${position.left}px`, top: `${position.top}px` } : {}),
        ...(hasCustomSize ? { width: `${size.width}px`, height: `${size.height}px` } : {}),
      }"
      role="dialog"
      aria-label="聊天"
    >
      <header
        class="head"
        title="拖动移动窗口，双击恢复默认位置"
        @dblclick="resetPanelPosition"
        @pointerdown="startDragging"
        @pointermove="dragPanel"
        @pointerup="stopDragging"
        @pointercancel="stopDragging"
      >
        <div class="head-title">
          <strong>聊天</strong>
          <RouterLink
            class="full-whisper-link"
            :to="isChatroomSelected?'/cr':privateFullId?{path:'/chat',query:{peerId:privateFullId}}:'/chat'"
            :aria-label="isChatroomSelected ? '打开完整聊天室' : '打开完整私信'"
            :title="isChatroomSelected ? '打开完整聊天室' : '打开完整私信'"
            @click="close"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 4h6v6M20 4l-9 9" />
              <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
            </svg>
          </RouterLink>
          <div v-if="isCompactPanel && selectedPeer" class="compact-current" role="status" aria-live="polite">
            <span class="compact-peer" :title="isChatroomSelected ? CHATROOM_LABEL : '私信'">{{ isChatroomSelected ? CHATROOM_LABEL : '私信' }}</span>
            <span
              v-if="isChatroomSelected" class="compact-status"
              :class="{ connected: roomConnected, connecting: roomConnecting }"
            >{{ roomConnectionLabel }}</span>
          </div>
        </div>
        <button type="button" aria-label="关闭聊天" @click="close">✕</button>
      </header>

        <div class="private-panel">
          <V3PrivateMessages
            :initial-name="inboxPeer"
            :initial-id="inboxPeerId"
            :chatroom-active="isChatroomSelected"
            :compact="isCompactPanel"
            auto-select-first
            @peer-selected="peer => { privateFullId = peer.id; selectPrivate() }"
          >
            <template #sidebar-top>
              <button
                type="button"
                class="conversation chatroom-pinned"
                :class="{ selected: isChatroomSelected }"
                title="聊天室"
                @click="selectChatroom"
              >
                <span class="conversation-avatar room-avatar" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
                    <path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" />
                  </svg>
                </span>
                <span class="conversation-copy">
                  <b>聊天室</b>
                  <small>实时聊天室</small>
                </span>
              </button>
            </template>
            <template #main-override>
              <section class="conversation-content">
                <header v-if="!isCompactPanel" class="conversation-head"><div><strong>{{ CHATROOM_LABEL }}</strong><small :class="{ connected: roomConnected, connecting: roomConnecting }">{{ roomConnectionLabel }}</small></div></header>
                <ChatPublicationRecovery @confirmed="acceptRoomConfirmed" />
                <ChatRevokeRecovery />
                <p v-if="roomError" class="error">{{ roomError }}</p>
                <div ref="scroller" class="messages" tabindex="0" aria-label="悬浮聊天室消息">
                  <button v-if="roomHasMore&&roomMessages.length" type="button" class="more" :disabled="roomLoadingMore" @click="loadOlder">{{ roomLoadingMore?'加载中…':'加载更早消息' }}</button>
                  <FpLoading v-if="roomLoading&&!roomMessages.length" />
                  <p v-else-if="!visibleRoomMessages.length" class="empty-content">聊天室暂时没有消息</p>
                  <ChatRepeatList :entries="roomRepeatEntries" :own-name="account?.userName" v-slot="{ entry: { message: line }, alignSelf }">
                    <ChatBubble :key="line.oId" :appearance="line.appearance" :animate-sakura="sakuraArrivals.has(line.oId)" :tail="line.tail" :pet-status="line.petStatus" :medals="line.sysMetal" :message-id="line.oId" :user-id="line.userOId" :user-name="line.userName" :avatar="line.userAvatarURL" :avatar-size="isCompactPanel ? 24 : 36" :time="line.time" :client="line.client" chatroom :standalone="Boolean(line.redPacket || line.card)" :envelope="line.envelope" :html="line.html||(line.redPacket?'[红包]':line.card?'[聊天室消息]':'')" :source="line.content" :self="line.userOId===account?.oId" :align-self="alignSelf">
                      <ChatRedPacketCard v-if="line.redPacket" :packet="line.redPacket" :packet-id="line.oId" />
                      <ChatCard v-else-if="line.card" :card="line.card" />
                      <template #repeat>
                        <ChatRepeatAction v-if="!line.redPacket&&!line.card" :content="line.content" />
                      </template>
                      <template #actions>
                        <ChatRevokeAction :id="line.oId" :author-id="line.userOId" :red-packet="!!line.redPacket" />
                        <button v-if="!line.redPacket && !line.card && auth.accessToken" type="button" title="引用消息"
                          :disabled="!canQuote(line.oId)" @click="quoteRoomMessage(line.oId)">{{ quoteBusy === line.oId ? '…' : '引用' }}</button>
                      </template>
                    </ChatBubble>
                  </ChatRepeatList>
                </div>
                <p v-if="quoteErr" class="hint" role="alert">{{ quoteErr }}</p>
                <ChatQuotePreview v-if="roomQuotes.length" class="room-quote-preview" :quotes="roomQuotes" @remove="clearQuote" />
                <Transition name="composer-swap" mode="out-in">
                  <form v-if="isCompactPanel" key="compact" class="compact-composer composer" @submit.prevent="submit">
                    <textarea ref="roomInput" v-model="draft" rows="1" aria-label="聊天室消息" placeholder="说点什么吧…"
                      :disabled="!!publication.pending" @keydown="onCompactComposerKeydown" />
                    <button type="submit" :disabled="!canSend">{{ roomSending ? '发送中' : '发送' }}</button>
                  </form>
                  <ChatComposer v-else ref="roomComposer" v-model="draft" class="composer" :height="100" compact cache-id="chatroom-drawer"
                    :chat-send-shortcut="chatPreferences.sendShortcut" :sending="roomSending" :disabled="!!publication.pending || !!quoteBusy" :allow-empty="Boolean(quote)"
                    placeholder="说点什么吧，友善第一哦。" @submit="submit" />
                </Transition>
              </section>
            </template>
          </V3PrivateMessages>
        </div>
      <button
        type="button"
        class="resize-handle resize-handle--nw"
        aria-label="从左上角调整聊天窗口大小"
        title="拖动调整窗口大小"
        @pointerdown="startResizing($event, 'nw')"
        @pointermove="resizePanel"
        @pointerup="stopResizing"
        @pointercancel="stopResizing"
      ><span /></button>
      <button
        type="button"
        class="resize-handle resize-handle--se"
        aria-label="从右下角调整聊天窗口大小"
        title="拖动调整窗口大小"
        @pointerdown="startResizing($event, 'se')"
        @pointermove="resizePanel"
        @pointerup="stopResizing"
        @pointercancel="stopResizing"
      ><span /></button>
    </aside>
  </Teleport>
</template>

<style scoped lang="scss">
.private-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}
.private-panel :deep(.private-messages) {
  border: 0;
  border-radius: 0;
}
.whisper-panel {
  container-type: inline-size;
  container-name: whisper-panel;
  box-sizing: border-box;
  position: fixed;
  right: 18px;
  bottom: 18px;
  display: flex;
  flex-direction: column;
  width: min(700px, calc(100vw - 36px));
  height: min(620px, calc(100vh - 36px));
  max-width: max(1px, calc(100vw - 16px));
  max-height: max(1px, calc(100dvh - var(--chat-panel-top) - var(--chat-panel-bottom)));
  --chat-panel-bottom: 18px;
  overflow: hidden;
  border: 1px solid var(--fp-border);
  border-radius: 12px;
  background: var(--fp-card);
  color: var(--fp-text);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35);
}
.resize-handle {
  position: absolute;
  z-index: 2;
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 8px 0 10px 0;
  background: var(--fp-card);
  color: var(--fp-muted);
  cursor: nwse-resize;
  opacity: 0;
  transition: opacity 140ms ease, color 140ms ease;
  touch-action: none;
}
.resize-handle--nw {
  top: 0;
  left: 0;
  border-radius: 10px 0 8px 0;
}
.resize-handle--se {
  right: 0;
  bottom: 0;
  border-radius: 8px 0 10px 0;
}
.resize-handle:hover,
.resize-handle:focus-visible { opacity: 1; }
.resize-handle span {
  width: 9px;
  height: 9px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  opacity: 0.75;
}
.resize-handle--nw span {
  border: 0;
  border-top: 2px solid currentColor;
  border-left: 2px solid currentColor;
}
.resize-handle:hover { color: var(--fp-primary); }
.whisper-panel.positioned {
  --chat-panel-bottom: 8px;
  right: auto;
  bottom: auto;
}
.head,
.conversation-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--fp-border);
}
.head > div,
.conversation-head > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.head .head-title {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}
.compact-current {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  animation: compact-current-in 160ms ease both;
}
.compact-peer {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--fp-title);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.compact-status {
  flex: none;
  color: var(--fp-muted);
  font-size: 11px;
  white-space: nowrap;
}
.compact-status.connected,
.conversation-head small.connected {
  color: var(--fp-primary);
}
.compact-status.connecting,
.conversation-head small.connecting {
  color: var(--fp-warning, #d99a28);
}
@keyframes compact-current-in {
  from { opacity: 0; transform: translateY(-3px); }
  to { opacity: 1; transform: translateY(0); }
}
.conversation-head > div {
  flex-direction: row;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  flex-wrap: nowrap;
}
.conversation-head > div strong {
  flex: none;
}
.conversation-head > div small {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.full-whisper-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 25px;
  height: 25px;
  border-radius: 6px;
  color: var(--fp-muted);
}
.full-whisper-link:hover {
  background: var(--fp-hover);
  color: var(--fp-primary);
}
.full-whisper-link svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.head strong,
.conversation-head strong {
  color: var(--fp-title);
  font-size: 14px;
}
.head span,
.conversation-head small {
  color: var(--fp-muted);
  font-size: 11px;
}
.head button {
  border: 0;
  background: transparent;
  color: var(--fp-muted);
  cursor: pointer;
}
.head {
  flex-shrink: 0;
  cursor: move;
  user-select: none;
  touch-action: none;
}
.conversation-layout {
  display: grid;
  flex: 1;
  grid-template-columns: 190px minmax(0, 1fr);
  min-height: 0;
  transition: grid-template-columns 180ms ease;
}
.conversation-list {
  overflow: auto;
  padding: 7px;
  border-right: 1px solid var(--fp-border);
  transition: padding 180ms ease;
}
.start {
  position: sticky;
  top: -7px;
  z-index: 1;
  display: flex;
  gap: 5px;
  margin: -7px -7px 6px;
  padding: 8px 7px;
  max-height: 48px;
  overflow: hidden;
  border-bottom: 1px solid var(--fp-border);
  background: var(--fp-card);
  opacity: 1;
  visibility: visible;
  transition: max-height 180ms ease, opacity 140ms ease, padding 180ms ease, margin 180ms ease;
}
.start input {
  width: 0;
  min-width: 0;
  flex: 1;
  padding: 6px 7px;
  border: 1px solid var(--fp-border);
  border-radius: 6px;
  outline: none;
  background: var(--fp-bg);
  color: var(--fp-text);
  font-size: 11px;
}
.start button {
  flex: none;
  padding: 5px 7px;
  border: 0;
  border-radius: 6px;
  background: var(--fp-primary);
  color: #fff;
  font-size: 11px;
  cursor: pointer;
}
.start button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.conversation {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 6px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--fp-text);
  text-align: left;
  cursor: pointer;
  transition: gap 180ms ease, padding 180ms ease, background-color 140ms ease;
}
.conversation:hover,
.conversation.selected {
  background: var(--fp-hover);
}
.chatroom-pinned {
  margin-bottom: 5px;
  border-bottom: 1px solid var(--fp-border);
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
.conversation-avatar {
  position: relative;
  width: 30px;
  height: 30px;
  flex: none;
  transition: width 180ms ease, height 180ms ease;
}
.conversation-avatar img {
  display: block;
  width: 30px;
  height: 30px;
  border-radius: var(--fp-avatar-radius);
  object-fit: cover;
  transition: width 180ms ease, height 180ms ease;
}
.room-avatar {
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: var(--fp-avatar-radius);
  background: var(--fp-primary);
  color: #fff;
}
.room-avatar svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.conversation-unread-dot {
  position: absolute;
  top: -2px;
  right: -2px;
  width: 9px;
  height: 9px;
  border: 1.5px solid var(--fp-card);
  border-radius: 50%;
  background: var(--fp-accent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--fp-accent) 28%, transparent);
}
.conversation-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  opacity: 1;
  transition: max-width 180ms ease, opacity 140ms ease;
}
.conversation-copy b,
.conversation-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conversation-copy b {
  color: var(--fp-title);
  font-size: 12px;
}
.conversation-copy small {
  color: var(--fp-muted);
  font-size: 10px;
}
.conversation-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.conversation-head {
  flex: none;
  padding: 10px 12px;
}
.messages {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  overflow: auto;
  overflow-anchor: none;
  scroll-behavior: auto;
  padding: 12px;
  transition: gap 180ms ease, padding 180ms ease;
}
.messages :deep(.fp-msg) {
  max-width: 100%;
  transition: gap 180ms ease;
}
.messages :deep(.fp-bubble .body) { font-size: 13px; }
.messages :deep(.fp-bubble .body blockquote) { font-size: 11px; }
.empty-list,
.empty-content,
.error {
  margin: auto;
  padding: 16px;
  color: var(--fp-muted);
  text-align: center;
}
.error {
  margin: 0;
  color: var(--fp-danger, #d9534f);
}
.hint {
  margin: 0;
  padding: 5px 12px;
  color: var(--fp-muted);
  font-size: 11px;
}
.more {
  align-self: center;
  padding: 3px 8px;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: transparent;
  color: var(--fp-muted);
  font-size: 11px;
  cursor: pointer;
}
.more:disabled {
  opacity: 0.55;
  cursor: wait;
}
.composer {
  flex: none;
  padding: 9px 12px;
  border-top: 1px solid var(--fp-border);
}
.room-quote-preview { flex: none; padding: 6px 12px; }
.compact-composer {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  min-height: 52px;
  padding: 7px 9px;
  background: var(--fp-card);
}
.compact-composer textarea {
  resize: none;
  flex: 1;
  width: 0;
  min-width: 0;
  box-sizing: border-box;
  height: 36px;
  padding: 8px 10px;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  outline: none;
  background: var(--fp-bg);
  color: var(--fp-text);
  font-size: 13px;
}
.compact-composer textarea:focus { border-color: var(--fp-primary); }
.compact-composer button {
  flex: none;
  min-width: 54px;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 8px;
  background: var(--fp-primary);
  color: #fff;
  font-size: 12px;
  cursor: pointer;
}
.compact-composer button:disabled { opacity: 0.5; cursor: not-allowed; }
.composer-swap-enter-active,
.composer-swap-leave-active { transition: opacity 140ms ease, transform 140ms ease; }
.composer-swap-enter-from,
.composer-swap-leave-to { opacity: 0; transform: translateY(5px); }
@container whisper-panel (max-width: 680px) {
  .whisper-panel .start {
    max-height: 0;
    padding-top: 0;
    padding-bottom: 0;
    margin: 0;
    border-bottom-width: 0;
    opacity: 0;
    visibility: hidden;
  }
}
@container whisper-panel (max-width: 520px) {
  .whisper-panel .conversation-layout { grid-template-columns: 56px minmax(0, 1fr); }
  .whisper-panel .conversation-list { padding: 6px 4px; }
  .whisper-panel .conversation { justify-content: center; gap: 0; padding: 7px 4px; }
  .whisper-panel .conversation-copy { max-width: 0; opacity: 0; }
  .whisper-panel .conversation-avatar { width: 28px; height: 28px; }
  .whisper-panel .conversation-avatar img { width: 28px; height: 28px; }
  .whisper-panel .messages { --repeat-gap: 7px; gap: 7px; padding: 8px; }
  .whisper-panel .messages :deep(.fp-msg) { gap: 8px; }
  /* 只缩头像，外框保留内边距自然撑开，避免角标挤到头像中央。 */
  .whisper-panel .messages :deep(.fp-avatar) { width: 24px; height: 24px; }
  .whisper-panel .messages :deep(.fp-msg:is([data-frame="paipai-orange"], [data-frame="fishpond-blue"], [data-frame="paipai-stamp"], [data-frame="star-ring"]) .fp-avatar-frame::after) {
    transform: scale(0.67);
    transform-origin: bottom right;
  }
  .whisper-panel .messages :deep(.fp-bubble) { padding: 4px 8px 3px; border-radius: 8px; transition: padding 180ms ease; }
  .whisper-panel .messages :deep(.fp-bubble .body) { font-size: 12px; }
  .whisper-panel .messages :deep(.fp-bubble .body blockquote) { font-size: 10px; }
  .whisper-panel .messages :deep(.head .name) { font-size: 10px; line-height: 14px; }
  .whisper-panel .messages :deep(.foot) { min-height: 14px; font-size: 9px; line-height: 14px; }
}
@media (max-width: 560px) {
  .whisper-panel {
    --chat-panel-bottom: 10px;
    right: 10px;
    bottom: 10px;
    width: calc(100vw - 20px);
    height: min(620px, calc(100vh - 20px));
  }
}
</style>
