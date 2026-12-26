<script setup lang="ts">
import { cultivationImageCss } from '@/utils/cultivationImages'
import type { GardenSect } from '@/api/garden-showcase'
import { sectStages } from '@/api/garden-showcase'
import { computed } from 'vue'

const props = defineProps<{ data: GardenSect }>()
// 与修仙宗门的三套山水对应，营造进度单独叠画。
const scenes = ['map-0', 'map-6', 'map-7']
const completed = computed(() => new Set(sectStages(props.data).filter(stage => !stage.remaining).map(stage => stage.id)))
</script>

<template>
  <div v-if="data.guild" class="sect-vista"
    :style="{ '--mountains': cultivationImageCss(scenes[data.guild.theme] + '.webp') }"
    :class="{ realm: completed.has('realm'), aurora: completed.has('aura') }">
    <div class="sect-buildings" aria-hidden="true">
      <span v-if="completed.has('hall')" class="hall" />
      <span v-if="completed.has('gate')" class="gate" />
    </div>
    <div class="sect-sign" :class="{ gilded: completed.has('plaque') }">
      <strong>{{ data.guild.name }}</strong><span>{{ data.guild.members }} 位同门 · 已落成 {{ completed.size }} 处</span>
    </div>
  </div>
</template>

<style scoped>
.sect-vista { position: relative; isolation: isolate; overflow: hidden; border-radius: .7rem; min-height: 10rem; background: #e8e7cd; color: #295549; }
.sect-vista::before { content:''; position:absolute; inset:0; background:linear-gradient(90deg,#f8efd5 3%,#f3e5c352 70%),var(--mountains) center 42%/cover; opacity:.88; z-index:-1; }
.sect-buildings { position:absolute; inset:0 2% 0 auto; width:min(54%, 25rem); pointer-events:none; }
.sect-buildings span {
  position:absolute; aspect-ratio:1; background:url('https://file.fishpi.cn/yui/files/2026/12/26/279035.webp') no-repeat 0 0 / 200% 100%;
  filter:drop-shadow(0 3px 3px #482c1742);
}
.sect-buildings .hall { width:min(58%, 11rem); right:3%; bottom:1%; background-position-x:100%; }
.sect-buildings .gate { width:min(45%, 8rem); right:42%; bottom:-3%; }
.realm .sect-buildings { background:radial-gradient(ellipse at 60% 50%,#fdf1c3 8%,#83eddf80 38%,transparent 71%); }
.sect-sign { position:relative; display:grid; gap:.4rem; width:fit-content; max-width:46%; overflow-wrap:anywhere; margin:1rem; padding:.5rem .8rem; background:#fff7dfdf; border:1px solid #bca577; }
.sect-sign strong { font: 700 1.35rem/1.3 var(--cult-display,serif); }
.sect-sign span { font-size:.8rem; }
.gilded { background:#20493f; color:#ffe3a1; border:3px double #f1cc78; }
.realm { background:linear-gradient(120deg,#fff8d6,#a0d3ca 65%,#60818d); }
.aurora::after { content:''; position:absolute; inset:0; pointer-events:none; background:radial-gradient(circle at 50% 50%,#fff2bf 1px,transparent 2px) 0 0 / 41px 43px; mask-image:linear-gradient(115deg, transparent 34%,#000 70%,transparent); }
@media (prefers-reduced-motion:no-preference) {
  .aurora::after { animation: float-stars 10s linear infinite; }
  @keyframes float-stars { to { background-position: 41px -43px; } }
}
@media (max-width: 540px) {
  .sect-buildings { width:min(86%, 18rem); height:9rem; top:auto; }
  .sect-vista { padding-bottom:6.3rem; }
  .sect-sign { max-width:none; margin:.55rem; }
}
</style>
