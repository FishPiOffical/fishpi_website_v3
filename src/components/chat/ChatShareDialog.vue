<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ChatPublicationCommand } from '@/api/v3-chat-publication'
import FpDialog from '@/components/FpDialog.vue'
import ChatPublicationRecovery from './ChatPublicationRecovery.vue'
import ChatShareCard from './ChatShareCard.vue'
import { useV3ChatPublicationStore } from '@/stores/v3ChatPublication'
import { shareMessage, type ChatShareCard as Share } from '@/utils/chatShare'

const props = defineProps<{ card: Share; hint: string; disabled?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const publication = useV3ChatPublicationStore()
const panel = ref<HTMLElement>()
const message = computed(() => shareMessage(props.card))
const sent = ref(false)
const attempted = ref(false)
const locked = computed(() => publication.busy || !!publication.pending)
function matches(cmd: ChatPublicationCommand | null) {
  return cmd && !cmd.origin && !cmd.replyToMessageId && cmd.content === message.value
}
const recovering = computed(() => matches(publication.pending))
async function send() {
  if (sent.value || locked.value || props.disabled) return
  attempted.value = true
  if (await publication.send(message.value)) sent.value = true
}

// 其他聊天室入口也能用同一个键恢复这条消息。
watch(
  () => publication.revision,
  () => {
    if (matches(publication.completed)) sent.value = true
  },
)
let previous: HTMLElement | null = null
onMounted(() => {
  previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  void nextTick(() => panel.value?.focus({ preventScroll: true }))
})
watch(sent, () => panel.value?.focus({ preventScroll: true }), { flush: 'post' })
onBeforeUnmount(() => previous?.focus({ preventScroll: true }))
function cycle(event: KeyboardEvent) {
  const list = panel.value?.querySelectorAll<HTMLElement>('a[href], button:enabled, input:enabled')
  if (!list?.length) return
  const first = list[0]!,
    last = list[list.length - 1]!
  if (event.shiftKey && (event.target === first || event.target === panel.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && event.target === last) {
    event.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <FpDialog open flush hide-header title="分享到聊天室" :width="360" @close="emit('close')">
    <div ref="panel" class="share-panel" tabindex="-1" @keydown.tab="cycle">
      <h2 aria-live="polite">{{ sent ? '已分享到聊天室' : '分享到聊天室' }}</h2>
      <template v-if="!sent">
        <slot :locked="locked" />
      </template>
      <ChatShareCard :card="card" preview />
      <p>{{ hint }}</p>
      <template v-if="!sent">
        <ChatPublicationRecovery
          v-if="recovering || (attempted && !publication.pending && publication.error)"
        />
        <p v-else-if="publication.pending" role="alert">还有一条消息没有确认，请先回聊天室处理。</p>
      </template>
      <footer>
        <button type="button" @click="emit('close')">{{ sent ? '完成' : '取消' }}</button>
        <RouterLink v-if="sent" class="primary" to="/cr" @click="emit('close')">去聊天室</RouterLink>
        <button v-else type="button" class="primary" :disabled="locked || disabled" @click="send">
          {{ recovering && publication.busy ? '发送中…' : '确认发送' }}
        </button>
      </footer>
    </div>
  </FpDialog>
</template>

<style scoped>
.share-panel {
  padding: 22px clamp(14px, 5vw, 24px);
  outline: none;
  color: var(--fp-text);
}
h2 {
  font-size: 18px;
  margin: 0 0 16px;
  color: var(--fp-title);
}
.share-card {
  width: 100%;
  background: var(--fp-elevated);
}
p {
  margin: 12px 0 0;
  font-size: 13px;
}
footer {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 18px;
}
footer button,
footer a {
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 10px;
  font: inherit;
  min-height: 44px;
  padding: 0 16px;
  color: inherit;
  background: var(--fp-hover);
  cursor: pointer;
}
footer .primary {
  flex: 1;
  background: var(--share-accent, #af2921);
  color: white;
  font-weight: 600;
}
footer :is(a, button):hover:not(:disabled) {
  filter: brightness(1.1);
}
footer button:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
