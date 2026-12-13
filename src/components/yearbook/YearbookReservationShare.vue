<script setup lang="ts">
import { ref } from 'vue'
import ChatShareDialog from '@/components/chat/ChatShareDialog.vue'
import { reservationCard } from '@/utils/chatShare'

const sharing = ref(false)
</script>

<template>
  <button type="button" class="yb-action" aria-haspopup="dialog" @click="sharing = true">
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      aria-hidden="true"
    >
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="5" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4" />
    </svg>
    分享到聊天室
  </button>
  <ChatShareDialog
    v-if="sharing"
    :card="reservationCard"
    hint="派友点开后可预约自己的年报。"
    @close="sharing = false"
  />
</template>
