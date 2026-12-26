<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CropId, Farm } from '@/api/v3-farm'
import { useFarmStore } from '@/stores/farm'
import FarmArt from './FarmArt.vue'
import SeedShelf from './nursery/SeedShelf.vue'
import { unlockedHint } from './nursery/nursery'
import { duration } from './farm'

const props = defineProps<{ farm: Farm; buy: boolean; restock?: { id: CropId; quantity: number } }>()
const store = useFarmStore()
const chosen = ref<CropId | undefined>(props.restock?.id), amount = ref<number | string>(props.restock?.quantity ?? 1)
const items = computed(() => props.farm.crops.filter(c => props.buy || c.stock > 0))
const item = computed(() => items.value.find(c => c.id === chosen.value) ?? items.value[0])
const price = computed(() => (props.buy ? item.value?.buy : item.value?.sell) ?? 0)
const quota = computed(() => props.farm.salesLimit - props.farm.sales)
const available = computed(() => {
  const c = item.value
  if (!c?.unlocked) return 0
  return Math.min(props.buy ? 999 - c.seeds : c.stock, Math.floor((props.buy ? props.farm.balance ?? 0 : quota.value) / price.value))
})
const valid = computed(() => typeof amount.value === 'number' && Number.isSafeInteger(amount.value)
  && amount.value >= 1 && amount.value <= available.value)
const total = computed(() => valid.value ? Number(amount.value) * price.value : 0)
const canFeed = computed(() => item.value && ['rice', 'wheat'].includes(item.value.id) && props.farm.tier.plots >= 16)
watch([() => props.buy, item], () => { amount.value = 1 })
watch(() => props.buy, () => { chosen.value = undefined })

function trade() {
  const c = item.value
  if (!valid.value || !c) return
  const title = props.buy ? '购买种子' : '卖出作物'
  const message = props.buy ? '花费 ' + total.value + ' 游园币，购买 ' + amount.value + ' 份' + c.name + '种子。'
    : '卖出 ' + amount.value + ' 份' + c.name + '，获得 ' + total.value + ' 游园币。'
  void store.submit(props.buy ? 'buy' : 'sell', { crop: c.id, count: Number(amount.value), price: price.value }, { title, message })
}
function process(hens: boolean) {
  if (!item.value) return
  const name = item.value.name
  void store.submit(hens ? 'hens' : 'compost', { crop: item.value.id }, {
    title: hens ? '喂小鸡' : '制作肥料',
    message: hens ? '用 1 份' + name + '喂小鸡，获得 8 袋肥料。每天一次。' : '用 3 份' + name + '制作 6 袋肥料。',
  })
}
</script>

<template>
  <div class="town-row">
    <h2>{{ buy ? '种子铺' : '我的仓库' }}</h2>
    <small>{{ buy ? '每份种一块地' : farm.used + ' / ' + farm.tier.capacity + ' 份' }}</small>
  </div>
  <div v-if="item" class="town-col">
    <SeedShelf :key="Number(buy)" :crops="items" :stock="!buy" :current="item.id" @select="chosen = $event">
      <template #default="{ items: visible }">
        <div class="farm-items">
          <button v-for="c in visible" :key="c.id" type="button" :aria-pressed="c.id === item.id"
            class="farm-option" @click="chosen = c.id">
            <FarmArt :name="c.id" />
            <span>{{ c.name }}<small>{{ buy ? (!c.unlocked ? c.plots > farm.tier.plots ? c.plots + ' 块地解锁' : '需同类留种' : c.buy + ' 币 / 份') : '存有 ' + c.stock + ' 份' }}</small></span>
          </button>
        </div>
      </template>
      <template #selection>
        <small v-if="item.line">{{ item.line.family }} · {{ item.line.grade }} 级 · {{ item.line.season }}季 · 变种为{{ item.line.variant }}</small>
        <div class="town-row town-line">
          <strong>{{ item.name }}</strong>
          <small>{{ buy ? '生长 ' + duration(item.minutes) + ' · 已有 ' + item.seeds + ' 份种子' : '收购价 ' + item.sell + ' 币 / 份' }}</small>
        </div>
        <div class="town-row quantity-row">
          <label for="farm-quantity">{{ buy ? '买入' : '卖出' }}份数</label>
          <div class="farm-quantity">
            <button type="button" aria-label="减少一份" :disabled="!valid || Number(amount) <= 1" @click="amount = Number(amount) - 1">−</button>
            <input id="farm-quantity" v-model.number="amount" type="number" inputmode="numeric" :disabled="!available" min="1" :max="available" />
            <button type="button" aria-label="增加一份" :disabled="!valid || Number(amount) >= available" @click="amount = Number(amount) + 1">＋</button>
            <button type="button" :disabled="!available" @click="amount = available">最多</button>
          </div>
        </div>
        <small v-if="!item.unlocked">{{ unlockedHint(item, farm.beds.length) }}。{{ item.line?.grade === 5 && item.id !== 'goldrice' ? '五级新品还需在同类留种一次。' : '' }}</small>
        <small v-else-if="!available">{{ buy ? '游园币不足或种子已满。' : '今日剩余额度不足，明天再来吧。' }}</small>
        <small v-else-if="!valid">请输入 1 至 {{ available }} 的整数。</small>
        <button type="button" class="town-cta" :disabled="store.blocked || !valid" @click="trade">
          {{ buy ? '购买种子' : '卖出作物' }}{{ valid ? ' · ' + (buy ? '花费' : '获得') + ' ' + total + ' 币' : '' }}
        </button>
        <div v-if="!buy" class="town-row">
          <button type="button" class="town-secondary" :disabled="store.blocked || item.stock < 3 || farm.fertilizer > 993" @click="process(false)">3 份换 6 袋肥</button>
          <button v-if="canFeed" type="button" class="town-secondary" :disabled="store.blocked || !farm.henReady || farm.fertilizer > 991"
            @click="process(true)">{{ farm.henReady ? '喂鸡换 8 袋肥' : '今日已喂' }}</button>
        </div>
      </template>
    </SeedShelf>
  </div>
  <div v-else class="farm-no-stock"><FarmArt name="warehouse" /><p>还没有入库的作物</p><small>等作物成熟后，点收获就能放进来。</small></div>
  <p class="town-small">{{ buy ? '种子最多存 999 份，购买时会再次确认。' : '今日还可卖 ' + quota + ' / ' + farm.salesLimit + ' 游园币，北京时间零点恢复。' }}</p>
</template>

<style scoped>
.quantity-row { flex-wrap: wrap; white-space: nowrap; gap: 5px; }
.farm-quantity { display: flex; border: 1px solid var(--town-line); border-radius: 9px; overflow: hidden; }
.farm-quantity :is(button,input) { text-align: center; background: var(--town-plain); color: var(--town-ink); border: 0; min-width: 36px; min-height: 37px; font-weight: 700; }
.farm-quantity button:last-child { padding: 0 9px; background: var(--town-tint); color: var(--town-green); }
.farm-quantity button:disabled { opacity: .52; }
#farm-quantity { width: 48px; padding-inline: 2px; appearance: textfield; font: inherit; font-variant-numeric: tabular-nums; }
.farm-quantity input::-webkit-inner-spin-button { appearance: none; }
@container farm-sheet (max-width: 250px) {
  .quantity-row { font-size: 13px; }
  .farm-quantity button:last-child { padding-inline: 6px; }
}
.farm-no-stock { text-align: center; margin: auto 0; padding: 25px 0; }
.farm-no-stock .farm-art { width: 92px; margin-bottom: 12px; }
</style>
