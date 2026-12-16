<script setup lang="ts">
import { RouterLink } from 'vue-router'

defineProps<{ kind: 'contests' | 'download' }>()

const banners = {
  contests: { to: '/vote', title: '鱼派评选', subtitle: '投稿、投票、看结果', action: '进入评选' },
  download: { to: '/download', title: '随时随地摸鱼', subtitle: '手机、电脑都能用', action: '下载客户端' },
}
</script>

<template>
  <div class="banner">
    <RouterLink class="scene" :class="kind" :to="banners[kind].to">
      <div>
        <h2>{{ banners[kind].title }}</h2>
        <p>{{ banners[kind].subtitle }}</p>
        <span>{{ banners[kind].action }} <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></span>
      </div>
      <svg v-if="kind === 'download'" class="phone" viewBox="0 0 230 120" fill="none" aria-hidden="true">
        <circle cx="160" cy="90" r="74" fill="#ffbf51" />
        <path d="M0 120Q60 112 82 96T141 88T230 62V120Z" fill="#ffab42" />
        <path d="M41 120Q71 118 118 100T230 83V120Z" fill="#ff853d" />
        <g transform="rotate(12 131 80)">
          <rect x="88" y="16" width="85" height="139" rx="16" fill="#cd6936" stroke="#56392e" stroke-width="3" />
          <rect x="93" y="16" width="80" height="139" rx="15" fill="#fff" stroke="#56392e" stroke-width="3" />
          <rect x="99" y="22" width="68" height="125" rx="10" fill="#ffdf72" />
          <rect x="121" y="25" width="24" height="5" rx="2.5" fill="#56392e" />
          <image href="/logo-dark.png" x="107" y="40" width="52" height="52" />
          <path d="M119 94h28m-33 8h38" stroke="#fff" stroke-width="4" stroke-linecap="round" />
        </g>
        <g stroke-linecap="round" stroke-linejoin="round">
          <path d="M62 49h30q8 0 8 8v13q0 8-8 8h-2l-1 9-11-9H62q-8 0-8-8V57q0-8 8-8" fill="#fff" stroke="#56392e" stroke-width="2.5" />
          <path d="M66 64h.1M77 64h.1M88 64h.1" stroke="#ff853d" stroke-width="6" />
          <path d="M82 34l-7-9m18 3-1-11m-22 24-10-3" stroke="#ff8a36" stroke-width="4" />
          <path d="M195 46q1 13 12 14-11 1-12 13-1-12-12-13 11-1 12-14Z" fill="#fff" stroke="#b76130" stroke-width="2" />
          <path d="M168 114q29-24 62-16m-175 16 24-7" stroke="#ffdb89" stroke-width="4" />
        </g>
      </svg>
    </RouterLink>
  </div>
</template>

<style scoped>
.banner { container: banner / inline-size; }
.scene {
  --ink: #103e4c;
  --button: #125163;
  --on-button: #fff;
  display: flex;
  align-items: center;
  min-height: clamp(136px, 35cqi, 166px);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--fp-panel-radius);
  box-shadow: var(--fp-card-shadow);
  color: var(--ink);
  background: linear-gradient(110deg, #e1faf0, #c3f2ff 57%, #8edcff);
  text-decoration: none;
}
.download {
  --ink: #603318;
  --button: #81411f;
  background: linear-gradient(110deg, #fff8e4, #ffe9bf 56%, #ffcd86);
}
.contests::before, .phone {
  position: absolute;
  z-index: -1;
  right: 0;
  bottom: 0;
  transform-origin: right bottom;
}
.contests::before {
  content: '';
  width: min(86%, 405px);
  aspect-ratio: 820 / 260;
  background: url('../contests/art/sea.svg') right bottom / contain no-repeat;
}
.phone { width: min(53%, 250px); }
.scene > div { padding: 16px clamp(14px, 5cqi, 30px); }
h2 { margin: 0; font-size: clamp(20px, 6cqi, 28px); line-height: 1.25; letter-spacing: .03em; }
p { margin: 5px 0 14px; color: var(--ink); font-size: 13px; opacity: .88; }
span { display: inline-flex; align-items: center; gap: 7px; background: var(--button); color: var(--on-button); border-radius: 8px; padding: 7px 12px; font-weight: 600; font-size: 13px; }
.scene:focus-visible { outline: 3px solid currentColor; outline-offset: -3px; }
.scene:hover span { filter: brightness(.92); }
@media (prefers-reduced-motion: no-preference) {
  .contests::before, .phone, span svg { transition: transform .22s ease; }
  .contests:hover::before, .scene:hover .phone { transform: scale(1.02); }
  .scene:hover span svg { transform: translateX(2px); }
}
@container banner (max-width: 350px) {
  .contests::before { right: -6%; }
  p { font-size: 12px; }
}
@container banner (max-width: 255px) {
  .contests::before { width: 82%; }
  .scene > div { padding-block: 40px 55px; }
}
html[data-theme="classic-dark"] .contests { background: linear-gradient(110deg,#193b40,#124960); --ink: #edfaff; --button: #a3f0d8; --on-button: #0a3a40; }
html[data-theme="classic-dark"] .download { background: linear-gradient(110deg,#422b22,#764020); --ink: #fff4da; --button: #ffcf8b; --on-button: #502b15; }
html[data-theme="classic-dark"] .contests::before, html[data-theme="classic-dark"] .phone { filter: brightness(.85); }
html[data-work-mode] .contests::before, html[data-work-mode] .phone { display: none; }
</style>
