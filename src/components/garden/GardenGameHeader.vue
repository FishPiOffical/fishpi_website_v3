<script setup lang="ts">
import TownReturn from '@/components/town/TownReturn.vue'
import StationReturn from '@/components/cultivation/StationReturn.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import GardenPanorama from './GardenPanorama.vue'

defineProps<{ inTown?: boolean; game: 'parking' | 'partners'; balance?: number; loading: boolean; disabled: boolean }>()
defineEmits<{ refresh: [] }>()
</script>

<template>
  <header class="garden-head" :class="game === 'parking' ? 'coast' : 'food-street'">
    <div class="head-info">
      <div class="head-actions">
        <template v-if="!inTown">
          <RouterLink to="/games">鱼游</RouterLink>
          <span aria-hidden="true">/</span>
          <TownReturn :page="game === 'parking' ? 'delivery' : 'market'" />
          <span aria-hidden="true">/</span>
        </template>
        <RouterLink to="/garden">游园中心</RouterLink>
        <button type="button" :aria-busy="loading" aria-label="刷新" :disabled="disabled" @click="$emit('refresh')">
          <PetIcon name="refresh" />{{ loading ? '刷新中' : '刷新' }}
        </button>
      </div>
      <div class="head-main">
        <h1>{{ game === 'parking' ? '抢车位' : '抢搭子' }}</h1>
        <RouterLink v-if="balance !== undefined" class="head-balance" to="/garden" aria-label="查看游园币收支">
          <PetIcon name="coin" /><strong>{{ balance.toLocaleString('zh-CN') }}</strong> 游园币
          <PetIcon name="chevron" />
        </RouterLink>
      </div>
      <div class="head-links">
        <template v-if="game === 'parking'">
          <RouterLink to="/top/parking"><PetIcon name="collection" />停车周榜</RouterLink>
          <StationReturn route="cart">山海驿站 · 驿车巡游</StationReturn>
        </template>
        <StationReturn v-else route="foot">山海驿站 · 邀请搭子</StationReturn>
      </div>
    </div>
    <GardenPanorama :scene="game" />
  </header>
</template>

<style>
.garden-game {
  --game-accent: #106e62;
  --game-ink: #126454;
  --game-soft: #eaf6f1;
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.garden-game.partners { --game-accent: #a44218; --game-ink: #983f16; --game-soft: #fff4e5; }
[data-theme='classic-dark'] .garden-game { --game-ink: #8dddc3; --game-soft: #223d37; }
[data-theme='classic-dark'] .garden-game.partners { --game-ink: #ffc584; --game-soft: #44342a; }
.garden-game .game-panel {
  min-width: 0;
  padding: clamp(16px, 2vw, 24px);
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  border-radius: 14px;
}
</style>
<style scoped>
.garden-head {
  border-radius: 14px;
  isolation: isolate;
  background: var(--cult-paper-elevated, #faf6ea);
  border: 1px solid var(--cult-line, #d4ceb9);
  color: var(--cult-ink, #1e3b34);
  position: relative;
  overflow: hidden;
}
.head-info { padding: 12px clamp(18px, 2.5vw, 32px) 10px; }
.head-main,.head-links,.head-actions,.garden-head a,.garden-head button {
  display: flex; align-items: center; gap: 6px; color: inherit;
}
.head-main { min-height: 60px; gap: 20px; flex-wrap: wrap; }
.head-main h1 { margin: 0; font: 900 clamp(24px, 2.4vw, 32px)/1.25 var(--cult-display, "Songti SC", serif); }
.head-actions,.head-links { font-size: 14px; }
.head-actions { gap: 10px; }
.head-links { gap: 20px; }
.head-actions span { opacity: .6; }
.garden-head a { min-height: 44px; text-decoration: none; }
.garden-head svg { width: 17px; height: 17px; }
.garden-head .head-balance { font-size: 13px; gap: 5px; }
.head-balance strong { font-size: 21px; font-weight: 700; line-height: 1.25; }
.head-balance svg:first-child { color: #99520b; width: 21px; height: 21px; }
.garden-head button {
  background: var(--cult-paper-elevated, #faf6ea); border: 1px solid currentColor; border-color: color-mix(in srgb, currentColor 30%, transparent);
  height: 36px; padding: 0 12px; font: inherit; border-radius: 9px; cursor: pointer; margin-left: 6px;
}
.garden-head button:disabled { opacity: .58; cursor: default; }
.garden-head :is(a,button):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 5px; }
.garden-head a:hover { text-decoration: underline; text-underline-offset: 4px; }
.garden-head button:enabled:hover { background: var(--cult-paper-deep, #f0ead7); }
@media (prefers-reduced-motion:no-preference) {
  .garden-head :is(button,.head-balance) { transition: transform .16s, background .16s; }
  .garden-head :is(button:enabled,.head-balance):hover { transform: translateY(-2px); }
  .garden-head button:enabled:active { transform: translateY(1px); }
}
@media (max-width: 780px) {
  .head-info { padding: 8px 16px 4px; }
  .head-actions,.head-links { font-size: 13px; }
  .head-actions { gap: 6px; }
  .garden-head button { height: 44px; margin-left: 4px; }
  .head-links { gap: 12px; }
}
@media (max-width: 620px) {
  .head-main { align-items: flex-start; flex-direction: column; gap: 0; margin-top: 5px; }
  .head-links { flex-wrap: wrap; }
  .garden-head .head-balance { gap: 3px; max-width: 54%; }
  .head-balance strong { font-size: 18px; }
  .head-balance svg { flex: none; }
  .garden-head .head-actions { justify-content: flex-start; }
  .garden-head .head-actions button { margin-left: 2px; }
}
@media (max-width: 370px) {
  .head-info { padding-inline: 12px; }
  .garden-head .head-balance { max-width: 60%; }
  .head-balance strong { font-size: 16px; }
  .head-links { gap: 9px; }
}
</style>
