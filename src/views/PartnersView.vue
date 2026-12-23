<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { avatarUrl, avatarThumbnail, fallbackAvatar } from '@/utils/avatar'
import { useRoute } from 'vue-router'
import GardenGameHeader from '@/components/garden/GardenGameHeader.vue'
import PartnerActivity from '@/components/PartnerActivity.vue'
import PartnerStall from '@/components/PartnerStall.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import FpDialog from '@/components/FpDialog.vue'
import { useAuthStore } from '@/stores/auth'
import { usePartnersStore } from '@/stores/partners'
import { usePageSeo } from '@/composables/usePageSeo'
import { getAuthContextVersion } from '@/api/http'
import { formatPartnerValue, type PartnerCommand, type PartnerFeed } from '@/api/v3-partners'

const props = defineProps<{ inTown?: boolean }>()
if (!props.inTown) usePageSeo(() => ({ title: '抢搭子', path: '/partners', robots: 'noindex' }))
const auth = useAuthStore(), game = usePartnersStore()
const confirm = ref<{ title: string; detail: string; button: string; cmd: PartnerCommand } | null>(null)
const route = useRoute()
const peer = computed(() => typeof route.query.peer === 'string' && /^[1-9][0-9]{0,18}$/.test(route.query.peer) ? route.query.peer : '')
const locked = computed(() => game.loading || game.busy || !!game.pending)
const canHire = computed(() => game.state?.joined && game.state.slots.some(s => !s.peer))
const unlockCost = computed(() => game.state?.slots.length === 1 ? 600 : 1600)
const mounted = ref(false)
const team = ref<HTMLElement>(), market = ref<HTMLElement>(), feedback = ref<HTMLElement>()
const stall = ref<InstanceType<typeof PartnerStall>>()
const records = ref<PartnerFeed>(), rules = ref(false)
const cursors = ref<string[]>([])
const filters = { all: '全部', available: '本页可请', following: '已关注' }
const filter = ref<keyof typeof filters>('all')
type Player = NonNullable<typeof game.state>['list'][number]
function affordable(p: Player) {
  return !p.mine && !p.full && !!game.state && game.state.coins >= p.price
}
const directory = computed(() => (game.state?.list ?? []).filter(p =>
  filter.value === 'all' || (filter.value === 'following' ? p.following : affordable(p))))
const shift = 8 * 60 * 60 * 1000
function remaining(ms: number) {
  const minutes = Math.ceil((shift - ms) / 60000)
  if (minutes <= 0) return '今日已满 8 小时'
  return '还可营业 ' + (minutes >= 60 ? Math.floor(minutes / 60) + ' 小时 ' : '') + (minutes % 60 ? minutes % 60 + ' 分钟' : '')
}
function jump(el?: HTMLElement) {
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: 'start' })
}
const identity = computed(() => [getAuthContextVersion(), auth.account?.oId, !!auth.accessToken].join('|'))
watch([mounted, peer, identity], async (_, __, cleanup) => {
  let current = true
  cleanup(() => { current = false })
  confirm.value = null
  records.value = undefined
  rules.value = false
  filter.value = 'all'
  cursors.value = []
  if (mounted.value && auth.isLoggedIn) {
    await game.load('', peer.value)
    await nextTick()
    if (current && peer.value && route.query.tab !== 'stall') jump(market.value)
  }
}, { flush: 'post' })
watch([() => game.message, () => game.error], () => {
  if (feedback.value && feedback.value.getBoundingClientRect().top < 90) jump(feedback.value)
}, { flush: 'post' })
function refresh() {
  if (!document.hidden && !game.busy && !game.loading) void game.load()
}
onMounted(() => { mounted.value = true; document.addEventListener('visibilitychange', refresh) })
onUnmounted(() => document.removeEventListener('visibilitychange', refresh))
function ask(title: string, detail: string, button: string, cmd: PartnerCommand) {
  if (!locked.value) confirm.value = { title, detail, button, cmd }
}
async function accept() {
  const cmd = confirm.value?.cmd, owner = identity.value, path = route.fullPath
  confirm.value = null
  if (!cmd || locked.value) return
  await game.submit(cmd)
  await nextTick()
  if (owner === identity.value && path === route.fullPath && cmd.action === 'hire'
      && game.state?.slots.some(s => s.peer === cmd.peer) && !game.message) jump(team.value)
}
// 游标只在当前账号的本次浏览中保留，向前翻页也重新读取名片与报价。
async function page(direction: 'first' | 'next' | 'previous') {
  if (locked.value || peer.value || !game.state) return
  let after = ''
  if (direction === 'next') {
    if (!game.state.next) return
    after = game.state.next
    cursors.value.push(game.cursor)
  } else if (direction === 'previous') after = cursors.value.pop() ?? ''
  else cursors.value = []
  const owner = identity.value
  await game.load(after)
  await nextTick()
  if (owner === identity.value && !peer.value && game.cursor === after) jump(market.value)
}
</script>
<template>
  <main class="partners garden-game fp-page fp-page--wide fp-ui">
    <GardenGameHeader game="partners" :in-town="inTown" :balance="game.state?.coins" :loading="game.loading" :disabled="locked" @refresh="game.load()" />
    <div v-if="game.error || game.message || !game.state" ref="feedback" class="game-panel feedback" tabindex="-1">
      <p v-if="game.error" role="alert">{{ game.error }} <button :disabled="game.loading || game.busy" @click="game.load()">重试</button></p>
      <p v-else-if="!game.state" role="status">正在读取搭子…</p>
      <p v-if="game.message" role="status">{{ game.message }}
        <button v-if="game.pending" :disabled="game.busy || game.loading" @click="game.run()">{{ game.pending.cmd.action === 'stall-decor-buy' ? '查询上次结果' : '核对原操作' }}</button></p>
    </div>
    <div v-if="game.state" class="lobby">
      <section class="game-panel identity">
        <header>
          <RouterLink v-if="auth.account?.userName" class="person" :to="'/member/'+encodeURIComponent(auth.account.userName)" :data-user-card="auth.account.userName">
            <img :src="avatarThumbnail(avatarUrl(auth.account),44)" width="44" height="44" alt="" @error="fallbackAvatar"/>
            <span><strong>{{ auth.account.userNickname || auth.account.userName }}</strong><small>@{{ auth.account.userName }}</small></span>
          </RouterLink>
          <button class="quiet" v-if="game.state.joined" :disabled="locked" @click="ask('退出搭子社？','现有搭班全部结束，每位邀请人收回 100 币。已购位置和今日使用时间会保留。','退出搭子社',{action:'leave',revision:game.state.revision})">退出搭子社</button>
        </header>
        <dl class="account-stats">
          <div><dt>今日营业收入</dt><dd>{{ game.state.today.toLocaleString('zh-CN') }} <small>币</small></dd></div>
          <div v-if="game.state.displayValue"><dt>我的身价</dt><dd>{{ formatPartnerValue(game.state.displayValue) }}</dd></div>
        </dl>
        <div class="row"><small>打开或刷新时自动结算</small><button class="link" @click="records = 'wallet'">查看收支</button></div>
        <div v-if="game.state.joined" class="row host"><small>谁请了我</small><strong>{{ game.state.holderName || '暂时空闲' }}</strong>
          <small v-if="game.state.holderName">2 币/小时</small></div>
      </section>
      <section ref="team" class="game-panel team" tabindex="-1">
        <header>
          <h2><PetIcon name="work" />我的搭子</h2>
          <small v-if="game.state.joined">{{ game.state.slots.filter(slot => slot.peer).length }} / {{ game.state.slots.length }} 位搭班中</small>
        </header>
        <template v-if="game.state.joined">
          <ul class="slots">
            <li v-for="(slot,i) in game.state.slots" :key="i" :class="{ vacant: !slot.peer }">
              <div class="row"><small>搭子位 {{ i+1 }}</small><strong>{{ slot.name || '空位' }}</strong></div>
              <div class="row stats"><span>今日已赚 <b>{{ slot.today }} 币</b></span><span v-if="slot.peer">{{ slot.rate }} 币/小时</span></div>
              <progress :value="Math.min(slot.usedMs,shift)" :max="shift" :aria-label="'搭子位 ' + (i+1) + ' 今日已用时长'"></progress>
              <div class="row actions">
                <small>{{ remaining(slot.usedMs) }}</small>
                <button v-if="slot.peer" :disabled="locked" @click="ask('放手 '+slot.name+'？','营业收入自动结清，收回基础保证金 100 币。','放手 · 退 100 币',{action:'release',peer:slot.peer,revision:game.state.revision})">放手 · 退 100 币</button>
                <button v-else class="primary" @click="jump(market)">找搭子</button>
              </div>
            </li>
          </ul>
          <div class="row unlock" v-if="game.state.slots.length<3">
            <small>{{ game.state.coins < unlockCost ? '还差 ' + (unlockCost - game.state.coins) + ' 币' : '永久增加 1 个位置' }}</small>
            <button class="link" :disabled="locked || game.state.coins<unlockCost" @click="ask('解锁搭子位？','支付 '+unlockCost+' 游园币，永久增加一个搭子位，每天可独立营业 8 小时。','确认解锁',{action:'unlock',revision:game.state.revision})">解锁下一位 · {{ unlockCost }} 币</button>
          </div>
        </template>
        <div v-else class="join"><h3>找一位鱼友，一起营业</h3>
          <p>加入后鱼友可以请你搭班。第一个搭子位免费，每个位置每天营业最多 8 小时。</p>
          <button class="primary" :disabled="locked" @click="game.submit({action:'join'})">加入搭子社</button>
        </div>
      </section>

      <nav class="shortcuts" aria-label="搭子社">
        <button v-if="game.state.stallAvailable" @click="stall?.visit()"><PetIcon name="shop" />鱼丸摊<span v-if="game.stall?.active" class="dot" aria-label="有客单"></span></button>
        <button :aria-expanded="!!records" @click="records = records ? undefined : 'events'"><PetIcon name="history" />搭班记录</button>
        <button :aria-expanded="rules" @click="rules = !rules"><PetIcon name="course" />玩法说明</button>
      </nav>
      <section v-if="rules" class="game-panel rules">
        <p>每个位置每天可营业 8 小时，北京时间零点重置。请人费用和营业时薪以名片报价为准，身价只作展示。受邀搭班每小时另赚 2 币。</p>
        <p>首次邀请花 100 币，之后每次转手加 20 币，成交 200 币后满价。被抢走时，原邀请人收回成交本金并多得 14 币，搭子分 4 币。主动放手或退出只退 100 币。</p>
        <p v-if="game.state.stallAvailable">鱼丸摊可与搭子接力出餐、收集菜谱，没有额外营业收入。</p>
      </section>
      <PartnerActivity v-if="records" v-model:kind="records" class="history" :snapshot="game.state" @close="records=undefined" />

      <section ref="market" class="game-panel market" tabindex="-1">
        <header>
          <h2><PetIcon name="outing" />{{ peer ? '鱼友名片' : '可以请的鱼友' }}</h2>
          <RouterLink v-if="peer" to="/partners">全部鱼友</RouterLink>
          <div v-else class="filters" role="group" aria-label="筛选本页鱼友">
            <button v-for="(label, key) in filters" :key="key" :aria-pressed="filter===key" @click="filter=key">{{ label }}</button>
          </div>
        </header>
        <div class="row hint">
          <button v-if="!canHire" class="link" @click="jump(team)">{{ game.state.joined ? '位置已满，管理搭子位' : '先加入搭子社' }}</button>
          <small v-if="!peer">关注优先 · 本页 {{ directory.length }} 人</small>
        </div>
        <p v-if="!directory.length" class="empty">{{ peer ? '这位鱼友当前没有开放名片。' : game.state.list.length ? '本页没有符合筛选的鱼友。' : '这一页还没有鱼友名片。' }}</p>
        <ul v-else class="directory">
          <li v-for="player in directory" :key="player.id">
            <RouterLink class="person" :to="'/member/'+encodeURIComponent(player.userName)" :data-user-card="player.userName">
              <img :src="avatarThumbnail(player.avatar,42)" alt="" width="42" height="42" loading="lazy" @error="fallbackAvatar"/>
              <span><strong>{{ player.name }}</strong><small v-if="player.following">已关注</small></span>
            </RouterLink>
            <button :disabled="locked || !canHire || !affordable(player)"
              @click="ask('请 '+player.name+' 搭班？','本次请人费用 '+player.price+' 币，每小时赚 '+player.rate+' 币。放手或对方退出时退 100 币。','确认 · '+player.price+' 币',{action:'hire',peer:player.id,revision:player.revision,rateVersion:player.rateVersion})">
              {{ player.mine ? '我的搭子' : player.full ? '已满价' : (game.state.coins<player.price ? '余额不足' : player.price===100?'请 TA':'抢走')+' · '+player.price+' 币' }}
            </button>
            <dl class="quote">
              <div><dt>营业时薪</dt><dd>{{ player.rate }} 币</dd></div>
              <div v-if="player.displayValue"><dt>身价</dt><dd>{{ formatPartnerValue(player.displayValue) }}</dd></div>
            </dl>
          </li>
        </ul>
        <footer v-if="!peer && (game.cursor || game.state.next)">
          <button v-if="cursors.length>1" :disabled="locked" @click="page('first')">回第一页</button>
          <button :disabled="locked || !cursors.length" @click="page('previous')">上一页</button>
          <span>第 {{ cursors.length + 1 }} 页</span>
          <button :disabled="locked || !game.state.next" @click="page('next')">下一页</button>
        </footer>
      </section>
      <PartnerStall v-if="game.state.stallAvailable" ref="stall" :key="identity" :initial-open="route.query.tab === 'stall'" />
    </div>
    <FpDialog :open="!!confirm" :title="confirm?.title" @close="confirm=null">
      <p>{{ confirm?.detail }}</p><template #footer><button class="fp-control" @click="confirm=null">取消</button>
        <button class="fp-control" data-tone="primary" :disabled="locked" @click="accept">{{ confirm?.button }}</button></template>
    </FpDialog>
  </main>
</template>
<style scoped>
.partners { font-variant-numeric:tabular-nums; }
.lobby { display:grid; grid-template-columns:minmax(300px,1fr) minmax(0,2.25fr); gap:16px; min-width:0; }
.lobby > :not(.team,.identity) { grid-column:1/-1; }
.lobby :is(h2,h3,p,dl,dd,ul),.feedback p { margin:0; }
.lobby ul { list-style:none; padding:0; }
.lobby :is(header,.row,.person,h2,footer,.shortcuts,.shortcuts button,.filters,.quote,.quote div) {
  display:flex; align-items:center; gap:8px;
}
.lobby :is(header,.row,.quote) { flex-wrap:wrap; justify-content:space-between; }
.lobby :is(header,h2) { color:var(--fp-title); }
.lobby h2 { font-size:18px; font-weight:650; }
.lobby :is(strong,dd,b),.feedback { overflow-wrap:anywhere; }
.lobby :is(h2 svg,.link,.quote div:first-child dd,.market a:not(.person),.directory .person small) { color:var(--game-ink); }
.lobby :is(small,dt,.stats,.empty),.lobby button.quiet { color:var(--fp-muted); font-size:13px; }
.lobby button,.feedback button {
  min-height:36px; padding:6px 12px; border:1px solid var(--fp-border); border-radius:8px;
  background:var(--fp-card); color:var(--fp-text); font:inherit; font-size:14px; cursor:pointer;
}
.lobby button:enabled:hover,.feedback button:enabled:hover { border-color:var(--game-accent); }
.lobby button:disabled,.feedback button:disabled { opacity:.56; cursor:default; }
.lobby button:focus-visible,.feedback button:focus-visible { outline:2px solid var(--game-accent); outline-offset:2px; }
.lobby button.primary { background:var(--game-accent); color:white; border-color:transparent; padding-inline:20px; }
.lobby button:is(.quiet,.link) { padding-inline:0; background:none; border:0; }
.lobby button.link { color:var(--game-ink); font-weight:600; }
.lobby button:is(.quiet,.link):enabled:hover { text-decoration:underline; text-underline-offset:3px; }
.team,.market,.feedback { scroll-margin-top:calc(var(--fp-nav-h,58px) + 20px); outline:0; }
.feedback [role=alert] { color:var(--fp-danger-ink); }
.lobby .identity,.lobby .team { display:flex; flex-direction:column; justify-content:space-between; }
.identity .person { flex:1; }
.person { gap:10px; color:var(--fp-title); min-width:0; }
.person img { object-fit:cover; border-radius:12px; flex:none; }
.person span { min-width:0; overflow-wrap:anywhere; }
.person small,.person strong { display:block; }
.person strong { font-size:15px; }
.identity .account-stats { display:flex; gap:12px 30px; margin:16px 0 0; }
.account-stats dd { color:var(--fp-title); font-size:clamp(20px,2vw,27px); font-weight:650; line-height:1.4; }
.account-stats div:first-child dd { color:var(--game-ink); }
.host { border-top:1px solid var(--fp-border); padding-top:12px; margin-top:6px; }
.host strong { margin-right:auto; }
.slots { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr)); gap:10px; flex:1; }
.team header { margin-bottom:14px; }
.slots li,.team .join {
  display:flex; flex-direction:column; justify-content:space-between; gap:10px;
  min-width:0; padding:14px; border-radius:10px; background:var(--game-soft);
}
.slots li.vacant { border:1px dashed var(--fp-border-strong); background:var(--fp-elevated); }
.slots strong,.stats b { color:var(--fp-title); }
.slots strong { font-size:16px; }
.slots progress { display:block; width:100%; height:6px; border:0; accent-color:var(--game-accent);
  border-radius:8px; background:var(--fp-border); overflow:hidden; }
.slots progress::-webkit-progress-bar { background:var(--fp-border); }
.slots progress::-webkit-progress-value { background:var(--game-accent); border-radius:8px; }
.actions button:not(.primary) { font-size:13px; padding-inline:8px; }
.team .unlock { margin-top:8px; }
.team .join { align-items:flex-start; justify-content:center; line-height:1.7; }
.team .join h3 { font-size:17px; }
.shortcuts { justify-content:center; flex-wrap:wrap; }
.shortcuts button { flex:1; justify-content:center; min-height:44px; color:var(--fp-title); }
.shortcuts svg { color:var(--game-ink); }
.dot { width:7px; height:7px; border-radius:50%; background:var(--game-accent); }
.rules { line-height:1.8; }
.rules p+p { margin-top:6px; }
.lobby .filters { background:var(--fp-elevated); border-radius:9px; padding:3px; gap:2px; }
.filters button { background:transparent; border:0; color:var(--fp-muted); }
.filters button[aria-pressed=true],.directory button:enabled,.shortcuts button[aria-expanded=true] {
  background:var(--game-soft); color:var(--game-ink); border-color:transparent; font-weight:600;
}
.hint { margin-block:5px 16px; }
.empty { padding-block:26px; text-align:center; }
.directory { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,322px),1fr)); gap:12px; }
.directory li { min-width:0; display:grid; grid-template-columns:minmax(0,1fr) auto;
  align-items:center; gap:12px; padding:14px; border-radius:10px; border:1px solid var(--fp-border); }
.quote { grid-column:1/-1; padding-top:10px; border-top:1px solid var(--fp-border); align-self:end; }
.quote dd { font-weight:600; font-size:14px; }
.quote dt { flex:none; }
.market footer { justify-content:center; margin-top:18px; flex-wrap:wrap; }
@media(max-width:900px) {
  .lobby { grid-template-columns:minmax(0,1fr); }
  .slots { grid-template-columns:minmax(0,1fr); }
  .slots li { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px 12px; }
  .slots .actions { grid-column:2; grid-row:1/4; align-content:center; flex-direction:column; justify-content:center; }
  .slots .stats { gap:2px 6px; }
  .slots progress { grid-column:1; }
}
@media(max-width:640px) {
  .lobby button { min-height:42px; }
  .lobby { gap:12px; }
  .lobby .identity { padding-block:12px; }
  .identity .account-stats { margin-top:10px; }
  .host { margin-top:0; padding-top:8px; }
  .lobby .shortcuts { gap:6px; }
  .shortcuts button { font-size:13px; padding-inline:3px; gap:4px; }
  .shortcuts svg { width:17px; }
  .slots li { padding:11px; }
  .slots .actions small { font-size:12px; }
  .market .filters { width:100%; }
  .filters button { flex:1; padding-inline:4px; }
  .directory li { padding:12px 0; border-width:1px 0 0; border-radius:0; gap:6px; }
  .directory .quote { padding:0; border:0; justify-content:start; gap:4px 20px; }
  .directory { gap:2px; }
}
@media(max-width:375px) {
  .shortcuts svg { display:none; }
  .slots li { display:flex; }
  .slots .actions { flex-direction:row; justify-content:space-between; }
}
</style>
