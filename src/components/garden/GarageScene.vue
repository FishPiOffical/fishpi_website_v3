<script setup lang="ts">
import { computed, useId } from 'vue'
import type { GardenGarage } from '@/api/garden-showcase'

const props = defineProps<{ equipped: GardenGarage['equipped']; plate: string }>()
const uid = useId()
const legend = computed(() => props.equipped.car === 'legend')
const racing = computed(() => props.equipped.car === 'racing')
</script>

<template>
  <div class="garage-scene" :class="{ harbor: equipped.backdrop, legend, racing }" role="img"
    :aria-label="[legend ? '星潮 X' : racing ? '赤霞 R' : '展示样车', equipped.plate === 'custom' ? plate : equipped.plate ? '流光车牌' : '', equipped.backdrop && '暮色港湾', equipped.trail && '彗星尾焰'].filter(Boolean).join('，')">
    <svg viewBox="0 0 600 274" aria-hidden="true">
      <defs>
        <linearGradient :id="uid + 'coat'" x1="0" y1="0" x2=".08" y2="1">
          <stop stop-color="var(--light)" />
          <stop offset=".34" stop-color="var(--paint)" />
          <stop offset=".51" stop-color="var(--light)" />
          <stop offset=".59" stop-color="var(--paint)" />
          <stop offset="1" stop-color="var(--shade)" />
        </linearGradient>
        <linearGradient :id="uid + 'jet'">
          <stop stop-color="#9c6fff" stop-opacity="0"/><stop offset=".72" stop-color="#38c8ff"/><stop offset="1" stop-color="white"/>
        </linearGradient>
      </defs>
      <g v-if="equipped.backdrop">
        <circle cx="419" cy="110" r="63" fill="#ffe6b9"/>
        <path d="M0 121h40V84h26v19h12V61h14v49h45v26h292v-9h31v-25h32v10h13V79h23V61h11v62h61v37H0Z" fill="#5b5476"/>
        <path d="M0 113Q92 144 162 43Q220 129 334 129T548 43Q577 86 600 97M0 134h600M161 40v115M548 40v115" fill="none" stroke="#373952" stroke-width="4"/>
        <path d="M0 150h600v41H0Z" fill="#376478"/>
        <path d="M52 156h51m-18 5h32m364-4h49m-21 7h72m-114-30H105" stroke="#ffd4a3" stroke-width="2" stroke-linecap="round"/>
      </g>
      <g v-else fill="#a8b5bf" opacity=".45">
        <path d="M0 90h180v1H0Zm420 0h180v1H420ZM0 128h600v1H0Zm0 42h600v1H0Z"/>
        <path d="M90 58h153l-5 5H85Zm270 0h150l6 5H366Z" fill="#fff"/>
      </g>
      <path fill="#233441" d="M0 180h600v94H0Z"/>
      <path d="M19 252l160-72m239 0 160 72M0 233h600M0 199h600" stroke="#718797" opacity=".46"/>
      <ellipse cx="311" cy="215" rx="213" ry="14" fill="#0b1728" opacity=".82"/>
      <g v-if="equipped.trail" class="garage-trail" :fill="'url(#' + uid + 'jet)'">
        <path d="M4 164l123 9-1 13-118 7 77-15Z"/><path d="M0 191l138-5v9l-126 3Z"/>
      </g>
      <path v-if="racing" d="M100 122l68 2-9 8-14-1 18 25h-13l-19-24-31-4" fill="#212b37"/>
      <g :fill="'url(#' + uid + 'coat)'" stroke="#182430" stroke-width="2">
        <path v-if="legend" d="M100 175l12-34 104-18q60-44 148-15l45 29 58 12 49 28 3 19-53 10H143l-35-13Z"/>
        <path v-else-if="racing" d="M109 183l6-40 92-8q55-56 145-28l64 36q67 4 94 31l7 26H136Z"/>
        <path v-else d="M121 188l4-54 47-19 33-25 123 1q20 0 72 51l68 11 34 28-6 21H134Z"/>
      </g>
      <path :d="legend ? 'M207 141q75-76 186-3Z' : racing ? 'M222 137q48-43 125-24l51 28Z' : 'M179 134l38-36h108q14 0 60 43Z'" fill="#1e3c50"/>
      <path d="M266 153h24m-75-9 177 6" stroke="#f8ffff" stroke-width="3" stroke-linecap="round"/>
      <path v-if="!legend" d="M289 99l5 43" stroke="var(--shade)" stroke-width="10"/>
      <path d="M109 188l41 9 17-33 52 4 18 30 152-1 19-33 55 1 19 30 35-5-6 12-53 5H135Z" fill="#15232e"/>
      <path d="M458 155l30 6 13 12-31-5Z" fill="#e1ffff"/>
      <path d="M121 148l43-1-11 12h-35Z" fill="#f75d59"/>
      <path v-if="legend" class="pulse" d="M219 168l91 10 66-17m-140 37h151m85-35 24 5" fill="none" stroke="#7ffbff" stroke-width="5"/>
      <path v-if="racing" d="M212 162l172 16-17 9-123-12Z" fill="#ffdb8b"/>
      <g v-for="x in [193,435]" :key="x" :transform="'translate(' + x + ' 189)'">
        <circle r="34" fill="#121a23"/><circle r="25" fill="#293b48" stroke="var(--light)" stroke-width="3"/>
        <path v-for="i in 5" :key="i" d="M-3 0l4-22 9 3L4 0Z" fill="var(--paint)" :transform="'rotate(' + i*72 + ')'"/>
        <circle r="7" fill="var(--light)"/>
      </g>
    </svg>
    <div v-if="equipped.plate" class="garage-plate" :class="{ neon: equipped.plate === 'neon' }">
      {{ equipped.plate === 'custom' ? plate : 'FISHPI' }}
    </div>
  </div>
</template>

<style scoped>
.garage-scene {
  --paint:#b0c1ca; --light:#f3f9ff; --shade:#627987;
  position:relative; overflow:hidden; border-radius:12px; container-type:inline-size;
  background:radial-gradient(ellipse at 50% 25%,#7b99aa,#344658 75%);
}
.garage-scene.harbor { background:linear-gradient(#775f9c,#e99b8b 29%,#fed89d 53%,#376478 56%); }
.garage-scene.legend { --paint:#5778d9; --light:#b9ffff; --shade:#5d2d87; }
.garage-scene.racing { --paint:#eb472b; --light:#ffbc85; --shade:#931829; }
.garage-scene svg { display:block; width:100%; }
.garage-plate {
  position:absolute; bottom:4%; left:50%; transform:translateX(-50%); color:#ffda8b;
  padding:.35em .65em; background:#172939; border:2px solid currentColor; border-radius:5px;
  font:700 clamp(11px,3.4cqi,20px)/1 monospace; letter-spacing:.15em;
}
.garage-plate.neon { color:#86f2fd; box-shadow:0 0 12px currentColor; }
@media (prefers-reduced-motion:no-preference) {
  .garage-plate.neon, .pulse { animation: glow 2s ease-in-out infinite alternate; }
  .garage-trail { transform-origin:125px 180px; animation: jet .6s ease-in-out infinite alternate; }
  @keyframes glow { to { filter: drop-shadow(0 0 5px #5af3ff) hue-rotate(60deg); } }
  @keyframes jet { to { transform:scaleX(.68); opacity:.78; } }
}
</style>
