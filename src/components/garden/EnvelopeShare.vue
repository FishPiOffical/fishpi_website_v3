<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import type { GardenPacket } from '@/api/v3-garden'
import { gardenEnvelopeCard } from '@/utils/chatShare'

const props = defineProps<{ packet: GardenPacket }>()
const ChatShareDialog = defineAsyncComponent(() => import('@/components/chat/ChatShareDialog.vue'))
const open = ref(false)
const card = computed(() => gardenEnvelopeCard(props.packet.id))
const link = computed(() => 'https://new.fishpi.cn' + card.value.path)
const copied = ref('')

async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    copied.value = '链接已复制'
  } catch {
    copied.value = link.value
  }
}
</script>

<template>
  <div class="envelope-share">
    <button type="button" class="fp-control" @click="open = true">分享到聊天室</button>
    <button type="button" class="fp-control" @click="copy">复制链接</button>
    <span role="status">{{ copied }}</span>
    <ChatShareDialog v-if="open" :card="card" @close="open = false"
      :hint="packet.kind === 'sect' ? '仅本宗成员可以领取。分享不会再次扣币。' : '聊天室里的鱼友可通过卡片领取。分享不会再次扣币。'" />
  </div>
</template>

<style scoped>
.envelope-share { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: center; }
.envelope-share span { overflow-wrap: anywhere; font-size: 13px; }
</style>
