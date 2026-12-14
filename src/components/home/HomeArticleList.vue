<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { ArticleSummary } from '@/api/fishpi'
import ArticlePinBadge from '@/components/articles/ArticlePinBadge.vue'
import { articlePinKind } from '@/utils/articlePin'
import { ANONYMOUS_AVATAR, avatarStyle } from '@/utils/avatar'
import { articleTitle } from '@/utils/text'

defineProps<{ items: ArticleSummary[]; replies?: boolean }>()

function metric(item: ArticleSummary, replies: boolean) {
  return (replies ? item.articleCommentCount : item.articleViewCntDisplayFormat ?? item.articleViewCount) ?? ''
}
</script>

<template>
  <ol class="article-list">
    <li v-for="item in items" :key="item.oId" class="article-pin-row" :data-pin="articlePinKind(item)">
      <RouterLink v-if="item.articleAnonymous !== 1 && item.articleAuthorId && item.articleAuthorName"
        class="author" :to="`/member/${encodeURIComponent(item.articleAuthorName)}`"
        :aria-label="item.articleAuthorNickname || item.articleAuthorName">
        <span class="avatar-small" :style="avatarStyle(item.articleAuthorThumbnailURL48, 20)" />
      </RouterLink>
      <span v-else-if="item.articleAnonymous === 1" class="avatar-small" role="img" aria-label="匿名用户" :style="avatarStyle(ANONYMOUS_AVATAR, 20)" />
      <ArticlePinBadge :article="item" compact />
      <RouterLink class="title" :to="`/article/${item.oId}`" :title="articleTitle(item)"><span>{{ articleTitle(item) }}</span></RouterLink>
      <span v-if="metric(item, replies) !== ''" class="metric">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="replies" d="M7 4h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-6l-5 3v-3a4 4 0 0 1-3-4V8a4 4 0 0 1 4-4Z" />
          <g v-else><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></g>
        </svg>
        <span class="visually-hidden">{{ replies ? '回帖' : '浏览' }}</span>{{ metric(item, replies) }}
      </span>
    </li>
  </ol>
</template>

<style scoped>
.article-list { margin: 0; padding: 0; list-style: none; container: posts / inline-size; }
@media (min-width: 961px) {
  .article-list:has(> li:nth-child(20)) { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; flex: 1; }
}
.article-pin-row {
  display: flex;
  align-items: center;
  position: relative;
  min-height: var(--home-row-height, 38px);
  padding: 0 6px;
  gap: 9px;
  border-radius: 7px;
  transition: background-color .15s ease;
}
.article-pin-row + .article-pin-row::before {
  content: '';
  position: absolute;
  inset: 0 6px auto 35px;
  height: 1px;
  background: color-mix(in srgb, var(--fp-border) 56%, transparent);
}
.article-pin-row[data-pin] { --highlight: var(--fp-primary); background: color-mix(in srgb, var(--highlight) 6%, var(--fp-card)); }
.article-pin-row[data-pin='permanent'] { --highlight: var(--fp-accent); }
.article-pin-row[data-pin]:has(+ [data-pin]) { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
.article-pin-row[data-pin] + [data-pin] { border-top-left-radius: 0; border-top-right-radius: 0; }
.article-pin-row[data-pin]::before, .article-pin-row[data-pin] + li::before { content: none; }
.author { flex: none; display: flex; align-items: center; min-height: inherit; }
.avatar-small { border-radius: 6px; }
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  align-self: stretch;
  color: var(--fp-title);
  font-size: var(--home-post-size, 14px);
  text-decoration: none;
  line-height: 1.55;
}
.title span { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.metric { display: flex; align-items: center; gap: 4px; color: var(--fp-muted); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.metric svg { height: 14px; width: 14px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linejoin: round; opacity: .78; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.article-pin-row:is(:hover, :focus-within) { background-color: var(--fp-hover); }
.title:is(:hover, :focus-visible) { color: var(--home-ink, var(--fp-primary-ink)); }
a:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: -2px; border-radius: 4px; }
@container posts (max-width: 340px) {
  .article-pin-row { gap: 6px; padding-inline: 3px; }
  .metric { font-size: 11px; gap: 3px; }
}
@container posts (max-width: 270px) { .metric svg { display: none; } }
@media (pointer: coarse), (max-width: 680px) {
  .article-pin-row { min-height: 44px; }
  .title { padding-block: 6px; }
  .title span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 22px;
  }
}
@media (prefers-reduced-motion: reduce) { .article-pin-row { transition: none; } }
</style>
