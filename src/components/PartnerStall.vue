<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePartnersStore } from '@/stores/partners'
import { useAuthStore } from '@/stores/auth'
import { fpConfirm } from '@/composables/useDialog'
import { gameScene } from '@/utils/parkGameArt'
import { stallCards, stallCustomers, stallDishes, type StallCard, type StallCustomer, type StallDish } from '@/api/v3-partners'

const customers = {
  commuter: { name: '末班车乘客', request: '我赶末班车，想吃点清淡的。能拿在手上走吗？' },
  musician: { name: '刚散场的乐手', request: '再来一首之前，想吃串够辣的，边走边吃！' },
  fisher: { name: '夜航归来的渔人', request: '吹了一夜海风，想守着热锅，喝口鲜鲜的海带汤。' },
}
const materials: Record<StallCard,string> = { broth:'清汤', cup:'外带纸杯', chili:'红辣椒', skewer:'竹签', kelp:'鲜海带', pot:'小砂锅' }
const dishes: Record<StallDish,string> = { 'clear-cup':'清汤鱼丸杯', 'pepper-skewer':'香辣鱼丸串', 'kelp-pot':'海带鱼丸锅' }
const resultNames = { invited:'已递客单', accepted:'已接班', served:'已出餐', declined:'对方婉拒了这单', cancelled:'这张客单已收起', expired:'这张交接单已失效' }
const props = defineProps<{ initialOpen?: boolean }>()
const game = usePartnersStore(), auth = useAuthStore()
const open = ref(!!props.initialOpen), section = ref<'order'|'book'|'decor'>('order')
const stallPanel = ref<HTMLElement | null>(null)
const peer = ref(''), customer = ref<StallCustomer>('commuter'), cards = ref<StallCard[]>([]), dish = ref<StallDish>()
const preview = ref<'plain'|'lantern'>('plain')
const stall = computed(() => game.stall)
const active = computed(() => stall.value?.active)
const partner = computed(() => stall.value?.peers.find(p => p.relation === peer.value))
const locked = computed(() => game.busy || !!game.pending || game.loading || !!game.stallError)
const actor = computed(() => auth.account?.oId)
const myCook = computed(() => active.value?.cook === actor.value)
const selectedTheme = computed(() => section.value === 'decor' && open.value ? preview.value : active.value?.theme ?? stall.value?.theme)
let timer: ReturnType<typeof setTimeout> | undefined
let checkout: AbortController | null = null
function schedule() {
  clearTimeout(timer)
  if (open.value && !document.hidden) timer = setTimeout(async () => {
    if (!game.stallLoading && !game.busy && !game.pending) await game.loadStall()
    schedule()
  }, 12000)
}
function onVisibility() {
  if (!document.hidden && open.value && !game.busy && !game.pending) void game.loadStall()
  schedule()
}
function enter() {
  open.value = true
  void game.loadStall()
  schedule()
}
async function visit() {
  if (!open.value) enter()
  await nextTick()
  stallPanel.value?.scrollIntoView({ block:'start' })
}
defineExpose({ visit })
function close() {
  checkout?.abort()
  open.value = false
  section.value = 'order'
  schedule()
}
watch(() => stall.value?.peers.map(p => p.relation).join('|'), () => {
  if (!partner.value) peer.value = stall.value?.peers[0]?.relation ?? ''
}, { immediate:true })
watch(() => [active.value?.id,active.value?.status], ([id,status], previous) => {
  if (id !== previous?.[0] || status !== previous?.[1]) dish.value = undefined
  if (id && id !== previous?.[0]) cards.value = []
})
watch([() => stall.value?.theme,section], () => { preview.value = stall.value?.theme ?? 'plain' })
watch([() => stall.value?.lanternPrice,() => stall.value?.coins,() => stall.value?.lanternOwned,actor], () => checkout?.abort(), { flush:'sync' })
watch(() => props.initialOpen, requested => { if (requested) void visit() }, { flush:'post' })
onMounted(() => {
  document.addEventListener('visibilitychange',onVisibility)
  if (props.initialOpen) stallPanel.value?.scrollIntoView({ block:'start' })
  void game.loadStall()
  schedule()
})
onUnmounted(() => { open.value = false; checkout?.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange',onVisibility) })
function invite() {
  const link = partner.value
  if (locked.value || !link || cards.value.length !== 2 || active.value) return
  void game.submit({ action:'stall-invite', peer:link.id, relation:link.relation, customer:customer.value, cards:[...cards.value] })
}
async function decorate() {
  const s = stall.value
  if (!s || !s.joined || locked.value || preview.value === s.theme) return
  if (preview.value === 'plain' || s.lanternOwned) {
    void game.submit({ action:'stall-decor-equip', theme:preview.value })
    return
  }
  if (s.coins < s.lanternPrice || checkout) return
  const controller = new AbortController()
  checkout = controller
  const price = s.lanternPrice, balance = s.coins
  try {
    const confirmed = await fpConfirm({ title:'解锁鱼灯摊幌', message:'永久解锁并挂上鱼灯，支付 ' + price + ' 游园币，余额将为 ' + (balance-price) + '。', confirmText:'确认支付 ' + price + ' 游园币', signal:controller.signal })
    if (confirmed && !controller.signal.aborted && !locked.value && !stall.value?.lanternOwned && stall.value?.lanternPrice === price && stall.value.coins === balance)
      await game.submit({ action:'stall-decor-buy', price })
  } finally { checkout = null }
}
</script>
<template>
  <section ref="stallPanel" class="stall" :class="{ compact: !open }" aria-label="双人夜市鱼丸摊">
    <div class="scenery" :class="{ lit: selectedTheme === 'lantern' }">
      <img class="stall-art" :src="gameScene('stall')" alt="" width="1200" height="800">
      <div v-if="selectedTheme === 'lantern'" class="lights" aria-label="鱼灯摊幌"><i></i><i></i><i></i></div>
      <div class="shop-sign"><small>双人夜市</small><h2>鱼丸摊</h2>
        <p v-if="!open">你来备料，搭子掌勺。</p>
        <button v-if="!open" type="button" @click="enter">{{ active ? (myCook ? '查看交接单' : '查看这单进展') : '进摊看看' }} ›</button>
      </div>
    </div>
    <div v-if="open" class="counter">
      <div class="bar"><div class="views" aria-label="夜市玩法">
        <button v-for="s in (['order','book','decor'] as const)" :key="s" type="button" :aria-pressed="section === s" @click="section = s">{{ ({order:'接力开摊',book:'招牌菜谱',decor:'摊位换装'})[s] }}</button>
      </div><button class="quiet" type="button" @click="close">收起</button></div>
      <p v-if="game.stallError" role="alert">{{ game.stallError }} <button class="quiet" type="button" @click="game.loadStall()">重试</button></p>
      <p v-else-if="!stall" role="status">正在看交接板…</p>
      <template v-if="stall">
        <div v-if="section === 'order'" class="work">
          <template v-if="active">
            <small class="eyebrow">{{ active.runnerName }} 备料 · {{ active.cookName }} 掌勺</small>
            <h3>{{ customers[active.customer].name }}</h3>
            <p class="order-line">“{{ customers[active.customer].request }}”</p>
            <div class="packed" aria-label="已备食材"><b v-for="c in active.cards" :key="c">{{ materials[c] }}</b></div>
            <div v-if="active.status === 'invited' && myCook" class="buttons">
              <button class="primary" type="button" :disabled="locked" @click="game.submit({action:'stall-accept',order:active.id})">接单掌勺</button>
              <button type="button" :disabled="locked" @click="game.submit({action:'stall-decline',order:active.id})">婉拒</button>
            </div>
            <template v-else-if="active.status === 'accepted' && myCook">
              <fieldset class="dish-picker"><legend>选一道做法</legend>
                <label v-for="id in stallDishes" :key="id"><input v-model="dish" type="radio" name="stall-dish" :value="id"><span><img :src="gameScene(id)" alt="" width="70" height="54"><b>{{ dishes[id] }}</b></span></label>
              </fieldset>
              <button class="primary" type="button" :disabled="locked || !dish" @click="dish && game.submit({action:'stall-serve',order:active.id,dish})">出餐</button>
            </template>
            <p v-else role="status">{{ active.status === 'invited' ? '客单已递出，等搭子接班。' : '搭子已接班，正在掌勺。' }}</p>
            <button v-if="!myCook || active.status === 'accepted'" class="quiet" type="button" :disabled="locked" @click="game.submit({action:'stall-cancel',order:active.id})">{{ active.status === 'accepted' ? '结束此单' : '收回邀请' }}</button>
          </template>
          <template v-else>
            <div v-if="stall.last" class="last" role="status">
              <img v-if="stall.last.dish" :src="gameScene(stall.last.dish)" width="58" height="46" alt="">
              <div><b>{{ stall.last.dish ? dishes[stall.last.dish] + ' · ' + '★'.repeat(stall.last.stars) : resultNames[stall.last.status] }}</b>
                <p>{{ stall.last.review || (stall.last.runnerName + ' 与 ' + stall.last.cookName) }}</p></div>
            </div>
            <template v-if="stall.joined && stall.peers.length">
              <div class="selects"><label>掌勺搭子<select v-model="peer"><option v-for="p in stall.peers" :key="p.relation" :value="p.relation">{{ p.name }}</option></select></label>
                <label>今夜客人<select v-model="customer" @change="cards = []"><option v-for="c in stallCustomers" :key="c" :value="c">{{ customers[c].name }}</option></select></label></div>
              <p class="order-line">“{{ customers[customer].request }}”</p>
              <fieldset class="prep"><legend>给搭子留两样备料</legend>
                <label v-for="id in stallCards" :key="id"><input v-model="cards" type="checkbox" :value="id" :disabled="cards.length === 2 && !cards.includes(id)"><span>{{ materials[id] }}</span></label>
              </fieldset>
              <button class="primary" type="button" :disabled="locked || !partner || cards.length !== 2" @click="invite">递交客单</button>
            </template>
            <p v-else>{{ stall.joined ? '和一位鱼友搭班，就能邀请对方来掌勺。' : '先加入搭子社，再和鱼友来开摊。' }}</p>
          </template>
        </div>
        <div v-else-if="section === 'book'" class="cookbook"><h3>招牌菜谱 <small>{{ stall.recipes.length }} / 3</small></h3>
          <div class="dishes"><div v-for="id in stallDishes" :key="id" :class="{ missing: !stall.recipes.some(r => r.dish === id) }">
            <img :src="gameScene(id)" alt="" width="96" height="70"><b>{{ dishes[id] }}</b>
            <template v-for="r in stall.recipes.filter(r => r.dish === id)" :key="r.id"><small>{{ r.runnerName }} 备料</small><small>{{ r.cookName }} 掌勺</small></template>
            <small v-if="!stall.recipes.some(r => r.dish === id)">首次出餐后收录</small></div></div>
        </div>
        <div v-else class="decor"><h3>摊位换装</h3><p>我的游园币 <strong>{{ stall.coins.toLocaleString('zh-CN') }}</strong></p>
          <fieldset class="prep"><legend>选摊饰看效果</legend>
            <label><input v-model="preview" type="radio" name="stall-theme" value="plain"><span>原木小摊</span></label>
            <label><input v-model="preview" type="radio" name="stall-theme" value="lantern"><span>鱼灯摊幌</span></label></fieldset>
          <button class="primary" type="button" :disabled="locked || !stall.joined || preview === stall.theme || (preview === 'lantern' && !stall.lanternOwned && stall.coins < stall.lanternPrice)" @click="decorate">{{ preview === stall.theme ? '当前摊饰' : preview === 'plain' || stall.lanternOwned ? '免费换上' : '永久解锁 · ' + stall.lanternPrice + ' 游园币' }}</button>
        </div>
      </template>
    </div>
  </section>
</template>
<style scoped>
.stall { grid-column:1/-1; display:grid; grid-template-columns:minmax(15rem,.78fr) minmax(0,1.22fr); overflow:hidden; border-radius:var(--fp-panel-radius,14px); border:1px solid var(--fp-border); background:var(--fp-card); color:var(--fp-text); }
.stall.compact { display:block; }
.stall { scroll-margin-block-start:calc(var(--fp-nav-h,58px) + 16px); overflow-wrap:anywhere; }
.stall h2,.stall h3,.stall p,.stall fieldset { margin:0; }
.scenery { position:relative; min-height:14rem; isolation:isolate; display:flex; align-items:flex-end; background:#42362d; color:#fff2d8; }
.compact .scenery { min-height:9.2rem; }
.stall-art { z-index:-2; position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:54% 53%; }
.scenery::before { position:absolute; z-index:-1; content:""; inset:0; background:linear-gradient(13deg,#21190bd9,transparent 70%); }
.compact .scenery::before { background:linear-gradient(90deg,#21190bea,#21190b99 34%,transparent 76%); }
.shop-sign { padding:1.3rem 1.55rem; text-shadow:0 1px 4px #241c14; }
.shop-sign small,.eyebrow { font-size:.8rem; letter-spacing:.12em; }
.stall .shop-sign h2,.stall .shop-sign small { color:#fff2d8; }
.shop-sign h2 { font-family:ui-serif,'Songti SC',serif; font-size:clamp(1.7rem,3vw,2.7rem); }
.shop-sign button { margin-top:.5rem; }
.stall button { font:inherit; color:var(--fp-text); background:var(--fp-card); border:1px solid var(--fp-border); border-radius:.45rem; padding:.4rem .75rem; cursor:pointer; }
.stall button:disabled { cursor:default; opacity:.55; }
.stall button:enabled:hover { border-color:var(--fp-primary); }
.stall .primary,.stall .shop-sign button { background:#793b2a; border:1px solid #a16642; color:#fff3df; }
.stall .quiet { color:var(--fp-muted); background:transparent; }
.counter { padding:1.1rem 1.25rem 1.25rem; display:grid; align-content:start; gap:1rem; min-width:0; }
.bar,.views,.buttons,.selects,.packed { display:flex; align-items:center; flex-wrap:wrap; gap:.45rem; }
.bar { justify-content:space-between; }
.views button { border:0; background:transparent; }
.views button[aria-pressed=true] { background:var(--game-soft); color:var(--game-ink); }
.work,.cookbook,.decor { display:grid; gap:.7rem; align-content:start; justify-items:start; }
.order-line { border-inline-start:3px solid #bf8755; padding:.22rem .65rem; }
.selects label,.decor p,.eyebrow { font-size:.86rem; color:var(--fp-muted); }
.selects select { display:block; border:1px solid var(--fp-border); border-radius:.35rem; padding:.35rem .42rem; background:var(--fp-card); color:var(--fp-text); }
.stall fieldset { padding:0; border:0; }
.stall legend { margin-bottom:.35rem; font-size:.84rem; color:var(--fp-muted); }
.prep,.dish-picker { display:flex; flex-wrap:wrap; gap:.3rem; }
.prep label,.dish-picker label { position:relative; cursor:pointer; }
.prep input,.dish-picker input { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.prep span,.packed b,.dish-picker label span { display:block; padding:.38rem .58rem; border:1px solid var(--fp-border); border-radius:.4rem; font-size:.88rem; }
.prep input:checked + span,.dish-picker input:checked + span,.packed b { background:var(--game-soft); color:var(--game-ink); border-color:var(--game-accent); }
.prep input:disabled + span { opacity:.55; }
input:focus-visible + span { outline:2px solid var(--fp-primary); outline-offset:2px; }
.dish-picker span,.dishes > div { text-align:center; }
.dish-picker img,.dishes img { display:block; width:100%; object-fit:contain; margin-bottom:.28rem; }
.dish-picker img { height:4.5rem; }
.dishes img { height:clamp(5rem,8vw,7rem); }
.last { width:100%; display:flex; align-items:center; gap:.6rem; border-bottom:1px solid var(--fp-border); padding-bottom:.65rem; }
.last img { object-fit:contain; flex:none; } .last p,.dishes small { color:var(--fp-muted); font-size:.82rem; }
.dishes { display:grid; gap:.6rem; grid-template-columns:repeat(3,minmax(0,1fr)); width:100%; }
.dishes b,.dishes small { display:block; }
.dishes .missing img { filter:saturate(.25); opacity:.65; }
.lights { position:absolute; z-index:1; inset:.1rem 1rem auto auto; display:flex; gap:clamp(.5rem,2vw,1.2rem); pointer-events:none; }
.lights i { position:relative; margin-top:.4rem; width:1.7rem; height:2.15rem; border-radius:45%; background:repeating-linear-gradient(90deg,#c9562b 0 3px,#f39948 4px 8px); border-block:4px solid #74582e; box-shadow:0 0 16px #ffc467aa; }
.lights i::before,.lights i::after { content:''; position:absolute; width:2px; height:.7rem; background:#dcb567; left:50%; }
.lights i::before { bottom:100%; } .lights i::after { top:100%; }
.work,.cookbook,.decor,.selects,.selects label,.selects select,.stall fieldset { min-width:0; max-width:100%; }
@media(max-width:760px) {
  .stall { grid-template-columns:minmax(0,1fr); }
  .scenery { min-height:9rem; }
  .counter { padding:.8rem; }
  .stall button,.selects select { min-height:42px; }
  .selects select { font-size:16px; }
  .views { flex:1; gap:2px; }
  .bar button { padding-inline:6px; font-size:13px; }
}
</style>
