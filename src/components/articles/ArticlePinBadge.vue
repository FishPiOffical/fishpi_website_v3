<script setup lang="ts">
import { computed } from 'vue'
import { articlePinKind, type PinnableArticle } from '@/utils/articlePin'

const props = defineProps<{ article: PinnableArticle; compact?: boolean }>()
const kind = computed(() => articlePinKind(props.article))
const label = computed(() => kind.value === 'permanent' ? '永久置顶' : kind.value === 'temporary' ? '限时置顶' : '置顶')
</script>

<template>
  <span v-if="kind" class="article-pin-badge" :data-pin="kind" :class="{ compact }" :title="compact ? label : undefined">
    <svg viewBox="0 0 24 24" fill="none" stroke="var(--pin-outline)" stroke-width="1.65"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <g transform="rotate(36 12 12)">
        <path d="M12 15v7" stroke-width="2.2" />
        <path d="M8.2 5.7h7.6l.7 5.1c1.8.9 2.9 2.3 3.1 3.9.1.6-.4 1.1-1 1.1H5.4c-.6 0-1.1-.5-1-1.1.2-1.6 1.3-3 3.1-3.9z" fill="var(--pin-body)" />
        <path d="M13.8 6.6h1.3l.6 4.7q2.6 1.2 3.1 3.7H7.3q5.1-.3 7-2.4z" fill="var(--pin-shadow)" stroke="none" />
        <path d="m10.2 8.4-.3 2.8-1.7 1.4" stroke="#fff" opacity=".82" stroke-width="1.4" />
        <rect x="5.9" y="1.9" width="12.2" height="4.7" rx="2.35" fill="var(--pin-cap)" />
        <path d="M8.5 3.9h3" stroke="#fff" stroke-width="1.4" />
      </g>
      <g v-if="kind === 'temporary'">
        <circle cx="18.1" cy="18.1" r="5.7" fill="#f2fff9" stroke="var(--fp-card)" stroke-width="1.2" />
        <circle cx="18.1" cy="18.1" r="4.6" stroke="#075d56" />
        <path d="M18 15.7v2.6l1.8 1" stroke="#075d56" />
      </g>
    </svg>
    <span class="pin-label">{{ label }}</span>
  </span>
</template>

<style scoped>
.article-pin-badge {
  --pin-outline: #08544f;
  --pin-cap: #9cf3d5;
  --pin-body: #41d8ac;
  --pin-shadow: #13ad91;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  padding: 1px 5px;
  border: 1px solid color-mix(in srgb, var(--fp-primary) 24%, transparent);
  border-radius: 5px;
  background: var(--fp-primary-soft);
  color: var(--fp-primary-ink, var(--fp-primary));
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  white-space: nowrap;
  vertical-align: middle;
}
.article-pin-badge[data-pin="permanent"] {
  --pin-outline: #874012;
  --pin-cap: #ffda67;
  --pin-body: #ffae2f;
  --pin-shadow: #fa7f27;
  border-color: color-mix(in srgb, var(--fp-accent) 28%, transparent);
  background: var(--fp-accent-soft);
  color: color-mix(in srgb, var(--fp-accent) 58%, var(--fp-title));
}
.article-pin-badge svg { width: 12px; height: 12px; flex: none; }
.article-pin-badge.compact { position: relative; padding: 0; border: 0; background: none; }
.article-pin-badge.compact svg { width: 20px; height: 20px; }
.article-pin-badge.compact .pin-label { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
html[data-theme="classic-dark"] .article-pin-badge { --pin-outline: #b0fbea; --pin-cap: #3cc5a6; --pin-body: #178b76; }
html[data-theme="classic-dark"] .article-pin-badge[data-pin="permanent"] { --pin-outline: #ffdc8e; --pin-cap: #ffad32; --pin-body: #f28221; --pin-shadow: #d95a16; }
</style>
