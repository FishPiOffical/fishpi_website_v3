<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { ContestPage } from '@/api/v3-contests'
import FpPagination from '@/components/FpPagination.vue'
import FpDialog from '@/components/FpDialog.vue'
import { formatArt, formatName, hallQuery, phases, schedule, type Filter } from './presentation'
import sea from './art/sea.svg'

const props = defineProps<{ events: ContestPage | null; phase: Filter; page: number; list: boolean }>()
const router = useRouter()
const guide = ref(false)
const action = { SUBMIT: '去投稿', REVIEW: '查看日程', VOTING: '去投票', VERIFY: '查看进度', PUBLISHED: '看结果' }

function changeView(list: boolean) {
  void router.replace({ path: '/vote', query: hallQuery(props.phase, props.page, list) })
}
</script>

<template>
  <header class="hall-header">
    <img :src="sea" alt="" width="820" height="260" />
    <div>
      <h1>鱼派评选</h1>
      <p>投稿参评，为喜欢的创意投票。</p>
      <button type="button" @click="guide = true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M12 6v15M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2Z" stroke-linejoin="round"/>
        </svg>
        参与指南
      </button>
    </div>
  </header>
  <FpDialog v-model:open="guide" title="参与指南" :width="480">
    <div class="guide">
      <h3>提交作品</h3>
      <p>在征集中的活动里投稿。每人每场限一件，截稿前可修改，修改后需要重新审核。请提前移除署名和水印。</p>
      <h3>领取选票</h3>
      <p>开票后，符合条件的鱼友可以领取选票。作品匿名展示，每人领到的分组固定，投票截止前可改票或弃权。</p>
      <h3>复核与揭榜</h3>
      <p>如果选票被作废，可在揭榜前进入原活动申诉一次。揭榜后可以查看支持率、作者和获奖结果。</p>
    </div>
  </FpDialog>

  <div class="hall-controls">
    <nav aria-label="评选阶段">
      <RouterLink v-for="(label, key) in phases" :key="key" :to="{ path: '/vote', query: hallQuery(key, 1, list) }"
        :aria-current-value="phase === key ? 'true' : 'false'" :class="{ current: phase === key }">{{ label }}</RouterLink>
    </nav>
    <div class="view-mode" role="group" aria-label="显示方式">
      <button type="button" aria-label="双列视图" :aria-pressed="!list" @click="changeView(false)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z" /></svg>
      </button>
      <button type="button" aria-label="列表视图" :aria-pressed="list" @click="changeView(true)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4h1m3 0h10M3 10h1m3 0h10M3 16h1m3 0h10" /></svg>
      </button>
    </div>
  </div>
  <template v-if="events">
    <div v-if="events.list.length" class="hall-grid" :class="{ 'as-list': list }">
      <RouterLink v-for="event in events.list" :key="event.id" class="contest-card contest-panel"
        :to="{ path: '/vote', query: { ...hallQuery(phase, page, list), id: event.id } }" aria-current-value="false">
        <img :src="formatArt[event.format]" width="90" height="90" alt="" />
        <div class="card-summary">
          <div class="ct-kicker">
            <span class="ct-phase" :data-phase="event.phase">{{ phases[event.phase] }}</span>
            {{ formatName[event.format] }}{{ event.format === 'OPTION' ? '投票' : '征集' }}
            <span v-if="event.extended">已延期</span>
          </div>
          <h2>{{ event.title }}</h2>
          <p>{{ event.description }}</p>
        </div>
        <div class="card-foot">
          <span>{{ schedule(event) }}</span>
          <strong>{{ action[event.phase] }} <span aria-hidden="true">→</span></strong>
        </div>
      </RouterLink>
    </div>
    <div v-else class="contest-panel ct-state">
      <img :src="formatArt.OPTION" alt="" width="84" height="84" />
      <h2>{{ page > 1 ? '本页暂无活动' : phase === 'ALL' ? '暂时没有评选活动' : '暂无' + phases[phase] + '的活动' }}</h2>
      <RouterLink v-if="phase !== 'ALL' || page > 1" to="/vote">查看全部活动</RouterLink>
    </div>
    <FpPagination v-if="events.pagination.pageCount > 1" :page="page" :page-count="events.pagination.pageCount"
      label="评选列表翻页" @change="p => router.push({ path: '/vote', query: hallQuery(phase, p, list) })" />
  </template>
</template>

<style scoped>
.hall-header {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: 19px;
  background: linear-gradient(105deg, #e0f9f6, #bdedff 72%, #90ddff);
  color: #133f52;
}
.hall-header img {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 68%;
  height: auto;
  z-index: -1;
  pointer-events: none;
}
.hall-header > div { padding: clamp(22px, 3vw, 36px); }
.hall-header h1 { font-size: clamp(30px, 4vw, 40px); line-height: 1.2; font-weight: 800; letter-spacing: .04em; margin: 0; }
.hall-header p { margin: 9px 0 18px; font-size: 15px; color: #31596a; }
.hall-header button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: #124c57;
  background: #ffffffd9;
  border-radius: 10px;
  min-height: 38px;
  padding: 0 14px;
  font-size: 14px;
  font-weight: 600;
}
.hall-header button:hover { background: white; }
.guide { line-height: 1.8; font-size: 15px; }
.guide h3 { font-size: 16px; margin: 18px 0 4px; color: var(--fp-title); }
.guide h3:first-child { margin-top: 0; }
.guide p { margin: 0; }
.hall-controls, .hall-controls nav, .view-mode, .card-foot { display: flex; align-items: center; }
.hall-controls { justify-content: space-between; margin: 21px 0 15px; }
.hall-controls nav { flex-wrap: wrap; gap: 4px; }
.hall-controls a { border-radius: 10px; line-height: 40px; padding: 0 15px; color: var(--fp-head); font-size: 15px; text-decoration: none; }
.hall-controls a:hover { background: var(--fp-hover); }
.hall-controls a.current { color: var(--contest-ink); background: var(--contest-tint); font-weight: 700; }
.view-mode { padding: 3px; border: 1px solid var(--fp-border); border-radius: 10px; background: var(--fp-card); }
.view-mode button { display: grid; place-items: center; color: var(--fp-muted); padding: 8px 10px; border-radius: 7px; }
.view-mode button[aria-pressed=true] { color: var(--contest-ink); background: var(--contest-tint); }
.view-mode svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-linejoin: round; stroke-linecap: round; stroke-width: 1.8; }
.hall-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.contest-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: 1fr auto;
  align-items: start;
  gap: 16px;
  text-decoration: none;
  transition: box-shadow .18s ease, transform .18s ease, border-color .18s ease;
}
.contest-card > img { grid-area: 1 / 2; align-self: center; }
.card-summary { grid-area: 1 / 1; }
.card-summary h2 { margin: 10px 0 6px; font-size: 19px; }
.card-summary p, .card-summary h2 {
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.card-summary p { font-size: 14px; line-height: 1.65; color: var(--fp-muted); margin: 0; }
.card-foot { grid-column: 1 / -1; gap: 6px; justify-content: space-between; border-top: 1px solid var(--fp-border); padding-top: 13px; font-size: 13px; color: var(--fp-muted); }
.card-foot strong { color: var(--contest-ink); font-size: 14px; white-space: nowrap; }
@media (hover: hover) {
  .contest-card:hover { transform: translateY(-2px); box-shadow: 0 6px 21px #1b627412; border-color: var(--contest-accent); }
}
@media (min-width: 761px) {
  .as-list { grid-template-columns: 1fr; gap: 10px; }
  .as-list .contest-card { grid-template-columns: auto 1fr auto; grid-template-rows: auto; align-items: center; padding-block: 16px; }
  .as-list .card-summary { grid-area: 1 / 2; }
  .as-list .card-summary h2 { margin: 4px 0; }
  .as-list .card-summary p { -webkit-line-clamp: 1; }
  .as-list .card-foot { grid-area: 1 / 3; align-items: end; flex-direction: column; border: 0; padding: 0; }
  .as-list .contest-card > img { grid-area: 1 / 1; width: 72px; height: 72px; }
}
@media (max-width: 760px) {
  .hall-grid { grid-template-columns: 1fr; gap: 12px; }
  .view-mode { display: none; }
  .hall-header img { width: 65%; }
  .hall-controls { margin: 12px 0; }
  .hall-controls nav { width: 100%; gap: 0; }
  .hall-controls a { flex: 1 0 auto; font-size: 14px; text-align: center; padding: 0 6px; }
}
@media (max-width: 600px) {
  .hall-header { min-height: 188px; }
  .hall-header img { width: min(96%, 360px); right: -6%; }
  .hall-header p { margin: 6px 0 14px; font-size: 13px; }
  .hall-header button { font-size: 13px; padding: 0 10px; min-height: 40px; }
  .hall-controls a { padding-inline: 3px; line-height: 44px; font-size: 13px; }
  .contest-card { gap: 12px; }
  .contest-card > img { width: 68px; height: 68px; }
  .card-summary h2 { font-size: 17px; }
  .card-foot { font-size: 12px; }
}
@media (max-width: 364px) { .hall-controls a { flex-basis: 33%; } }
</style>
