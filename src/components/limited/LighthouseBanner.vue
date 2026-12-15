<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { request, getAuthContextVersion } from '@/api/http'
import { decodeLighthouse, type Lighthouse } from '@/api/v3-limited-shop'
import { useAuthStore } from '@/stores/auth'
import { useLimitedShopStore } from '@/stores/limitedShop'
import { formatDateTime } from '@/utils/time'
import LimitedArtwork from './LimitedArtwork.vue'

const auth = useAuthStore()
const shop = useLimitedShopStore()
const state = ref<'loading' | 'error' | 'ready'>('loading')
const sponsor = ref<Lighthouse | null>(null)
const identity = computed(() => auth.accessToken && auth.account?.oId ? `${getAuthContextVersion()}/${auth.account.oId}` : '')
let controller: AbortController | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let mounted = false
let expires = 0

async function load() {
  clearTimeout(timer)
  controller?.abort()
  const actor = identity.value
  sponsor.value = null
  state.value = 'loading'
  expires = 0
  if (!mounted || !actor) return
  controller = new AbortController()
  const { signal } = controller
  try {
    const res = await request<{ code: number; data: { serverNow: number; lighthouse: unknown } }>(
      '/api/v3/community/lighthouse', { signal, cache: 'no-store' })
    if (signal.aborted || actor !== identity.value) return
    if (res.code !== 0 || !Number.isSafeInteger(res.data?.serverNow) || res.data.serverNow <= 0) throw new Error()
    const slot = decodeLighthouse(res.data.lighthouse)
    if (slot) {
      const remaining = slot.expiresAt - res.data.serverNow
      if (remaining <= 0 || remaining > 7 * 86400000) throw new Error()
      expires = Date.now() + remaining
      timer = setTimeout(load, remaining)
    }
    sponsor.value = slot
    state.value = 'ready'
  } catch {
    if (!signal.aborted && actor === identity.value) state.value = 'error'
  }
}

function resume() {
  // 休眠时浏览器可能推迟计时器。空席也可能已被其他用户订下。
  if (!document.hidden && state.value === 'ready' && Date.now() >= expires) void load()
}
watch(identity, load, { flush: 'sync' })
watch(() => shop.completed, event => { if (event?.productId === 'lighthouse') void load() })
onMounted(() => {
  mounted = true
  document.addEventListener('visibilitychange', resume)
  void load()
})
onBeforeUnmount(() => {
  mounted = false
  controller?.abort()
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', resume)
})
</script>

<template>
  <section class="beacon" :class="{ occupied: sponsor }" aria-label="灯塔互助专场">
    <LimitedArtwork v-if="sponsor" product-id="lighthouse" animated class="sea" />
    <div class="info">
      <h2>灯塔互助专场</h2>
      <p v-if="state === 'loading'" role="status">正在读取本期赞助…</p>
      <p v-else-if="state === 'error'" role="alert">暂时无法查看赞助席 <button type="button" @click="load">重试</button></p>
      <template v-else-if="sponsor">
        <p>本期由 <RouterLink v-if="sponsor.userName" :to="'/member/' + encodeURIComponent(sponsor.userName)">{{ sponsor.userNickname || sponsor.userName }}</RouterLink><strong v-else>一位派友</strong> 点亮</p>
        <p>展示至 {{ formatDateTime(sponsor.expiresAt) }}</p>
      </template>
      <p v-else>本期虚位以待，赞助后全站展示 7 天。</p>
      <p>每期 3 万积分用于互助任务，2 万用于新人和好帖，另 5 万回收。</p>
    </div>
    <button type="button" class="open" @click="shop.show('lighthouse')">{{ state === 'ready' && !sponsor ? '赞助灯塔' : '查看专场' }}</button>
  </section>
</template>

<style scoped>
.beacon { position:relative; isolation:isolate; display:flex; gap:16px; align-items:center; flex-wrap:wrap; color:#e0eefb; background:linear-gradient(110deg,#0b192b,#133e57); padding:18px 22px; border-radius:var(--fp-card-radius, 12px); overflow:hidden; margin-block:16px; }
.info { flex:1 1 280px; min-width:0; overflow-wrap:anywhere; }
h2 { font:600 19px/1.4 "Songti SC",serif; color:#ffdfa1; letter-spacing:.08em; margin:0; }
p { margin:.35em 0 0; font-size:13px; line-height:1.6; }
a, strong { color:#fff0c9; }
a, button { text-decoration:underline; text-underline-offset:3px; }
button { font:inherit; color:inherit; cursor:pointer; border:none; background:transparent; }
.open { color:#102334; background:#ffe2a8; text-decoration:none; padding:.55em 1.1em; border-radius:7px; font-size:14px; font-weight:600; }
.beacon .sea { position:absolute; right:0; top:0; width:min(420px,58%); height:100%; z-index:-1; mask-image:linear-gradient(90deg, transparent,#0009 70%,#000); }
.occupied .info { text-shadow:0 1px 5px #03152d; }
.beacon .sea :deep(.art-still), .beacon .sea :deep(video) { object-fit:cover; object-position:70% 20%; }
@media (min-width:601px) {
  .occupied { min-height:165px; }
  .occupied .info { flex:0 1 min(53%,460px); }
}
@media (max-width:600px) {
  .beacon { padding:16px; gap:10px; }
  .beacon .sea { width:100%; height:auto; position:relative; top:auto; mask-image:none; border-radius:6px; }
}
</style>
