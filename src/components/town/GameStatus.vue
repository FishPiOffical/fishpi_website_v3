<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  game: {
    loading: boolean; busy: boolean; error: string; notice: string; pending: { action: string } | null
    reload: () => Promise<void>; recover: () => Promise<boolean>
  }
}>()
const visible = ref(false)
watch(() => props.game.notice, (message, _, clear) => {
  visible.value = !!message
  if (!message) return
  const timer = setTimeout(() => { visible.value = false }, 3200)
  clear(() => clearTimeout(timer))
})
</script>

<template>
  <div v-if="game.error || (game.pending && !game.busy)" class="town-issue" role="alert">
    <span v-if="game.pending">上次操作的结果还没确认。{{ game.error }}</span>
    <span v-else>{{ visible && game.notice ? game.notice + '。' : '' }}{{ game.error }}</span>
    <button type="button" :disabled="game.busy || game.loading" @click="game.pending ? game.recover() : game.reload()">
      {{ game.pending ? '核对原操作' : '重新读取' }}
    </button>
  </div>
  <p v-else-if="visible && game.notice" role="status" class="town-notice">{{ game.notice }}</p>
</template>

<style scoped>
.town-issue, .town-notice {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
  padding: 10px 14px; border-radius: 10px; color: var(--town-green); background: var(--town-tint);
  font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; margin: 0;
}
.town-notice {
  position: fixed; z-index: 30; width: max-content; max-width: calc(100vw - 40px);
  left: 50%; bottom: calc(28px + env(safe-area-inset-bottom)); transform: translateX(-50%);
  border: 1px solid var(--town-line); box-shadow: 0 3px 12px #3a302038; pointer-events: none;
}
@media (max-width: 940px) {
  .town-home .town-notice { top: calc(var(--fp-nav-h, 88px) + 8px); bottom: auto; }
}
.town-issue { color: var(--town-danger); background: color-mix(in srgb, var(--town-danger) 9%, var(--town-paper)); }
.town-issue button { padding: 6px 12px; border-radius: 8px; background: var(--town-paper); border: 1px solid; color: inherit; }
</style>
