<script setup lang="ts">
import { RouterLink } from 'vue-router'
import CheckinPanel from '@/components/home/CheckinPanel.vue'
import RecentMembers from '@/components/discovery/RecentMembers.vue'
import RandomArticles from '@/components/discovery/RandomArticles.vue'
import { usePageSeo } from '@/composables/usePageSeo'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
usePageSeo(() => ({ title: '活动中心', path: '/activity', description: '摸鱼派官方评选、签到、昨日活跃奖励与发现' }))
</script>

<template>
  <div class="activity-page fp-page fp-ui">
    <section class="activity-card fp-card">
      <h1 class="fp-page-title">活动中心</h1>
      <RouterLink to="/vote" class="contest-link">
        <span><strong>鱼派评选</strong>参加作品征集、投票，查看揭榜结果</span>
        <span class="arrow" aria-hidden="true">→</span>
      </RouterLink>
      <p>签到与昨日活跃奖励，小游戏与鱼游见<RouterLink to="/games">游戏入口</RouterLink>。</p>
      <CheckinPanel v-if="auth.isLoggedIn" />
      <p v-else><RouterLink :to="{ path: '/login', query: { redirect: '/activity' } }">登录</RouterLink>后可签到与领取奖励。</p>
    </section>
    <section class="activity-card fp-card"><RandomArticles /></section>
    <section class="activity-card fp-card"><RecentMembers /></section>
  </div>
</template>

<style scoped>
.activity-page { display: grid; gap: 18px; }
.activity-card { padding: 20px; min-width: 0; }
h1 { color: var(--fp-title); font-size: 23px; }
p { color: var(--fp-muted); line-height: 1.7; }
a { color: var(--fp-link); }
.contest-link {
  display: flex;
  align-items: center;
  gap: 14px;
  border-radius: 12px;
  padding: 10px 16px;
  line-height: 1.6;
  background: color-mix(in srgb, #29bbce 10%, var(--fp-card));
  color: var(--fp-head);
  font-size: 14px;
  text-decoration: none;
}
.contest-link strong { display: block; font-size: 18px; color: var(--fp-title); }
.contest-link::before {
  content: '';
  width: clamp(46px, 8vw, 62px);
  aspect-ratio: 1;
  flex: none;
  background: url('../components/contests/art/option.svg') center / contain no-repeat;
}
.arrow { margin-left: auto; font-size: 24px; }
.contest-link:hover { background: color-mix(in srgb, #29bbce 16%, var(--fp-card)); }
@media (max-width: 600px) {
  .activity-card { padding: 14px; }
  .contest-link { padding: 10px; gap: 8px; font-size: 13px; }
}
</style>
