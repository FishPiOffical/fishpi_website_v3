<script setup lang="ts">
import { cultivationImageCss } from '@/utils/cultivationImages'
import type { GardenSect } from '@/api/garden-showcase'
import { sectStages } from '@/api/garden-showcase'
import { computed } from 'vue'

const props = defineProps<{ data: GardenSect }>()
const completed = computed(() => new Set(sectStages(props.data).filter(stage => !stage.remaining).map(stage => stage.id)))
</script>

<template>
  <div v-if="data.guild" class="sect-vista" :style="{ '--mountains': cultivationImageCss('abode-small.webp') }"
    :class="{ realm: completed.has('realm'), aurora: completed.has('aura') }">
    <svg viewBox="0 0 420 156" fill="currentColor" aria-hidden="true">
      <circle cx="326" cy="51" r="33" fill="#cb643d" opacity=".67"/>
      <path d="M0 141q30-13 71-16l18-9 55-12 68 5 56-8 35 10 91 5 26 22v18H0" opacity=".45"/>
      <g v-if="completed.has('hall')" transform="translate(236 34)">
        <path d="M51 0l2 12q19 20 45 11l-9 9H12L2 23q23 7 46-11ZM2 40q25 7 33-5h33q9 13 32 5l-11 9H11Z"/>
        <path d="M20 50h62v28H20Z" fill="#994c38"/>
        <path d="M37 52h28v26H37Zm-14 3h10v14H23Zm46 0h10v14H69Z"/>
        <path d="M10 78h81l12 9H0Z"/>
      </g>
      <path d="M252 119q-139 3-76 16q47 11 17 21h-79q52-13 35-18q-53-21 103-19" fill="#f5e7bd"/>
      <g v-if="completed.has('gate')" transform="translate(101 69)">
        <path d="M7 21h99v8H7ZM30 6h52v5H30ZM31 38h52v4H31Z"/>
        <path d="M16 28h7v40h-7Zm18-19h9v55h-9Zm36 0h9v55h-9Zm20 19h7v40h-7Z" fill="#a8553c"/>
        <path d="M29 12q27-7 27-12q1 5 27 12l5-2-5 7H29l-6-7ZM0 14q20 9 34-5L27 23H6ZM82 10q13 11 29 4l-5 9H85Z"/>
      </g>
      <path d="M0 136q86-18 150 11L120 156H0Zm198 20q45-30 136-25l86-14v39Z"/>
    </svg>
    <div class="sect-sign" :class="{ gilded: completed.has('plaque') }">
      <strong>{{ data.guild.name }}</strong><span>{{ data.guild.members }} 位同门 · 已落成 {{ completed.size }} 处</span>
    </div>
  </div>
</template>

<style scoped>
.sect-vista { position: relative; isolation: isolate; overflow: hidden; border-radius: .7rem; min-height: 9rem; background: #e8e7cd; color: #295549; }
.sect-vista::before { content:''; position:absolute; inset:0; background:linear-gradient(90deg,#efe7cd 6%,transparent 95%),var(--mountains) center/cover; opacity:.56; z-index:-1; }
.sect-vista svg { position:absolute; right:0; bottom:0; height:100%; max-width:100%; }
.sect-sign { position:relative; display:grid; gap:.4rem; width:fit-content; margin:1rem; padding:.5rem .8rem; background:#fff7dfdf; border:1px solid #bca577; }
.sect-sign strong { font: 700 1.35rem/1.3 var(--cult-display,serif); }
.sect-sign span { font-size:.8rem; }
.gilded { background:#20493f; color:#ffe3a1; border:3px double #f1cc78; }
.realm { background:linear-gradient(120deg,#fff8d6,#a0d3ca 65%,#60818d); }
.aurora::after { content:''; position:absolute; inset:0; pointer-events:none; background:radial-gradient(circle at 50% 50%,#fff2bf 1px,transparent 2px) 0 0 / 41px 43px; mask-image:linear-gradient(115deg, transparent 34%,#000 70%,transparent); }
@media (prefers-reduced-motion:no-preference) {
  .aurora::after { animation: float-stars 10s linear infinite; }
  @keyframes float-stars { to { background-position: 41px -43px; } }
}
@media (max-width: 540px) { .sect-vista svg { height:auto; } .sect-sign { margin:.55rem; } }
</style>
