<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState, CultivationSupplies, CultivationSupplyId } from '@/api/v3-cultivation'
import { cultivationImage } from '@/utils/cultivationImages'
import { inventoryPillName } from './inventoryPill'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; supplies: CultivationSupplies; locked: boolean }>()
type Order = Extract<CultivationInput, { action: 'supply-buy' }>
const emit = defineEmits<{ command: [order: Order] }>()
const quote = shallowRef<Order>()
let quotedBalance = 0, quotedAmount = 0
const selected = ref<CultivationSupplyId>()
const cancelButton = ref<HTMLButtonElement>()
let invoker: HTMLButtonElement | undefined
const coins = (value: number) => value.toLocaleString('zh-CN')
const goods = computed(() => props.supplies.items.map(item => {
  const stack = { pill: item.id, realm: props.supplies.realm, grade: 0 }
  const food = item.id === 'food'
  const pill = props.catalog.pills.find(p => p.id === item.id)
  const amountHeld = food ? props.player.food : props.player.inventory.find(i =>
    i.pill === stack.pill && i.realm === stack.realm && i.grade === stack.grade)?.quantity ?? 0
  return {
    ...item, amountHeld, name: food ? '灵宠兽粮' : inventoryPillName(props.catalog, { ...stack, quantity: item.amount }),
    use: food ? '携宠出战时，首次受反击可用一份减伤 25%。'
      : [pill?.effectLabels[0], item.id === 'heal' ? '每场可服一次' : '突破后余效结束'].filter(Boolean).join('，') + '。',
  }
}))
const choice = computed(() => goods.value.find(item => item.id === selected.value))
function canBuy(item: typeof goods.value[number]) {
  return item.remaining > 0 && props.supplies.coins >= item.price && props.supplies.realm === props.player.realm
}
function choose(item: typeof goods.value[number], event: MouseEvent) {
  if (props.locked) return
  selected.value = item.id
  invoker = event.currentTarget as HTMLButtonElement
  quotedBalance = props.supplies.coins
  quotedAmount = item.amount
  quote.value = canBuy(item) ? { action: 'supply-buy', item: item.id, realm: props.supplies.realm, price: item.price, date: props.supplies.date } : undefined
  if (quote.value) nextTick(() => cancelButton.value?.focus({ preventScroll: true }))
}
function cancel() {
  quote.value = undefined
  selected.value = undefined
  invoker?.focus({ preventScroll: true })
}
function quoteMatches() {
  const order = quote.value, item = choice.value
  return !!order && !!item && canBuy(item) && props.supplies.date === order.date && props.supplies.realm === order.realm
    && item.id === order.item && item.price === order.price && props.supplies.coins === quotedBalance && item.amount === quotedAmount
}
watch(() => props.supplies, () => { if (quote.value && !quoteMatches()) cancel() })
function buy() {
  const order = quote.value
  if (props.locked || !order || !quoteMatches()) return
  cancel()
  emit('command', order)
}
</script>
<template>
  <section class="station-supplies" aria-label="游园补给摊">
    <header class="supply-hero">
      <img :src="cultivationImage('station-supplies.webp')" alt="" width="1200" height="800">
      <div class="supply-heading"><h3>游园补给</h3><p>每种每日一份，北京时间零点补货</p></div>
    </header>
    <div class="supply-counter"><h4>今日货架</h4><span>我的游园币 <b>{{ coins(supplies.coins) }}</b></span></div>
    <div class="supply-shelf" role="group" aria-label="选择补给">
      <button v-for="item in goods" :key="item.id" type="button" class="supply-card" :data-supply="item.id"
        :aria-pressed="selected === item.id" :disabled="locked" @click="choose(item, $event)">
        <span class="supply-art"><MaterialIcon v-if="item.id === 'food'" kind="food" /><PillIcon v-else :pill="item.id" :grade="0" /></span>
        <strong>{{ item.name }}</strong>
        <small>{{ item.amount }} {{ item.id === 'food' ? '份' : '枚' }} · 已有 {{ item.amountHeld }}</small>
        <span class="supply-price">{{ coins(item.price) }} 游园币</span>
        <small v-if="!item.remaining" class="sold">今日已购</small>
      </button>
    </div>
    <div v-if="choice" class="supply-order" role="group" aria-label="确认购买补给" @keydown.esc.stop.prevent="cancel">
      <div><strong>{{ choice.name }} ×{{ choice.amount }}</strong><p>{{ choice.use }}</p>
        <p v-if="quote">支付后余额 <b>{{ coins(supplies.coins - quote.price) }}</b> 游园币</p>
        <p v-else-if="!choice.remaining">今日已购，明日可再来。</p>
        <p v-else-if="supplies.coins < choice.price">还差 {{ coins(choice.price - supplies.coins) }} 游园币。</p>
      </div>
      <div v-if="quote" class="supply-actions"><button ref="cancelButton" type="button" @click="cancel">取消</button>
        <button type="button" class="cult-primary" :disabled="locked" @click="buy">确认支付 {{ coins(quote.price) }} 游园币</button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.station-supplies { display: grid; gap: .65rem; }
.supply-hero { position: relative; overflow: hidden; border-radius: .55rem; background: var(--cult-paper-deep); isolation: isolate; }
.supply-hero img { display: block; width: 100%; height: clamp(6.5rem, 15vh, 10rem); object-fit: cover; object-position: 55% 53%; }
.supply-heading { position: absolute; inset: 0 auto 0 0; display: flex; flex-direction: column; justify-content: center; padding-inline: 1.3rem 3rem;
  background: linear-gradient(90deg, #f4ebd9 0%, #f4ebd9e3 58%, transparent); color: #243c31; }
.supply-heading h3 { margin: 0; font: 600 clamp(1.4rem, 3vw, 2.2rem)/1.2 var(--cult-display); }
.supply-heading p { margin: .35rem 0 0; font-size: .8rem; }
.supply-counter, .supply-order, .supply-actions { display: flex; align-items: center; justify-content: space-between; gap: .65rem; }
.supply-counter h4 { margin: 0; font: 600 1rem var(--cult-display); }
.supply-counter b, .supply-price { color: var(--cult-jade); font-variant-numeric: tabular-nums; }
.supply-shelf { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .55rem; }
.station-supplies .supply-card { position: relative; display: grid; justify-items: center; align-content: start; gap: .25rem;
  min-width: 0; padding: .65rem .35rem; border: 1px solid var(--cult-line); background: var(--cult-paper-elevated); color: var(--cult-ink); }
.station-supplies .supply-card[aria-pressed=true] { border-color: var(--cult-jade); box-shadow: inset 0 0 0 1px var(--cult-jade); }
.supply-card:focus-visible { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.supply-art { display: grid; place-items: center; height: 3.6rem; --pill-size: 3.6rem; --material-size: 3.2rem; }
.supply-card strong { font: 600 1rem/1.35 var(--cult-display); }
.supply-card small { color: var(--cult-reading); }
.supply-price { margin-top: .15rem; font-weight: 700; }
.sold { position: absolute; top: .3rem; right: .35rem; font-size: .7rem; }
.supply-order { border-top: 1px solid var(--cult-line); padding-top: .6rem; }
.supply-order p { margin: .18rem 0 0; font-size: .85rem; }
.supply-actions { flex-wrap: wrap; justify-content: flex-end; }
@container (max-width: 31rem) {
  .supply-shelf { gap: .25rem; }
  .supply-card strong, .supply-price { font-size: .85rem; }
  .supply-order { flex-wrap: wrap; }
}
</style>
