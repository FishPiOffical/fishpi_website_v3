<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import MarketOrders from './MarketOrders.vue'
import { useGardenAction, coins } from './WalletActions'

defineEmits<{ page: [number] }>()
const { store, submit, confirming } = useGardenAction()
const board = computed(() => store.commission!)
const chosen = ref(board.value.materials[0]?.id)
const item = computed(() => board.value.materials.find(m => m.id === chosen.value))
const limit = computed(() => board.value.mine.filter(o => o.mine && (o.state === 'open' || o.state === 'accepted')).length >= 5)
const reason = computed(() => {
  if (limit.value) return '已发布 5 笔委托'
  if (!item.value || !store.wallet) return '暂不可发布'
  if (item.value.fee > store.wallet.balance) return '余额不足'
  return ''
})
function post() {
  if (!item.value || reason.value || !board.value.hasPet) return
  const { id, name, fee } = item.value
  void submit('发布委托', '预付 ' + coins(fee) + ' 游园币，委托鱼友采集' + name + ' × 2。交付时材料放入宠物背包，取消时全额退回。', 'commission-post', { itemId: id, price: fee })
}
</script>

<template>
  <div class="garden-columns">
    <MarketOrders :board="board" commission @page="$emit('page', $event)" />
    <aside class="garden-stack">
      <section class="fp-card">
        <div class="garden-title"><h2>接单进度</h2><span class="garden-note">北京时间</span></div>
        <div class="gp-split"><span>今日完成 {{ board.doneToday }} / 3 单</span><span>本周收入 {{ coins(board.earnedWeek) }} / 1,200 币</span></div>
      </section>
      <form v-if="board.hasPet" class="fp-card gp-form" @submit.prevent="post">
        <div class="garden-title"><h2>发布委托</h2><span class="garden-note">每单 2 件</span></div>
        <label>需要的材料<select v-model="chosen" class="fp-control" required>
          <option v-for="m in board.materials" :key="m.id" :value="m.id">{{ m.name }} · 已有 {{ m.quantity }} 件</option>
        </select></label>
        <output v-if="item">
          <span class="gp-split">预付金额<b>{{ coins(item.fee) }} 币</b></span>
          <span class="gp-split">接单人实收<b>{{ coins(item.fee * 0.8) }} 币</b></span>
        </output>
        <button class="fp-control" type="submit" data-tone="primary" :disabled="!!reason || store.loading || store.busy || !!store.pending || confirming">{{ reason || '发布委托' }}</button>
      </form>
      <p v-else class="fp-card">参与委托前需要先<RouterLink to="/pets">领养宠物</RouterLink>。</p>
      <details class="fp-card gp-rules" open>
        <summary>接单与交付规则</summary>
        <p>接单后新开指定的宠物探索并领取成果，再回来交付 2 件材料。正在进行的探索不计入。结算时扣除 20% 手续费。</p>
        <p>同时最多发布 5 单、接 1 单，同一对鱼友每天限 1 单。接单人可放弃，超时后双方都能取消并退款。</p>
        <p>发布后前 5 分钟，仅近 7 个完整自然日内，停车、搭子营业和宠物兼职合计收入低于 1,200 币的鱼友可接。</p>
      </details>
    </aside>
  </div>
</template>
