<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { ChatShareCard } from '@/utils/chatShare'

defineProps<{ card: ChatShareCard; preview?: boolean }>()
const broken = ref('')
</script>

<template>
  <component :is="preview ? 'div' : RouterLink" :to="preview ? undefined : card.path" class="share-card">
    <strong>{{ card.title }}</strong>
    <span v-if="card.description" class="details">{{ card.description }}</span>
    <span v-if="broken !== card.image" class="cover">
      <img :key="card.image" :src="card.image" alt="" loading="lazy" @error="broken = card.image" />
    </span>
    <span class="credit">
      <img :src="card.icon" width="18" height="18" alt="" />
      <span>{{ card.source }}</span>
      <span class="destination">
        {{ card.action }}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="m6 3 5 5-5 5"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
    </span>
  </component>
</template>

<style scoped>
.share-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  width: 288px;
  max-width: 100%;
  box-sizing: border-box;
  padding: 13px 13px 11px;
  border-radius: 14px;
  border: 1px solid var(--fp-border-strong);
  background: var(--fp-card);
  color: var(--fp-title);
  text-decoration: none;
  text-align: left;
  overflow-wrap: anywhere;
  box-shadow: 0 2px 6px #3518040a;
}
strong {
  font-size: 16px;
  font-weight: 650;
  line-height: 1.45;
  text-wrap: pretty;
}
.details {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-line;
  color: var(--fp-text);
}
.cover {
  border-radius: 8px;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  width: 100%;
}
.cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.credit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--fp-muted);
}
.destination {
  display: inline-flex;
  align-items: center;
  margin-left: auto;
  color: var(--fp-text);
  font-weight: 550;
}
a.share-card:focus-visible {
  outline: 2px solid var(--fp-primary);
  outline-offset: 3px;
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  a.share-card,
  .cover img {
    transition: transform 180ms ease;
  }
  a.share-card:hover {
    transform: translateY(-2px);
  }
  a.share-card:hover .cover img {
    transform: scale(1.025);
  }
}
</style>
