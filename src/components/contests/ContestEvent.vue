<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ContestCommand, ContestDetail, ContestEntryInput } from '@/api/v3-contests'
import ContestEntry from './ContestEntry.vue'
import ContestVoting from './ContestVoting.vue'
import ContestWork from './ContestWork.vue'
import { formatName, phases, schedule, time } from './presentation'

const props = defineProps<{ detail: ContestDetail; disabled: boolean; draft: ContestEntryInput | null }>()
const emit = defineEmits<{ submit: [command: ContestCommand]; refresh: [] }>()
const event = computed(() => props.detail.contest)
const entryStatus = { PENDING: '待审核', APPROVED: '审核通过', REJECTED: '未通过' }
const canEnter = computed(() => event.value.phase === 'SUBMIT' && event.value.format !== 'OPTION')
const showcaseBatch = 10
const visibleWorks = ref(showcaseBatch)
const submission = ref<HTMLElement>()
const copied = ref(false)
const copyFallback = ref('')
async function copyLink() {
  const link = window.location.origin + '/vote?id=' + event.value.id
  try {
    await navigator.clipboard.writeText(link)
    copyFallback.value = ''
    copied.value = true
  } catch {
    copied.value = false
    copyFallback.value = link
  }
}
</script>

<template>
  <article class="contest-event">
    <header class="contest-panel overview">
      <div class="ct-line">
        <div class="ct-kicker">
          <span class="ct-phase" :data-phase="event.phase">{{ phases[event.phase] }}</span>
          {{ formatName[event.format] }}{{ event.format === 'OPTION' ? '投票' : '征集' }}
          <span v-if="event.extended">已延期</span>
        </div>
        <button class="ct-link" type="button" @click="copyLink">
          <svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none">
            <path d="M10 13a5 5 0 0 0 7.4.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.4-.5l-3 3a5 5 0 1 0 7 7l1.7-1.7" />
          </svg>
          <span aria-live="polite">{{ copied ? '链接已复制' : '复制活动链接' }}</span>
        </button>
      </div>
      <label v-if="copyFallback" class="copy-link">手动复制活动链接
        <input readonly :value="copyFallback" @focus="($event.target as HTMLInputElement).select()" />
      </label>
      <h1>{{ event.title }}</h1>
      <p class="ct-prose">{{ event.description }}</p>
      <div class="facts">
        <span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" /></svg>
          {{ schedule(event) }}（北京时间）</span>
        <span v-if="event.award"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5-2 10 5L12 8l2-3c5-7 8 3-2 3Z" /></svg>
          {{ event.award }}</span>
      </div>
      <details class="rules">
        <summary>日程与评选规则</summary>
        <ol>
          <li>发布公告 <time>{{ time(event.createdAt, true) }}</time></li>
          <li v-if="event.submitUntil">投稿截止 <time>{{ time(event.submitUntil, true) }}</time></li>
          <li>开始投票 <time>{{ time(event.voteFrom, true) }}</time></li>
          <li>投票截止 <time>{{ time(event.voteUntil, true) }}</time></li>
        </ol>
        <p>以上均为北京时间。{{ event.extended ? '本场已延期，截止时间已更新。' :
          event.extensionDays ? '有效参评不足时，符合条件的活动可延期 ' + event.extensionDays + ' 天，最多一次。' : '' }}</p>
        <p>投票资格在公告时确定。账号需注册满 {{ event.accountDays }} 天，公告前 30 个完整自然日内至少活跃 {{ event.activeDays }} 天。</p>
        <p>每张选票有 {{ event.groupSize }} 项，最多选 {{ event.maxChoices }} 项。{{ event.format === 'OPTION' ?
          '所有人看到相同的选项。' : '本人作品自动回避，分组和排列顺序在领票后固定。' }}弃权和作废的选票不参与统计。</p>
        <p>每项至少需要 {{ event.minReviews }} 次有效参评才会排名。支持率相同则并列，零支持不授奖。{{ event.winners ? '本场设奖 ' + event.winners + ' 名，奖励由主办方发放。' : '' }}</p>
      </details>
    </header>

    <p v-if="event.phase === 'SUBMIT' || event.phase === 'REVIEW'" class="eligibility ct-inset">
      {{ detail.eligible ? '你已获得本次投票资格。' : '公告时未满足投票条件。' }}
      {{ event.phase === 'REVIEW' ? '等待开票，' + time(event.voteFrom) + ' 开始投票。' : !detail.eligible ? '你仍可投稿。' : '' }}
      <button v-if="event.phase === 'REVIEW'" type="button" class="ct-link" :disabled="disabled" @click="emit('refresh')">刷新状态</button>
      <button v-if="canEnter && detail.showcase?.length" type="button" class="ct-link" @click="submission?.focus()">
        {{ detail.myEntry ? '查看我的投稿' : '我要投稿' }} ↓
      </button>
    </p>

    <section v-if="detail.showcase" aria-label="作品展示" class="showcase">
      <div class="ct-line ct-inset">
        <h2>作品展示</h2>
        <span v-if="detail.showcase.length">{{ detail.showcase.length }} 件 · 匿名展示</span>
      </div>
      <p v-if="!detail.showcase.length" class="ct-inset">作品审核通过后会显示在这里。</p>
      <template v-else>
        <p v-if="canEnter" class="ct-inset">{{ time(event.voteFrom) }} 开始投票，现在可以先看作品。</p>
        <div class="showcase-grid">
          <article v-for="(item, index) in detail.showcase.slice(0, visibleWorks)" :key="index" class="contest-panel work-card">
            <ContestWork :work="item" compact />
          </article>
        </div>
        <button v-if="visibleWorks < detail.showcase.length" type="button" class="ct-button" @click="visibleWorks += showcaseBatch">
          查看更多作品（剩余 {{ detail.showcase.length - visibleWorks }} 件）
        </button>
      </template>
    </section>

    <section v-if="canEnter || detail.myEntry" ref="submission" tabindex="-1" class="contest-panel submission">
      <div class="ct-line">
        <h2>我的投稿</h2>
        <strong v-if="detail.myEntry" :class="{ 'contest-warn': detail.myEntry.status === 'REJECTED' }">
          {{ entryStatus[detail.myEntry.status] }}
        </strong>
      </div>
      <p v-if="detail.myEntry?.reason" class="ct-prose">审核说明 · {{ detail.myEntry.reason }}</p>
      <ContestEntry v-if="canEnter" :detail="detail" :draft="draft" :disabled="disabled" @submit="input => emit('submit', { kind: 'entry', input })" />
      <details v-else-if="detail.myEntry" class="submission-copy">
        <summary>{{ detail.myEntry.title }}</summary>
        <ContestWork :work="detail.myEntry" />
      </details>
    </section>
    <ContestVoting :detail="detail" :disabled="disabled" @submit="emit('submit', $event)" @refresh="emit('refresh')" />
    <section v-if="detail.results">
      <h2 class="ct-inset">本期结果</h2>
      <p class="result-note ct-inset">{{ detail.results.validBallots }} 张有效选票 · {{ detail.results.ranked ? '按支持率排名，同分并列' : '有效参评不足，仅展示结果，不排名、不授奖' }}</p>
      <div v-if="detail.results.items.length" class="ct-works">
        <article v-for="(item, index) in detail.results.items" :key="index" class="contest-panel result" :class="{ winner: item.winner }">
          <div v-if="detail.results.ranked" class="ct-line">
            <strong>第 {{ item.rank }} 名</strong>
            <b v-if="item.winner">获奖</b>
          </div>
          <ContestWork :work="item" />
          <div class="result-data">
            <RouterLink v-if="item.authorName" :to="'/member/' + encodeURIComponent(item.authorName)">{{ item.authorName }}</RouterLink>
            <div class="ct-line">
              <strong>{{ item.reviews ? (item.supports / item.reviews * 100).toFixed(1) + '%' : '—' }}</strong>
              <span>{{ item.supports }} 票 / {{ item.reviews }} 次有效参评</span>
            </div>
            <progress v-if="item.reviews" aria-label="支持率" :max="item.reviews" :value="item.supports"></progress>
          </div>
        </article>
      </div>
      <p v-else class="ct-state contest-panel">本次没有入选作品。</p>
    </section>
  </article>
</template>

<style scoped>
.contest-event { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
.overview { padding-bottom: 0; }
.overview h1 { margin: 8px 0; font-size: clamp(22px, 3vw, 30px); line-height: 1.35; color: var(--fp-title); }
.copy-link { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
.copy-link input { min-width: 0; flex: 1 1 240px; font-size: 16px; padding: 9px; background: var(--fp-hover); border-radius: 8px; color: var(--fp-title); }
.facts { display: flex; flex-wrap: wrap; gap: 10px 24px; margin-block: 18px; color: var(--fp-head); font-size: 14px; line-height: 1.6; }
.facts span { display: flex; align-items: flex-start; gap: 7px; white-space: pre-wrap; }
.facts svg { width: 18px; height: 18px; flex: none; fill: none; stroke: var(--contest-ink); stroke-width: 1.7; margin-top: 2px; }
.rules { padding-block: 0 16px; font-size: 14px; line-height: 1.75; border-top: 1px solid var(--fp-border); }
.rules:not([open]) { padding-bottom: 0; }
.rules summary { cursor: pointer; width: fit-content; padding: 13px 0; font-weight: 600; color: var(--contest-ink); }
.rules ol { display: flex; flex-wrap: wrap; gap: 12px; padding: 16px; margin: 0 0 14px; background: var(--fp-elevated); list-style: none; border-radius: 10px; }
.rules li { flex: 1 1 175px; color: var(--fp-muted); }
.rules time { display: block; color: var(--fp-title); }
.rules p { margin: 6px 0; }
.showcase { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.showcase-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(min(180px, (100% - 12px) / 2), 1fr));
}
.showcase span, .showcase p { margin: 0; font-size: 14px; color: var(--fp-muted); line-height: 1.7; }
.showcase > button { justify-self: center; }
.submission { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); scroll-margin-top: 100px; }
.submission-copy summary { cursor: pointer; color: var(--contest-ink); }
.eligibility button { margin-left: 8px; }
.eligibility, .result-note { font-size: 14px; color: var(--fp-muted); margin: 0; line-height: 1.7; }
.result-note { margin: 6px 0 14px; }
.result, .work-card { display: flex; flex-direction: column; padding: 0; overflow: hidden; }
.result > .ct-line { padding: 12px 18px; }
.winner > .ct-line { background: #fff0cd; color: #754605; }
.result-data { padding: 0 18px 18px; color: var(--fp-muted); font-size: 13px; }
.result-data a { display: inline-block; margin-bottom: 8px; }
.result-data strong { font-size: 20px; font-variant-numeric: tabular-nums; color: var(--contest-ink); }
.result-data progress { width: 100%; height: 8px; accent-color: var(--contest-accent); }
@media (max-width: 600px) { .contest-event { gap: 14px; } }
</style>
