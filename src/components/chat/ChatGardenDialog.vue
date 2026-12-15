<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { ApiError } from '@/api/http'
import { getGarden, type GardenPacket } from '@/api/v3-garden'
import FpDialog from '@/components/FpDialog.vue'
import GardenEnvelopeSeal from './GardenEnvelopeSeal.vue'
import { useGardenStore } from '@/stores/garden'

const props = defineProps<{ packetId: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useGardenStore()
const names = { normal: '普通红包', lucky: '拼手气红包', festival: '节日红包', sect: '宗门红包' }
const packet = shallowRef<GardenPacket | null>(null)
const today = ref(0), expired = ref(false), retry = ref(0), readError = ref('')
const attempted = ref(false)
let expiresAt = 0
const recovery = computed(() => store.pending?.action === 'envelope-claim' && store.pending.input.id === props.packetId)
const confirmed = computed(() => !!props.packetId && store.chatConfirmed === props.packetId)
const blocked = computed(() => {
  const item = packet.value
  if (!item) return ''
  if (item.received > 0) return '你已领取这个红包'
  if (confirmed.value) return '领取已确认，请重新读取到账金额'
  if (item.mine) return '这是你发出的红包，不能自己领取'
  if (item.returned) return '红包余额已退回'
  if (!item.remainingCount) return '红包已领完'
  if (expired.value) return '红包已过期'
  if (today.value >= 3) return '今天已领满 3 个游园币红包'
  return ''
})
watch([() => props.packetId, () => store.identity], () => { attempted.value = false }, { flush: 'sync' })

// 详情不借用游园页面的当前页，也不预读列表中的其他红包。写入结束（含原键恢复）后重新读本人份额。
watch([() => props.packetId, () => store.identity, () => store.busy, retry], async ([id, owner, busy], _, cleanup) => {
  packet.value = null
  readError.value = ''
  expired.value = false
  if (!id || !owner || busy) return
  let stale = false
  let timer: ReturnType<typeof setTimeout> | undefined
  cleanup(() => { stale = true; clearTimeout(timer) })
  try {
    const data = await getGarden('envelope', 1, id)
    if (stale) return
    if (!data.detail || data.detail.id !== id) throw new Error('红包详情不完整')
    packet.value = data.detail
    today.value = data.claimedToday
    const remaining = data.detail.expiresAt - data.serverNow
    expiresAt = Date.now() + remaining
    expired.value = remaining <= 0
    if (!expired.value) timer = setTimeout(() => { expired.value = true }, remaining)
  } catch (error) {
    if (stale) return
    readError.value = error instanceof ApiError && error.code === 'guild_only' ? '仅指定宗门的成员可领取'
      : error instanceof ApiError && error.status === 403 ? '没有权限查看这个红包'
      : error instanceof ApiError && error.status === 404 ? '红包不存在'
      : confirmed.value ? '领取已确认，暂时读不到到账金额' : '暂时读不到红包详情'
  }
}, { immediate: true, flush: 'sync' })

function claim(recovering: boolean) {
  if (!store.identity || store.busy || store.loading) return
  if (recovering) {
    if (!recovery.value) return
  } else {
    if (!packet.value || blocked.value || store.pending) return
    if (Date.now() >= expiresAt) { expired.value = true; return }
  }
  attempted.value = true
  void store.claimInChat(props.packetId, recovering)
}
</script>

<template>
  <FpDialog :open="!!packetId" title="游园币红包" :width="380" @close="emit('close')">
    <section class="chat-envelope">
      <p v-if="!store.identity" role="status">请先登录后再领取游园币红包。</p>
      <p v-else-if="store.busy" role="status">{{ recovery ? '正在核对领取结果…' : '游园操作处理中…' }}</p>
      <template v-else>
        <div v-if="packet" class="packet-body">
          <GardenEnvelopeSeal />
          <span>{{ names[packet.kind] }} · 共 {{ packet.amount }} 游园币</span>
          <strong v-if="packet.received" role="status">已领取 {{ packet.received }} 游园币</strong>
          <strong v-else>剩余 {{ packet.remainingCount }} / {{ packet.count }} 份</strong>
          <p v-if="blocked && !packet.received">{{ blocked }}</p>
          <p v-else-if="!blocked">领取 1 份 · 今日已领 {{ today }} / 3 个</p>
        </div>
        <p v-else-if="readError" role="alert">{{ readError }}</p>
        <p v-else role="status">正在读取红包…</p>
        <template v-if="recovery">
          <p role="alert">上次领取结果待确认，请核对原操作。</p>
          <button type="button" :disabled="store.loading" @click="claim(true)">核对原操作</button>
        </template>
        <p v-else-if="store.pending" role="alert">还有一笔游园操作待确认，请先在游园中心核对。</p>
        <template v-else>
          <p v-if="attempted && store.chatError" role="alert">{{ store.chatError }}</p>
          <button v-if="readError || (packet && confirmed && !packet.received)" type="button" @click="retry++">重新读取</button>
          <button v-else-if="packet && !blocked" type="button" :disabled="store.loading" @click="claim(false)">领取游园币红包</button>
        </template>
      </template>
    </section>
  </FpDialog>
</template>

<style scoped>
.chat-envelope { display:grid; justify-items:center; text-align:center; gap:14px; color:var(--fp-text); }
.chat-envelope p { font-size:14px; margin:0; line-height:1.6; }
.packet-body {
  display:grid; justify-items:center; gap:10px; width:100%; box-sizing:border-box; padding:20px 10px 28px;
  background:radial-gradient(ellipse 130% 155% at top, transparent 0 61%, #efd183 61.35%, #073d38 61.7%), linear-gradient(125deg,#177b68,#09534f);
  border-radius:14px; color:#fff1d6; font-size:14px;
}
.packet-body strong { color:#ffedae; font-size:24px; }
.chat-envelope button { font:inherit; font-weight:600; background:#106856; color:#fff6d7; padding:10px 24px; min-height:44px; border:0; border-radius:12px; cursor:pointer; }
.chat-envelope button:disabled { opacity:.6; cursor:default; }
</style>
