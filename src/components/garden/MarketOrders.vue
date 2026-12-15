<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { GardenMarket, GardenTrade } from '@/api/garden-trade'
import FpPagination from '@/components/FpPagination.vue'
import MarketMaterial from './MarketMaterial.vue'
import { useGardenAction, coins, gardenTime } from './WalletActions'

const props = defineProps<{ board: GardenMarket; commission?: boolean }>()
defineEmits<{ page: [number] }>()
const { store, confirming, submit } = useGardenAction()
const blocked = computed(() => !props.board.hasPet || !store.wallet || store.busy || store.loading || !!store.pending || confirming.value)
const active = computed(() => props.board.mine.filter(o => o.state === 'accepted' || o.state === 'open'))
const closed = computed(() => props.board.mine.filter(o => o.state === 'done' || o.state === 'cancelled'))
const orders = computed(() => [...active.value, ...closed.value])
const accepted = computed(() => active.value.some(order => order.assigned))
const label = (order: GardenTrade) => props.board.materials.find(m => m.id === order.itemId)!
const item = (order: GardenTrade) => label(order).name + ' × ' + order.quantity
const started = Date.now(), elapsed = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  if (props.commission) timer = setInterval(() => { elapsed.value = Math.max(0, Date.now() - started) }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
function expired(row: GardenTrade) {
  return row.state === 'accepted' && !!store.wallet && row.expiresAt <= store.wallet.serverNow + elapsed.value
}
function unavailable(row: GardenTrade) {
  if (!props.commission) return !store.wallet || store.wallet.balance < row.price ? '余额不足' : ''
  if (accepted.value) return '已有接单'
  const state = store.commission
  if (state && state.doneToday >= 3) return '今日已满'
  return state && state.earnedWeek + row.payout > 1200 ? '周额度不足' : ''
}
function take(row: GardenTrade) {
  if (blocked.value || unavailable(row)) return
  const { id, price } = row
  if (props.commission) {
    void submit('接取委托', '接单后 2 小时内新开「' + label(row).place + '」探索并领取成果，交付' + item(row) + '，到手 ' + coins(row.payout) + ' 游园币。', 'commission-accept', { id, price })
  } else {
    void submit('购买材料', '花费 ' + coins(price) + ' 游园币购买' + item(row) + '，材料将放入宠物背包。', 'market-buy', { id, price })
  }
}
function cancel(row: GardenTrade) {
  if (blocked.value) return
  if (!props.commission) void submit('下架材料', item(row) + ' 将退回宠物背包。', 'market-cancel', { id: row.id })
  else void submit(row.assigned ? '放弃委托' : '撤销委托', '取消' + item(row) + ' 的委托，' + coins(row.price) + ' 游园币将退还发布人。', 'commission-cancel', { id: row.id })
}
function deliver(row: GardenTrade) {
  if (blocked.value || !row.ready || expired(row)) return
  void submit('交付材料', '从宠物背包交付' + item(row) + '，实收 ' + coins(row.payout) + ' 游园币。', 'commission-deliver', { id: row.id })
}
const status = { open: '待接单', accepted: '采集中', done: '已完成', cancelled: '已取消' }
</script>
<template>
  <div class="garden-stack">
    <section class="fp-card" :style="active.length ? {} : { order: 1 }">
      <div class="garden-title"><h2>{{ commission ? '我的委托' : '我的交易' }}</h2><span class="garden-note">进行中及最近 10 笔记录</span></div>
      <p v-if="!orders.length" class="gp-empty">暂无{{ commission ? '委托' : '交易' }}记录</p>
      <ul v-else class="gp-orders">
        <li v-for="row in orders" :key="row.id">
          <MarketMaterial :name="label(row).name" />
          <div class="gp-order-copy">
            <h3>{{ item(row) }} · {{ row.mine ? (commission ? '我发布的' : '我出售的') : (commission ? '我接的' : '我买的') }}</h3>
            <p class="garden-note">
              {{ !commission && row.state === 'open' ? '在售' : expired(row) ? '已超时' : status[row.state] }}
              · 总价 {{ coins(row.price) }} 币<span v-if="row.state !== 'cancelled' && (commission ? row.assigned : row.mine)"> · 到手 {{ coins(row.payout) }} 币</span>
            </p>
            <p v-if="row.state === 'accepted' && !expired(row)" class="garden-note">
              {{ gardenTime(row.expiresAt) }} 截止
              <template v-if="row.assigned && !row.ready"> · 新开「{{ label(row).place }}」探索，领取后备齐 {{ row.quantity }} 件再来交付。</template>
            </p>
          </div>
          <div v-if="row.state === 'open' || row.state === 'accepted' && (row.assigned || expired(row))" class="gp-order-actions">
            <button class="fp-control" type="button" :disabled="blocked" @click="cancel(row)">{{ commission ? row.mine ? '撤销委托' : '放弃委托' : '下架材料' }}</button>
            <template v-if="row.assigned && !expired(row)">
              <button v-if="row.ready" class="fp-control" data-tone="primary" type="button" :disabled="blocked" @click="deliver(row)">交付材料</button>
              <RouterLink v-else to="/pets#pet-activities">去探索 →</RouterLink>
            </template>
          </div>
        </li>
      </ul>
    </section>
    <section id="garden-orders" class="fp-card">
      <div class="garden-title">
        <h2>{{ commission ? '可接委托' : '在售材料' }}</h2>
        <span class="garden-note">{{ commission ? '接单后 2 小时内交付' : '整单购买，材料直接入背包' }}</span>
      </div>
      <p v-if="!board.orders.length" class="gp-empty">{{ commission ? '暂时没有可接的委托' : '暂时没有鱼友在出售材料' }}</p>
      <ul v-else class="gp-orders">
        <li v-for="row in board.orders" :key="row.id">
          <MarketMaterial :name="label(row).name" />
          <div class="gp-order-copy">
            <h3>{{ item(row) }}</h3>
            <p class="garden-note">{{ commission ? label(row).place + ' · 结算费 ' + (row.price - row.payout) + ' 币' : '单价 ' + coins(row.price / row.quantity) + ' 币' }}</p>
          </div>
          <b :class="commission ? 'gp-income' : 'gp-out'">{{ commission ? '到手 ' + coins(row.payout) : '共 ' + coins(row.price) }} 币</b>
          <button class="fp-control" type="button" :data-tone="commission ? 'primary' : undefined" :disabled="blocked || !!unavailable(row)" @click="take(row)">
            {{ unavailable(row) || (commission ? '接取委托' : '购买材料') }}
          </button>
        </li>
      </ul>
      <FpPagination v-if="board.pageCount > 1 || board.page > 1" :page="board.page" :page-count="board.pageCount" label="交易分页" @change="$emit('page', $event)" />
    </section>
  </div>
</template>
