<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { GardenPacket } from '@/api/v3-garden'
import PetIcon from '@/components/pets/PetIcon.vue'
import EnvelopeShare from './EnvelopeShare.vue'
import { coins, gardenTime, useGardenAction } from './WalletActions'

defineProps<{ selected: string }>()
const { store, submit, confirming } = useGardenAction()
const state = computed(() => store.envelope!)
const packet = computed(() => state.value.detail)
const labels = { normal: '普通红包', lucky: '拼手气红包', festival: '节日红包', sect: '宗门红包' }
const kind = ref<GardenPacket['kind']>('normal'), amount = ref(100), count = ref(5)
const fee = computed(() => Math.ceil(amount.value / 10))
const cost = computed(() => amount.value + fee.value)
const limited = computed(() => state.value.list.filter(p => p.mine && !p.returned && p.remainingCount).length >= 5)
const blocked = computed(() => confirming.value || store.busy || !!store.pending || store.loading || !store.wallet)
const started = Date.now(), elapsed = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { elapsed.value = Math.max(0, Date.now() - started) }, 1000) })
onBeforeUnmount(() => clearInterval(timer))
const expired = (p: GardenPacket) => state.value.serverNow + elapsed.value >= p.expiresAt
function status(p: GardenPacket) {
  if (p.returned) return '余额已退回'
  if (!p.remainingCount) return '已领完'
  if (expired(p)) return '已过期'
  return '剩余 ' + p.remainingCount + ' / ' + p.count + ' 份'
}
const reason = computed(() => {
  if (!Number.isInteger(amount.value) || amount.value < 10 || amount.value > 2000) return '红包金额限 10 至 2,000 整币'
  if (!Number.isInteger(count.value) || count.value < 1 || count.value > 20) return '份数限 1 至 20 份'
  if (amount.value < count.value) return '每份至少要有 1 币'
  if (kind.value === 'normal' && amount.value % count.value) return '请调整金额或份数，普通红包需要整除'
  if (kind.value === 'sect' && !state.value.hasSect) return '需先加入宗门'
  return ''
})
const insufficient = computed(() => !store.wallet || store.wallet.balance < cost.value)
async function send() {
  if (blocked.value || reason.value || limited.value || insufficient.value) return
  await submit('发出红包', labels[kind.value] + '共 ' + amount.value + ' 币，分 ' + count.value + ' 份，含手续费共扣 ' + coins(cost.value) + ' 游园币。发出后可分享，24 小时后可手动退回剩余金额。',
    'envelope-send', { kind: kind.value, amount: amount.value, count: count.value, fee: fee.value })
}
function claim(p: GardenPacket) {
  if (blocked.value || p.received || p.mine || p.returned || !p.remainingCount || expired(p) || state.value.claimedToday >= 3) return
  void submit('领取红包', '领取 1 份' + labels[p.kind] + '，占用今天 1 次领取额度。', 'envelope-claim', { id: p.id })
}
function refund(p: GardenPacket) {
  if (blocked.value || !p.mine || p.returned || !p.remainingCount || !expired(p)) return
  void submit('退回余额', '将未领的 ' + coins(p.remainingAmount) + ' 游园币退回钱包。手续费不退。', 'envelope-refund', { id: p.id })
}
</script>

<template>
  <div class="garden-columns">
    <div class="garden-stack">
      <section v-if="packet" class="fp-card gp-envelope">
        <div class="garden-title">
          <h2>{{ labels[packet.kind] }}</h2>
          <RouterLink to="/garden?tab=envelope">返回列表</RouterLink>
        </div>
        <div class="gp-packet">
          <PetIcon name="gift" />
          <span>{{ packet.received ? '你领取了' : packet.mine ? '你发出了' : '红包总额' }}</span>
          <strong>{{ coins(packet.received || packet.amount) }} 游园币</strong>
          <span>{{ status(packet) }} · {{ gardenTime(packet.expiresAt) }} 到期</span>
          <template v-if="!packet.returned && packet.remainingCount">
            <button v-if="expired(packet) && packet.mine" class="fp-control" type="button" :disabled="blocked" @click="refund(packet)">退回余额</button>
            <template v-else-if="!expired(packet) && !packet.received && !packet.mine">
              <button class="fp-control" type="button" :disabled="blocked || state.claimedToday >= 3" @click="claim(packet)">
                {{ state.claimedToday >= 3 ? '今日领取已达上限' : '领取红包' }}
              </button>
            </template>
          </template>
        </div>
        <p v-if="packet.mine" class="garden-note">手续费 {{ coins(packet.fee) }} 币 · 未领取 {{ coins(packet.remainingAmount) }} 币</p>
        <EnvelopeShare v-if="packet.mine && !packet.returned && packet.remainingCount && !expired(packet)" :packet="packet" />
      </section>
      <p v-else-if="selected" role="alert" class="fp-card">没有找到这个红包。<RouterLink to="/garden?tab=envelope">返回列表</RouterLink></p>
      <section class="fp-card">
        <div class="garden-title"><h2>我的红包</h2><span class="garden-note">今日已领 {{ state.claimedToday }} / 3 个</span></div>
        <p v-if="!state.list.length" class="gp-empty">暂无收发记录</p>
        <ul class="gp-orders">
          <li v-for="row in state.list" :key="row.id">
            <PetIcon name="coin" class="gp-income" />
            <div class="gp-order-copy">
              <h3>{{ row.mine ? '发出' : '收到' }} · {{ labels[row.kind] }}</h3>
              <p class="garden-note">{{ status(row) }} · {{ gardenTime(row.expiresAt) }} 到期</p>
            </div>
            <b :class="row.mine ? 'gp-out' : 'gp-income'">{{ row.mine ? '−' + coins(row.amount + row.fee) : '+' + coins(row.received) }} 币</b>
            <RouterLink :to="{ path: '/garden', query: { tab: 'envelope', id: row.id } }">
              {{ row.mine && expired(row) && row.remainingCount && !row.returned ? '去退款' : '详情' }}
            </RouterLink>
          </li>
        </ul>
        <p v-if="state.list.length" class="garden-note">最多展示 20 条记录，发出金额含手续费。</p>
      </section>
    </div>
    <form class="fp-card gp-form" @submit.prevent="send">
      <div class="garden-title"><h2>发游园红包</h2></div>
      <label>红包类型<select v-model="kind" class="fp-control">
        <option v-for="(label, id) in labels" :key="id" :value="id" :disabled="id === 'sect' && !state.hasSect">{{ label }}{{ id === 'sect' && !state.hasSect ? '（需先加入宗门）' : '' }}</option>
      </select></label>
      <p class="garden-note">{{ kind === 'normal' ? '每份金额相同。' : kind === 'sect' ? '仅同宗门的鱼友可以领取，金额随机。' : '每份金额随机，至少 1 币。' }}每人每天限领 3 个，不可自领。</p>
      <label>总额（10～2,000 币）<input v-model.number="amount" type="number" inputmode="numeric" min="10" max="2000" required class="fp-control" /></label>
      <label>份数（1～20 份）<input v-model.number="count" type="number" inputmode="numeric" min="1" max="20" required class="fp-control" /></label>
      <p v-if="reason" role="status" class="garden-note">{{ reason }}</p>
      <output v-else>
        <span v-if="kind === 'normal'" class="gp-split">每份<b>{{ coins(amount / count) }} 币</b></span>
        <span class="gp-split">手续费（10% 向上取整）<b>{{ coins(fee) }} 币</b></span>
        <span class="gp-split">合计扣除<b>{{ coins(cost) }} 币</b></span>
      </output>
      <p class="garden-note">发出后手动分享，24 小时后可在详情退回未领金额。手续费不退。同时最多 5 个未结清红包。</p>
      <button class="fp-control" type="submit" data-tone="primary" :disabled="blocked || !!reason || insufficient || limited">
        {{ limited ? '未结清红包已达上限' : !reason && insufficient ? '余额不足' : '发出红包' }}
      </button>
    </form>
  </div>
</template>
<style scoped>
.gp-envelope { display: grid; gap: 12px; }
.gp-envelope .garden-title { margin-bottom: 0; }
.gp-packet {
  display: grid; justify-items: center; gap: 10px; grid-template-columns: minmax(0,1fr);
  padding: 25px 12px; color: #fff3db; border-radius: var(--fp-panel-radius);
  background: radial-gradient(ellipse 80% 130% at top, #177b68 0 65%, #ffce7c 65.2%, #09534f 65.8%);
}
.gp-packet strong { font-size: clamp(24px,4vw,34px); }
.gp-packet svg { width: 31px; height: 31px; }
.gp-packet button.fp-control { color: #094639; background: #ffe1a8; border-color: #ffe1a8; padding-inline: 28px; }
</style>
