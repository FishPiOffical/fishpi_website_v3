<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <div class="contest-card">
    <RouterLink class="contest-scene" to="/vote">
      <div>
        <h2>鱼派评选</h2>
        <p>投稿、投票、看结果</p>
        <span>进入评选 <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></span>
      </div>
    </RouterLink>
  </div>
</template>

<style scoped>
.contest-card { container: contest / inline-size; }
.contest-scene {
  display: flex;
  align-items: center;
  min-height: clamp(126px, 34cqi, 162px);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--fp-panel-radius);
  box-shadow: var(--fp-card-shadow);
  color: #103e4c;
  background: linear-gradient(110deg, #e1faf0, #c3f2ff 57%, #8edcff);
  text-decoration: none;
}
.contest-scene::before {
  content: '';
  position: absolute;
  z-index: -1;
  right: 0;
  bottom: 0;
  width: min(94%, 518px);
  aspect-ratio: 820 / 260;
  background: url('../contests/art/sea.svg') right bottom / contain no-repeat;
}
.contest-scene > div { padding: 16px clamp(14px, 5cqi, 30px); }
h2 { margin: 0; font-size: clamp(21px, 6cqi, 28px); line-height: 1.25; letter-spacing: .03em; }
p { margin: 5px 0 14px; color: #285364; font-size: 13px; }
span { display: inline-flex; align-items: center; gap: 7px; background: #125163; color: #fff; border-radius: 8px; padding: 7px 12px; font-weight: 600; font-size: 13px; }
.contest-scene:focus-visible { outline: 3px solid var(--fp-primary); outline-offset: 2px; }
.contest-scene:hover span { background: #073d4d; }
@media (prefers-reduced-motion: no-preference) {
  .contest-scene::before, svg { transition: transform .22s ease; transform-origin: right bottom; }
  .contest-scene:hover::before { transform: scale(1.02); }
  .contest-scene:hover svg { transform: translateX(2px); }
}
@container contest (max-width: 320px) {
  .contest-scene::before { right: -8%; }
  p { font-size: 12px; }
}
@container contest (max-width: 255px) {
  .contest-scene::before { width: 82%; }
  .contest-scene > div { padding-bottom: 64px; }
}
html[data-theme="classic-dark"] .contest-scene { background: linear-gradient(110deg,#193b40,#124960); color: #edfaff; }
html[data-theme="classic-dark"] p { color: #b7d9e1; }
html[data-theme="classic-dark"] span { background: #a3f0d8; color: #0a3a40; }
html[data-theme="classic-dark"] .contest-scene::before { filter: brightness(.82); }
html[data-work-mode] .contest-scene::before { display: none; }
</style>
