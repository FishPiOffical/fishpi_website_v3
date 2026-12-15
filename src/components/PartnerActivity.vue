<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { readPartnerActivity, type PartnerFeed } from '@/api/v3-partners'
import { getAuthContextVersion } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

const props = defineProps<{ snapshot: object }>()
const auth = useAuthStore()
const kind = defineModel<PartnerFeed>('kind', { required:true })
defineEmits<{ close: [] }>()
const before = ref(''), retry = ref(0), root = ref<HTMLElement>()
function position() {
  root.value?.scrollIntoView({ block: 'start' })
}
onMounted(position)
watch([kind, before], position, { flush:'post' })
const feed = ref<Awaited<ReturnType<typeof readPartnerActivity>> | null>(null)
const error = ref('')
const labels: Record<string,string> = {
  'partner-stall-lantern':'夜市鱼灯摊幌', 'partner-income':'营业收入', 'partner-slot':'解锁搭子位', 'partner-hire':'请搭子支出',
  'partner-return':'转手或解约到账', 'partner-share':'转手分成',
}
watch([() => props.snapshot, kind], () => { before.value = '' }, { flush:'sync' })
watch([() => props.snapshot, kind, before, retry, () => auth.account?.oId, getAuthContextVersion], async (_, __, cleanup) => {
  let current = true
  cleanup(() => { current = false })
  feed.value = null
  error.value = ''
  if (!auth.isLoggedIn) return
  try {
    const result = await readPartnerActivity(kind.value, before.value)
    if (current) feed.value = result
  } catch (e) { if (current) error.value = e instanceof Error ? e.message : '记录读取失败' }
}, { immediate:true })
</script>
<template>
  <section ref="root" class="activity game-panel">
    <header><h2>最近动态</h2><div role="group" aria-label="记录类型">
      <button :aria-pressed="kind==='events'" @click="kind='events'">搭班动态</button>
      <button :aria-pressed="kind==='wallet'" @click="kind='wallet'">我的收支</button>
    </div><button @click="$emit('close')">收起记录</button></header>
    <p v-if="error" role="alert">{{ error }} <button @click="retry++">重试</button></p>
    <p v-else-if="!feed" role="status">正在读取…</p>
    <template v-else>
      <p v-if="!feed.list.length">{{ kind==='events' ? '还没有搭班动态。' : '还没有搭子收支记录。' }}</p>
      <ul v-else><li v-for="item in feed.list" :key="item.id">
        <div><strong>{{ item.summary || labels[item.operation] || '搭子收支' }}</strong>
          <small>{{ new Date(item.time).toLocaleString('zh-CN') }}<template v-if="item.price"> · 成交 {{ item.price }} 币</template></small></div>
        <span v-if="item.amount" :class="{ gain:item.amount>0 }">{{ item.amount>0 ? '+' : '' }}{{ item.amount }} 币</span>
      </li></ul>
      <footer v-if="before || feed.next"><button v-if="before" @click="before=''">最新记录</button><button v-if="feed.next" @click="before=feed.next">更早记录</button></footer>
    </template>
  </section>
</template>
<style scoped>
.activity { scroll-margin-top:calc(var(--fp-nav-h,58px) + 16px); }
header,li,footer { display:flex; align-items:center; justify-content:space-between; gap:10px; }
header { flex-wrap:wrap; } h2 { margin:0 auto 0 0; font-size:18px; }
button { border:0; border-radius:6px; padding:7px 10px; background:transparent; font:inherit; color:var(--fp-muted); cursor:pointer; }
button[aria-pressed=true] { background:var(--game-soft); color:var(--game-ink); }
button:hover { color:var(--game-ink); }
ul { padding:0; margin:12px 0 0; list-style:none; } li { padding:10px 0; border-top:1px solid var(--fp-border); }
li div { min-width:0; overflow-wrap:anywhere; } li span { white-space:nowrap; font-variant-numeric:tabular-nums; }
small { display:block; margin-top:4px; color:var(--fp-muted); } .gain { color:var(--game-ink); } footer { justify-content:flex-end; }
@media(max-width:520px) {
  [role=group] { order:1; width:100%; }
  button { min-height:42px; }
}
</style>
