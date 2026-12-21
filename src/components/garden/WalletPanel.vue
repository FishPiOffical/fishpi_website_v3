<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import FpPagination from '@/components/FpPagination.vue'
import { useGardenAction, coins, gardenTime } from './WalletActions'

defineEmits<{ page: [number] }>()
const { store, submit, confirming } = useGardenAction()
const balance = computed(() => store.wallet!)
const selected = ref(6)
watch(() => store.identity, () => { selected.value = 6 })
const focus = computed(() => balance.value.days[selected.value])
const scale = computed(() => Math.max(1, ...balance.value.days.flatMap(day => [day.income, day.expense])))
const sum = computed(() => balance.value.sources.reduce((a, item) => a + item.amount, 0))
const labels: Record<string, string> = {
  'classic-handle': '汉兜', 'classic-emoji': '表情配对', 'classic-adr': '小黑屋',
  'classic-snake': '贪吃蛇结算',
  'classic-snake-start': '贪吃蛇开局', 'classic-gobang': '五子棋结算', 'classic-gobang-start': '五子棋开局',
  'pet-migration': '宠物币换算', 'pet-adoption': '首次领养', 'pet-readoption': '重新领养',
  'pet-purchase': '宠物商店', 'pet-courtyard': '宠物庭院', 'pet-work': '宠物兼职', 'pet-craft': '宠物制作',
  'farm-expand': '农场扩建', 'farm-buy': '购买种子', 'farm-sell': '农场收购', 'town-delivery': '小镇配送',
  'pet-activity-start': '宠物活动', 'parking-buy': '购入车辆', 'parking-paint': '解锁车漆', 'parking-income': '停车收入',
  'partner-income': '搭子营业', 'partner-slot': '搭子扩位', 'partner-hire': '邀请搭子', 'partner-share': '搭子分红',
  'partner-return': '搭子结算', 'partner-stall-lantern': '鱼丸摊装饰', 'supply-buy': '修仙补给',
  'trip-print': '旅照装裱', 'trip-frame-buy': '解锁画框', 'weekly-bonus': '每周首赚奖励',
  'envelope-send': '发出红包', 'envelope-claim': '收到红包', 'envelope-refund': '红包退回',
  'sect-donate': '宗门捐献', 'garage-buy': '车库收藏', 'commission-post': '发布委托',
  'commission-deliver': '交付委托', 'commission-income': '委托收入', 'commission-refund': '委托退款',
  'commission-cancel': '取消委托', 'market-buy': '集市买入', 'market-sell': '集市卖出', 'market-income': '集市收入',
}
const name = (operation: string) => Object.hasOwn(labels, operation) ? labels[operation] : operation
function claim() {
  const { weekStart, bonusAvailable: amount } = balance.value
  if (amount > 0) void submit('领取奖励', '领取本周已累积的 ' + coins(amount) + ' 游园币。', 'wallet-claim', { weekStart, amount })
}
</script>

<template>
  <div class="garden-columns gp-wallet">
    <section class="fp-card gp-chart">
      <div class="garden-title">
        <h2>近七天收支</h2>
        <div v-if="focus" class="garden-note" aria-live="polite">
          {{ focus.date.slice(5) }}　<span class="gp-income">收入 {{ coins(focus.income) }}</span>　<span class="gp-out">支出 {{ coins(focus.expense) }}</span>
        </div>
      </div>
      <div class="gp-bars" aria-label="选择日期查看当天收支">
        <button v-for="(day, i) in balance.days" :key="day.date" type="button" :aria-pressed="selected === i"
          :aria-label="day.date + ' 收入 ' + day.income + ' 支出 ' + day.expense" @click="selected = i" @focus="selected = i" @pointerenter="selected = i">
          <span>
            <i :style="{ height: day.income / scale * 100 + '%' }" />
            <i :style="{ height: day.expense / scale * 100 + '%' }" />
          </span>
          {{ i === balance.days.length - 1 ? '今天' : day.date.slice(5).replace('-', '/') }}
        </button>
      </div>
    </section>
    <section class="fp-card gp-week">
      <div class="garden-title"><h2>每周首赚奖励</h2><span class="garden-note">{{ balance.weekStart }} 起</span></div>
      <div class="gp-split"><span>本周已计入 {{ coins(balance.weekIncome) }} 币</span><span>已领 {{ balance.bonusPaid }} / 250</span></div>
      <progress :value="Math.min(1500, balance.weekIncome)" max="1500" aria-label="本周计奖收入"></progress>
      <p class="garden-note">宠物兼职、停车和搭子营业的前 500 币额外奖励 30%，接下来的 1,000 币奖励 10%。北京时间周一零点重置。</p>
      <button class="fp-control" data-tone="primary" type="button" :disabled="!balance.bonusAvailable || confirming || store.busy || !!store.pending || store.loading" @click="claim">
        {{ balance.bonusAvailable ? '领取 ' + balance.bonusAvailable + ' 游园币' : balance.bonusPaid >= 250 ? '本周已领满' : '暂无可领奖励' }}
      </button>
    </section>
    <section id="garden-ledger" class="fp-card gp-ledger">
      <div class="garden-title"><h2>收支明细</h2><span class="garden-note">北京时间</span></div>
      <p v-if="!balance.ledger.length" class="gp-empty">{{ balance.page > 1 ? '本页暂无流水' : '还没有游园币收支记录' }}</p>
      <ul v-else>
        <li v-for="row in balance.ledger" :key="row.id">
          <span>{{ name(row.operation) }}</span>
          <time class="garden-note">{{ gardenTime(row.createdAt) }}</time>
          <b :class="row.amount > 0 ? 'gp-income' : 'gp-out'">{{ row.amount > 0 ? '+' : '' }}{{ coins(row.amount) }}</b>
        </li>
      </ul>
      <FpPagination v-if="balance.pageCount > 1 || balance.page > 1" :page="balance.page" :page-count="balance.pageCount" label="收支明细分页" @change="$emit('page', $event)" />
    </section>
    <aside class="garden-stack gp-sources">
      <section class="fp-card">
        <div class="garden-title"><h2>近七天入账</h2><b class="gp-income">+{{ coins(sum) }}</b></div>
        <p v-if="!sum" class="garden-note">还没有入账记录，试试下面的赚钱方式。</p>
        <ol v-else>
          <li v-for="source in balance.sources" :key="source.operation">
            <div class="gp-split"><span>{{ name(source.operation) }}</span><b>{{ coins(source.amount) }} · {{ Math.round(source.amount / sum * 100) }}%</b></div>
            <progress :max="sum" :value="source.amount" :aria-label="name(source.operation)"></progress>
          </li>
        </ol>
      </section>
      <section class="fp-card">
        <div class="garden-title"><h2>赚游园币</h2></div>
        <RouterLink class="gp-split" to="/pets#pet-activities">宠物兼职<span class="garden-note">今日还可赚 {{ coins(balance.petRemaining) }} 币</span></RouterLink>
        <RouterLink class="gp-split" to="/parking">抢车位<span class="garden-note">派车停车，回库结算</span></RouterLink>
        <RouterLink class="gp-split" to="/partners">抢搭子<span class="garden-note">搭班营业</span></RouterLink>
        <RouterLink class="gp-split" to="/garden?tab=commission">委托大厅<span class="garden-note">采集材料交付</span></RouterLink>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.gp-wallet { align-items: stretch; }
.gp-wallet > :nth-child(n+3) { align-self: start; }
.gp-wallet progress { display: block; width: 100%; border: 0; height: 7px; border-radius: 8px; overflow: hidden; background: var(--fp-elevated); margin: 10px 0 14px; accent-color: #329b82; }
.gp-wallet progress::-webkit-progress-bar { background: var(--fp-elevated); }
.gp-wallet progress::-webkit-progress-value { background: #329b82; border-radius: 8px; }
.gp-week button { width: 100%; margin-top: 16px; min-height: 40px; }
.gp-chart { display: flex; flex-direction: column; }
.gp-bars { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); flex: 1; min-height: 155px; }
.gp-bars button { display: grid; grid-template-rows: 1fr auto; gap: 10px; padding: 7px 0; min-width: 0; border: 0; border-radius: 7px; color: var(--fp-muted); background: transparent; cursor: pointer; font-size: clamp(10px,2.8vw,13px); }
.gp-bars button[aria-pressed=true] { background: var(--fp-primary-soft); color: var(--gp-green); font-weight: 600; }
.gp-bars span { display: flex; align-items: end; justify-content: center; gap: 4px; border-bottom: 1px solid var(--fp-border); background: repeating-linear-gradient(to top, transparent 0 calc(25% - 1px), var(--fp-border) calc(25% - 1px) 25%); }
.gp-bars i { background: #329b82; width: min(13px,24%); border-radius: 4px 4px 0 0; }
.gp-bars i+i { background: #e8985c; }
.gp-ledger li { display: grid; grid-template-columns: 1fr auto minmax(77px,20%); align-items: center; gap: 8px; padding-block: 13px; border-top: 1px solid var(--fp-border); }
.gp-ledger b { text-align: end; }
.gp-sources a + a { border-top: 1px solid var(--fp-border); }
.gp-sources a { padding: 12px 0; }
.gp-sources a:last-of-type { padding-bottom: 0; }
@media(max-width:820px) {
  .gp-week { grid-row: 1; }
  .gp-sources { grid-row: 3; }
  .gp-ledger li { grid-template-columns: 1fr auto; gap: 2px; }
  .gp-ledger time { grid-column: 1; }
  .gp-ledger b { grid-column: 2; grid-row: 1/3; }
}
</style>
