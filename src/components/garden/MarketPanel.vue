<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import MarketOrders from './MarketOrders.vue'
import { useGardenAction, coins } from './WalletActions'

defineEmits<{ page: [number] }>()
const { store, confirming, submit } = useGardenAction()
const board = computed(() => store.market!)
const chosen = ref((board.value.materials.find(m => m.quantity > 0) ?? board.value.materials[0])?.id)
const item = computed(() => board.value.materials.find(m => m.id === chosen.value))
const quantity = ref(1), unitPrice = ref(item.value?.min ?? 0)
watch(chosen, () => { quantity.value = 1; unitPrice.value = item.value?.min ?? 0 })
const maxQuantity = computed(() => Math.min(10, item.value?.quantity ?? 0))
const price = computed(() => unitPrice.value * quantity.value)
const payout = computed(() => price.value - Math.ceil(price.value / 10))
const reason = computed(() => {
  if (!item.value || !board.value.hasPet) return '暂不可上架'
  if (board.value.mine.filter(o => o.mine && o.state === 'open').length >= 5) return '在售材料已满 5 单'
  if (!maxQuantity.value) return '背包没有这种材料'
  if (!Number.isInteger(quantity.value) || quantity.value < 1 || quantity.value > maxQuantity.value) return '请填写 1 至 ' + maxQuantity.value + ' 件'
  if (!Number.isInteger(unitPrice.value) || unitPrice.value < item.value.min || unitPrice.value > item.value.max) return '请按限价填写整数单价'
  return ''
})
function post() {
  if (!item.value || reason.value) return
  void submit('上架材料', '上架' + item.value.name + ' × ' + quantity.value + ' 将从背包扣除材料。成交后获得 ' + coins(payout.value) + ' 游园币，下架时退回未售材料。',
    'market-post', { itemId: item.value.id, quantity: quantity.value, unitPrice: unitPrice.value })
}
</script>
<template>
  <div class="garden-columns">
    <MarketOrders :board="board" @page="$emit('page', $event)" />
    <aside class="garden-stack">
      <form v-if="board.hasPet" class="fp-card gp-form" @submit.prevent="post">
        <div class="garden-title"><h2>出售材料</h2><RouterLink to="/pets#pet-activities">去探索 →</RouterLink></div>
        <label>背包材料<select v-model="chosen" class="fp-control" required>
          <option v-for="m in board.materials" :key="m.id" :value="m.id">{{ m.name }} · 已有 {{ m.quantity }} 件</option>
        </select></label>
        <template v-if="item">
          <p class="garden-note">可在「{{ item.place }}」探索获得。每次最多上架 10 件，最多同时在售 5 单。</p>
          <label>数量（件）<input v-model.number="quantity" class="fp-control" type="number" inputmode="numeric" required min="1" :max="maxQuantity" :disabled="!maxQuantity" /></label>
          <label>单价（{{ item.min }}～{{ item.max }} 币）<input v-model.number="unitPrice" class="fp-control" type="number" inputmode="numeric" required :min="item.min" :max="item.max" /></label>
          <output v-if="!reason">
            <span class="gp-split">总价<b>{{ coins(price) }} 币</b></span>
            <span class="gp-split">手续费（10% 向上取整）<b>{{ coins(price - payout) }} 币</b></span>
            <span class="gp-split">成交到手<b>{{ coins(payout) }} 币</b></span>
          </output>
          <p v-else role="status" class="garden-note">{{ reason }}</p>
        </template>
        <button class="fp-control" data-tone="primary" type="submit" :disabled="!!reason || store.loading || store.busy || !!store.pending || confirming">上架材料</button>
      </form>
      <p v-else class="fp-card">买卖材料前需要先<RouterLink to="/pets">领养宠物</RouterLink>。</p>
    </aside>
  </div>
</template>
