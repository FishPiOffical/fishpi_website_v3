<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useChatFilterStore } from '@/stores/chatFilter'
import { usePrivateInboxStore } from '@/stores/privateInbox'
import { useSettingsDrawerStore } from '@/stores/settingsDrawer'
import { useDeferredPanel } from '@/composables/useDeferredPanel'
import { feedbackEnabled } from '@/feedback/api'
import { useFeedbackPanelStore } from '@/feedback/panel'

const route = useRoute()
const drawer = useSettingsDrawerStore()
const { open } = storeToRefs(drawer)
const { isLoggedIn } = storeToRefs(useAuthStore())
const chatFilter = useChatFilterStore()
const whispers = usePrivateInboxStore()
const { unreadTotal: whisperUnread, error: whisperUnreadError, inboxOpen: whisperInboxOpen } = storeToRefs(whispers)
const feedbackPanel = useFeedbackPanelStore()
const mounted = ref(false)
const hiddenChatsOpen = ref(false)
const showHiddenHandle = computed(() => (route.path === '/cr' || route.path === '/') && chatFilter.enabled)
watch(showHiddenHandle, visible => {
  if (!visible) hiddenChatsOpen.value = false
})

const SettingsDrawer = useDeferredPanel('设置', () => open.value, drawer.hide,
  () => import('./SettingsDrawer.vue'))
const WhisperConversations = useDeferredPanel('聊天', () => whisperInboxOpen.value, () => { whisperInboxOpen.value = false },
  () => import('@/components/chat/WhisperConversations.vue'))
const HiddenChatConversations = useDeferredPanel('隐藏会话', () => hiddenChatsOpen.value, () => { hiddenChatsOpen.value = false },
  () => import('@/components/chat/HiddenChatConversations.vue'))
const FeedbackDialog = useDeferredPanel('需求反馈', () => feedbackPanel.open, feedbackPanel.hide,
  () => import('@/feedback/FeedbackDialog.vue'))

function openWhisperInbox() {
  const currentPeer = route.path.startsWith('/chat/') ? String(route.params.userName || '') : ''
  whispers.showInbox(currentPeer || String(route.query.toUser || ''), String(route.query.peerId || ''))
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) drawer.hide()
}
onMounted(() => {
  mounted.value = true
  document.addEventListener('keydown', onKey)
})
onUnmounted(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport v-if="mounted" to="body">
    <button
      type="button"
      class="fp-set-handle"
      :class="{ active: open }"
      aria-label="打开设置"
      :aria-expanded="open"
      title="设置"
      @click="open ? drawer.hide() : drawer.show()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        />
        <path
          d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1.03Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <button
      v-if="showHiddenHandle"
      type="button"
      class="fp-hidden-handle"
      aria-label="打开隐藏会话"
      title="隐藏会话"
      @click="hiddenChatsOpen = true"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 5.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 3v-3a2 2 0 0 1-3-2v-8a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
        <path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
      </svg>
    </button>
    <button
      v-if="isLoggedIn"
      type="button"
      class="fp-whisper-handle"
      :class="{ 'after-hidden': showHiddenHandle }"
      aria-label="打开聊天"
      :title="whisperUnreadError||(whisperUnread?`聊天（${whisperUnread} 条未读）`:'聊天')"
      @click="openWhisperInbox"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
      </svg>
      <span v-if="whisperUnread" class="unread-badge">{{ (whisperUnread||0) > 99 ? '99+' : whisperUnread }}</span>
    </button>
    <HiddenChatConversations v-model="hiddenChatsOpen" />
    <WhisperConversations v-model="whisperInboxOpen" />
    <SettingsDrawer />
    <FeedbackDialog v-if="feedbackEnabled && feedbackPanel.open" />
  </Teleport>
</template>

<style scoped>
:is(.fp-set-handle, .fp-hidden-handle, .fp-whisper-handle) {
  position: fixed;
  left: 0;
  z-index: 1190;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 38px;
  border: 1px solid var(--fp-border);
  border-left: 0;
  border-radius: 0 9px 9px 0;
  background: var(--fp-card);
  color: var(--fp-muted);
  cursor: pointer;
  transition: color 0.2s, background 0.2s, width 0.2s ease, top 0.24s ease;
}
.fp-set-handle {
  top: 50%;
  transform: translateY(-50%);
}
:is(.fp-hidden-handle, .fp-whisper-handle) {
  top: calc(50% + 30px);
}
.fp-whisper-handle.after-hidden {
  top: calc(50% + 74px);
}
:is(.fp-set-handle, .fp-hidden-handle, .fp-whisper-handle) svg {
  width: 16px;
  height: 16px;
  transition: transform 0.2s ease;
}
.fp-set-handle svg {
  transition-duration: 0.35s;
}
.fp-set-handle.active {
  background: var(--fp-hover);
  color: var(--fp-link);
}
:is(.fp-set-handle, .fp-hidden-handle, .fp-whisper-handle):focus-visible {
  outline: 2px solid var(--fp-primary-ink, var(--fp-text));
  outline-offset: -3px;
}
@media (hover: hover) {
  :is(.fp-set-handle, .fp-hidden-handle, .fp-whisper-handle):hover {
    width: 32px;
    background: var(--fp-hover);
    color: var(--fp-link);
  }
  .fp-set-handle:hover svg { transform: rotate(45deg); }
  :is(.fp-hidden-handle, .fp-whisper-handle):hover svg { transform: scale(1.12); }
}
.unread-badge {
  position: absolute;
  top: -6px;
  right: -8px;
  min-width: 16px;
  padding: 2px 4px;
  border-radius: var(--fp-panel-radius);
  background: var(--fp-accent);
  color: #fff;
  font-size: 9px;
  line-height: 1.2;
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .fp-set-handle,
  .fp-set-handle svg,
  .fp-hidden-handle,
  .fp-hidden-handle svg,
  .fp-whisper-handle,
  .fp-whisper-handle svg {
    transition: none;
  }
}
</style>
