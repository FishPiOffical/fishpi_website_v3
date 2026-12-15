<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { usePointRewardsStore } from '@/stores/pointRewards'
import { stepNames } from '@/api/v3-point-rewards'

const rewards = usePointRewardsStore()
const emit = defineEmits<{ claimed: [] }>()
const shortDate = (value: string) => Number(value.slice(4, 6)) + ' 月 ' + Number(value.slice(6)) + ' 日'
onMounted(() => { void rewards.load() })
watch(() => rewards.identity(), () => { void rewards.load() })
watch(() => rewards.revision, () => emit('claimed'))
onBeforeUnmount(rewards.cancelRead)
</script>

<template>
  <section class="fp-card rewards" aria-label="积分奖励">
    <header><h2>活跃奖励</h2><span>可领取最近 3 天的奖励</span>
      <button type="button" class="refresh" :disabled="rewards.busy || rewards.loading" @click="rewards.load()">刷新进度</button>
    </header>
    <p v-if="rewards.notice" role="status">{{ rewards.notice }}</p>
    <div v-if="rewards.needsConfirmation && !rewards.busy">
      <button type="button" class="fp-control" @click="rewards.claim(rewards.pendingDate, true)">确认领取 {{ shortDate(rewards.pendingDate) }} 的奖励</button>
      <button type="button" class="fp-control" @click="rewards.cancelConfirmation()">取消</button>
    </div>
    <button v-else-if="rewards.pendingDate && !rewards.busy" type="button" class="fp-control"
      :disabled="rewards.loading" @click="rewards.claim(rewards.pendingDate)">核对 {{ shortDate(rewards.pendingDate) }} 的领取结果</button>
    <p v-if="rewards.error" role="alert">{{ rewards.error }} <button type="button" class="fp-control" @click="rewards.load()">重试读取</button></p>
    <p v-else-if="rewards.loading" role="status">正在读取奖励进度…</p>
    <template v-else-if="rewards.status">
      <div class="days">
        <div v-for="item in rewards.status.days" :key="item.date" class="day">
          <span>{{ shortDate(item.date) }}</span>
          <strong>{{ item.amount.toLocaleString() }} 积分</strong>
          <button v-if="item.claimable" type="button" class="fp-control" data-tone="primary"
            :aria-label="'领取 ' + shortDate(item.date) + ' 活跃奖励'" :disabled="!!rewards.pendingDate || rewards.loading"
            @click="rewards.claim(item.date)">{{ rewards.busy && rewards.pendingDate === item.date ? '领取中…' : '领取' }}</button>
          <span v-else>{{ item.claimed ? '已领取' : '暂无奖励' }}</span>
          <span v-if="item.quote" class="quote">{{ item.quote.score }} 活跃分 × {{ item.quote.percent }}%</span>
        </div>
      </div>
      <details v-if="rewards.status.days.some(item => item.quote)" class="exchange">
        <summary>活跃分怎么换积分？</summary>
        <p>按活跃日及此前 29 天每天结束时的积分余额算平均值。注册不足 30 天就按实际天数算，负余额按 0 算。领取当天花掉积分不会改变过去的比例。</p>
        <ul aria-label="日均余额与兑换比例">
          <li><span>不足 1,000</span><strong>100%</strong></li>
          <li><span>1,000 至不足 5,000</span><strong>90%</strong></li>
          <li><span>5,000 至不足 10,000</span><strong>75%</strong></li>
          <li><span>10,000 至不足 50,000</span><strong>50%</strong></li>
          <li><span>50,000 至不足 100,000</span><strong>30%</strong></li>
          <li><span>100,000 及以上</span><strong>15%</strong></li>
        </ul>
        <p>兑换时舍去小数，有活跃分就至少领 1 积分。旧规则下的待领奖励仍按原额领取。签到和满活奖励不受影响。</p>
      </details>
      <div v-if="rewards.status.month" class="week month">
        <strong>职业升级</strong>
        <span>{{ rewards.status.month.month }} 已获 {{ rewards.status.month.earned.toLocaleString() }} 积分</span>
        <span>所有职业每月合计上限 {{ rewards.status.month.limit.toLocaleString() }} 积分，超出部分只记荣誉。</span>
      </div>
      <div class="week">
        <strong>职业贡献</strong>
        <span>{{ rewards.status.week.start.slice(5) }} 至 {{ rewards.status.week.end.slice(5) }}</span>
        <span>本周已贡献 {{ rewards.status.week.days }} 天，满 {{ rewards.status.week.target }} 天自动发放 {{ rewards.status.week.amount }} 分</span>
        <strong v-if="rewards.status.week.granted">已到账</strong>
        <span v-else-if="rewards.status.week.days >= rewards.status.week.target">待发放</span>
      </div>
      <details v-if="rewards.status.newcomer.eligible">
        <summary>新人奖励　已获 {{ rewards.status.newcomer.earned }} / {{ rewards.status.newcomer.total }} 分 · 活跃 {{ rewards.status.newcomer.activeDays }} 天</summary>
        <ul><li v-for="step in rewards.status.newcomer.steps" :key="step.code">
          <span>{{ stepNames[step.code] }}</span><span>{{ step.amount }} 分 · {{ step.granted ? '已到账' : step.completed ? '待发放' : '未完成' }}</span>
        </li></ul>
      </details>
    </template>
  </section>
</template>

<style scoped>
.rewards { padding: 16px 20px; color: var(--fp-muted); font-size: 13px; line-height: 1.6; }
header, .week, .day, li { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
h2, strong, summary { color: var(--fp-title); font-weight: 600; }
h2 { font-size: 16px; margin: 0; }
button, summary { cursor: pointer; }
.refresh { margin-left: auto; background: none; border: 0; color: var(--fp-link); padding: 5px 0; font: inherit; }
button:disabled { opacity: .6; cursor: default; }
.days { margin: 12px 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 10px; }
.day { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--fp-border); min-height: 54px; }
.day strong { flex: 1; font-variant-numeric: tabular-nums; }
.day button { min-height: 32px; padding: 4px 12px; font: inherit; }
.quote { flex-basis: 100%; font-size: 12px; }
.exchange { margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--fp-border); }
.month { margin-bottom: 6px; }
details { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--fp-border); }
ul { padding: 0; margin: 8px 0 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 4px 24px; }
li { justify-content: space-between; }
[role=alert] { color: var(--fp-danger); }
@media(max-width: 640px) { .rewards { padding: 14px; } .days { gap: 6px; } .day { min-height: 46px; padding: 6px 10px; } }
</style>
