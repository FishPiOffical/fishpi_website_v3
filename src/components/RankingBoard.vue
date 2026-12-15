<script setup lang="ts">
import { petPortrait } from '@/components/pets/animations'
import { avatarThumbnail, fallbackAvatar } from '@/utils/avatar'
import { formatOnlineMinutes } from '@/utils/time'
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { rankingTitles, rankingSubTypes, type RankingType } from '@/api/v3-rankings'
import { useRankingBoard } from '@/composables/useRankingBoard'
import VipNickname from '@/components/user/VipNickname.vue'
const props = defineProps<{ type: RankingType; initial?: unknown; compact?: boolean; initialExpires?: number }>()
const { value, p, subType, loading, error, read } = useRankingBoard(props.type, props.initial, props.compact, props.initialExpires)
const panel = ref<HTMLElement | null>(null)
let lastPage = 1, lastSubType = subType.value
watch(value, data => {
  if (!data) return
  const moved = lastPage !== data.p || lastSubType !== data.subType
  lastPage = data.p; lastSubType = data.subType
  if (moved && !props.compact) void nextTick(() => { if (value.value === data) panel.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }) })
})
const choices = computed(() => props.type === 'evolve' ? rankingSubTypes.evolve : props.type === 'xiaoice' ? rankingSubTypes.xiaoice : [])
const podium = computed(() => props.compact && (props.type === 'checkin' || props.type === 'online') && (value.value?.list.length ?? 0) >= 3)
function avatarSize(rank: number) {
  if (!props.compact) return 40
  if (!podium.value || rank > 3) return 24
  return rank === 1 ? 52 : 42
}
function previewScore(score: number) {
  const online = props.type === 'online'
  if (!online && props.type !== 'checkin') return score.toLocaleString('zh-CN')
  const days = online ? Math.floor(score / 1440) : score
  // 榜单只有累计时长，按 365 天折合一年，保留余天以便比较相近名次。
  if (days >= 365) {
    const rest = days % 365
    return Math.floor(days / 365) + '年' + (rest ? ' ' + rest + '天' : '')
  }
  if (!online || (days > 0 && score % 1440 < 60)) return days + '天'
  if (days === 0 && score > 0 && score % 60 === 0) return score / 60 + '小时'
  return formatOnlineMinutes(score)
}
function exactScore(score: number) {
  const amount = score.toLocaleString('zh-CN')
  if (props.type === 'checkin') return '连续签到 ' + amount + ' 天'
  if (props.type === 'online') return '累计在线 ' + amount + ' 分钟'
}
const metricLabels: Record<string, string> = { level: '等级', experience: '经验', points: '积分', streak: '连续签到天数', minutes: '在线分钟', clickCount: '点击次数', views: '累计浏览量', articleCount: '帖子数', count: '次数', amount: '赞助金额（元）', times: '重开次数', achievement: '成就', know: '知识', reset: '重置', days: '天数', currentKnow: '当前知识', currentDays: '当前天数', exp: '经验', dieTimes: '死亡次数', allExTimes: '历练次数', allBsTimes: '吐纳次数', ancestry: '出身', gongfa: '功法' }
function metricName(key: string) { if (key === 'points') return ['balance', 'consumption'].includes(props.type) ? '积分' : '得分'; if (key === 'count') return props.type === 'perfect' ? '优选文章数' : props.type === 'invite' ? '邀请次数' : '赞助次数'; if (props.type === 'evolve' && ['achievement', 'know', 'reset', 'days'].includes(key)) return '历史最高' + metricLabels[key]; return metricLabels[key] || key }
</script>

<template>
  <div ref="panel" class="ranking-board" :class="{ compact }" :aria-label="rankingTitles[type]">
    <div class="ranking-controls" :class="{ 'has-choices': choices.length > 0 }">
      <label v-if="choices.length" class="subtype-filter">
        <span class="subtype-label">子榜单</span>
        <select v-model="subType">
          <option v-for="[key, title] in choices" :key="key" :value="key">{{ title }}</option>
        </select>
      </label>
      <button type="button" class="refresh-board-btn" :disabled="loading" @click="read()">刷新榜单</button>
    </div>
    <p v-if="loading" role="status" class="ranking-status">正在读取榜单…</p>
    <div v-if="error" role="alert" class="ranking-error">
      <p>{{ error }}</p>
      <div class="ranking-error-actions">
        <button type="button" @click="read()">重试榜单</button>
        <button v-if="p > 1" type="button" @click="read(1)">返回第一页</button>
      </div>
    </div>
    <template v-if="value">
      <div class="ranking-meta-bar">
        <p class="ranking-note">本次榜单共 {{ value.total }} 条{{ compact ? '，预览前8条' : '' }}。</p>
        <p v-if="value.summary" class="ranking-summary-badge">
          💰 赞助总金额 {{ value.summary.amount.toLocaleString('zh-CN') }} 元 · 支持运营 {{ value.summary.supportedDays.toLocaleString('zh-CN') }} 天
        </p>
      </div>
      <ol class="ranking-rows" :class="{ podium }">
        <li v-for="entry in value.list" :key="entry.rank" :value="entry.rank" :data-rank="entry.rank">
          <span class="ranking-number" :class="{ medal: entry.rank <= 3 }">{{ entry.rank }}</span>
          <RouterLink v-if="entry.pet" :to="{ name: 'ranked-pet-profile', params: { petId: entry.pet.id } }" class="ranking-user ranking-pet">
            <img :src="petPortrait(entry.pet.speciesId)" alt="" loading="lazy" />
            <span class="ranking-user-info">
              <span>{{ entry.pet.name }}</span>
              <small v-if="entry.user" class="ranking-handle">主人：{{ entry.user.userNickname || entry.user.userName }}</small>
            </span>
          </RouterLink>
          <RouterLink v-else-if="entry.user" :to="`/member/${encodeURIComponent(entry.user.userName)}`" class="ranking-user" :data-user-card="entry.user.userName">
            <img :src="avatarThumbnail(entry.user.userAvatarURL, avatarSize(entry.rank))" alt="" loading="lazy" referrerpolicy="no-referrer" @error="fallbackAvatar" />
            <span class="ranking-user-info">
              <VipNickname :user-id="entry.user.id" :text="entry.user.userNickname || entry.user.userName" :home-preview="compact" />
              <small v-if="!compact && entry.user.userNickname && entry.user.userNickname !== entry.user.userName" class="ranking-handle">@{{ entry.user.userName }}</small>
            </span>
          </RouterLink>
          <a v-else-if="entry.link?.url" :href="entry.link.url" target="_blank" rel="noopener noreferrer" class="ranking-link">{{ entry.link.title }}</a>
          <span v-else-if="entry.link" class="ranking-link">{{ entry.link.title }}</span>
          <data v-if="compact" class="ranking-score" :value="entry.score" :title="exactScore(entry.score)">{{ previewScore(entry.score) }}</data>
          <dl v-else class="ranking-metrics">
            <div v-for="(metric, key) in entry.metrics" :key="key" class="metric-pill">
              <dt>{{ metricName(String(key)) }}</dt>
              <dd>{{ typeof metric === 'number' ? metric.toLocaleString('zh-CN') : metric }}</dd>
            </div>
          </dl>
        </li>
      </ol>
      <p v-if="!value.list.length" class="ranking-empty">本页暂无排名记录。</p>
      <div v-if="!compact" class="ranking-pager">
        <button type="button" :disabled="p <= 1" @click="read(p - 1, true)">上一页榜单</button>
        <span class="pager-status">第 {{ p }} 页 / 共 {{ value.pageCount }} 页</span>
        <button type="button" :disabled="p >= value.pageCount" @click="read(p + 1, true)">下一页榜单</button>
      </div>
    </template>
    <p v-else-if="!compact && !loading && !error" role="status" class="ranking-status">榜单尚未读取。</p>
  </div>
</template>

<style scoped lang="scss">
.ranking-board {
  scroll-margin-top: 144px;
}

.ranking-controls {
  display: none;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin: 0 0 12px;

  &.has-choices {
    display: flex;
  }

  .subtype-filter {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    font-size: 13px;
    font-weight: 600;
    color: var(--fp-muted);
  }
}

.refresh-board-btn {
  display: none !important;
}

button,
select {
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: var(--fp-card);
  color: var(--fp-text);
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.16s ease;

  &:hover:not(:disabled) {
    border-color: var(--fp-accent);
    color: var(--fp-title);
  }

  &:disabled {
    opacity: 0.48;
    cursor: default;
  }
}

.ranking-meta-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.ranking-note {
  margin: 0;
  color: var(--fp-muted);
  font-size: 12.5px;
}

.ranking-summary-badge {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #16a085;
  background: rgba(26, 188, 156, 0.1);
  border: 1px solid rgba(26, 188, 156, 0.24);
  padding: 5px 12px;
  border-radius: 999px;
}

.ranking-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    background: var(--fp-surface-subtle);
    border: 1px solid var(--fp-divider);
    border-radius: 10px;
    padding: 10px 14px;
    transition: background-color 0.16s ease;

    &[data-rank='1'] { --metal: #ffbc35; --ink: #713800; }
    &[data-rank='2'] { --metal: #afc5dd; --ink: #2d435e; }
    &[data-rank='3'] { --metal: #efa479; --ink: #682e12; }

    &:hover, &:focus-within { background-color: var(--fp-hover); }
  }

  a {
    color: var(--fp-text);
    text-decoration: none;
    overflow-wrap: anywhere;
  }
}

.ranking-number {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--fp-muted);

  &.medal {
    color: var(--ink);
    background: var(--metal);
    font-weight: 700;
    border-radius: 50%;
  }
}

.ranking-user.ranking-pet img { object-fit: contain; }

.ranking-user {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1 1 200px;
  min-width: 0;

  img {
    width: 40px;
    height: 40px;
    border-radius: var(--fp-avatar-radius);
    object-fit: cover;
    border: 1px solid var(--fp-divider);
    flex-shrink: 0;
  }

  .ranking-user-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    font-weight: 600;
    color: var(--fp-title);
  }

  .ranking-handle {
    font-size: 11.5px;
    font-weight: 400;
    color: var(--fp-muted);
  }
}

.ranking-link {
  flex: 1 1 220px;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--fp-title);

  &:hover {
    color: var(--fp-accent);
  }
}

.ranking-metrics {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0 0 0 auto;
  max-width: 100%;

  .metric-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--fp-card);
    border: 1px solid var(--fp-divider);
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 12.5px;
  }

  dt {
    color: var(--fp-muted);
    font-weight: 500;
  }

  dd {
    margin: 0;
    font-weight: 700;
    color: var(--fp-title);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
}

.ranking-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 18px 0 4px;
  padding-top: 12px;
  border-top: 1px solid var(--fp-divider);

  .pager-status {
    font-size: 13px;
    color: var(--fp-muted);
    font-variant-numeric: tabular-nums;
  }
}

.ranking-status,
.ranking-empty {
  padding: 24px 12px;
  text-align: center;
  color: var(--fp-muted);
  font-size: 13px;
}

.ranking-error {
  padding: 16px;
  border-radius: 10px;
  background: rgba(195, 74, 54, 0.08);
  border: 1px solid rgba(195, 74, 54, 0.25);
  color: var(--fp-danger-ink);

  p {
    margin: 0 0 10px;
  }

  .ranking-error-actions {
    display: flex;
    gap: 8px;
  }
}

.compact {
  container: leaderboard / inline-size;

  .ranking-controls,
  .ranking-meta-bar {
    display: none;
  }

  .ranking-rows {
    gap: 0;

    li {
      flex-wrap: nowrap;
      gap: 8px;
      padding: 5px 6px;
      font-size: 13px;
      background-color: transparent;
      border: 0;
      border-radius: 6px;

      &:hover, &:focus-within { background-color: var(--fp-hover); }
    }
  }

  .ranking-number {
    min-width: 18px;
    height: 18px;
    font-size: 12px;
  }

  .ranking-user {
    flex: 1 1 auto;
    gap: 8px;
    white-space: nowrap;

    img {
      width: 24px;
      height: 24px;
    }

    .ranking-user-info > span {
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .ranking-score {
    flex-shrink: 0;
    color: var(--fp-muted);
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
}

/* 按可拖动的首页模块实际宽度切换。保留列表的名次顺序和同一组用户链接。 */
@container leaderboard (min-width: 280px) {
  .compact .podium {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding-top: 6px;

    li { grid-column: 1 / -1; }

    li:nth-child(-n+3) {
      --portrait: 42px;
      --step: 32px;
      position: relative;
      grid-row: 1;
      grid-column: 1;
      flex-direction: column;
      gap: 1px;
      padding: var(--step) 3px 8px;
      margin-bottom: 3px;
      border-radius: 0;
      isolation: isolate;
      background: transparent;

      &::before {
        content: '';
        position: absolute;
        inset: calc(var(--step) + var(--portrait) / 2) 0 0;
        border-radius: 10px 10px 0 0;
        background: linear-gradient(color-mix(in srgb, var(--metal) 22%, transparent), transparent);
        z-index: -1;
      }

      .ranking-number {
        position: absolute;
        z-index: 1;
        top: calc(var(--step) + var(--portrait) - 9px);
        left: 50%;
        transform: translateX(-50%);
        box-shadow: 0 0 0 2px var(--fp-card);
        pointer-events: none;
      }

      .ranking-user {
        flex: none;
        flex-direction: column;
        width: 100%;
        gap: 13px;
        border-radius: 6px;

        img {
          width: var(--portrait);
          height: var(--portrait);
          border-radius: 50%;
          background: var(--fp-card);
          border: 2px solid var(--fp-card);
          box-shadow: 0 0 0 2px var(--metal);
        }

        .ranking-user-info { max-width: 100%; line-height: 20px; }
      }
    }

    li[data-rank='1'] {
      --portrait: 52px;
      --step: 14px;
      grid-column: 2;

      &::after {
        content: '';
        position: absolute;
        top: 0;
        width: 22px;
        height: 12px;
        background: linear-gradient(#ffcc53, #ef960e);
        clip-path: polygon(0 15%, 28% 50%, 50% 0, 72% 50%, 100% 15%, 87% 100%, 13% 100%);
        pointer-events: none;
      }
    }

    li[data-rank='3'] { grid-column: 3; }
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .compact .ranking-user img { transition: transform 0.16s ease; }
  .compact .ranking-user:hover img { transform: scale(1.03); }
}
</style>
