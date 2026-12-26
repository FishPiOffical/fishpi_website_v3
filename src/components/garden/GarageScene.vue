<script setup lang="ts">
import { computed } from 'vue'
import type { GardenGarage } from '@/api/garden-showcase'

const props = defineProps<{ equipped: GardenGarage['equipped']; plate: string }>()
const legend = computed(() => props.equipped.car === 'legend')
const racing = computed(() => props.equipped.car === 'racing')
</script>

<template>
  <div class="garage-scene" :class="{ harbor: equipped.backdrop, legend, racing }" role="img"
    :aria-label="[legend ? '星潮 X' : racing ? '赤霞 R' : '展示样车', equipped.plate === 'custom' ? plate : equipped.plate ? '流光车牌' : '', equipped.backdrop && '暮色港湾', equipped.trail && '彗星尾焰'].filter(Boolean).join('，')">
    <span v-if="equipped.trail" class="garage-trail" aria-hidden="true"></span>
    <span class="garage-car" aria-hidden="true"></span>
    <div v-if="equipped.plate" class="garage-plate" :class="{ neon: equipped.plate === 'neon' }">
      {{ equipped.plate === 'custom' ? plate : 'FISHPI' }}
    </div>
  </div>
</template>

<style scoped>
.garage-scene {
  display:grid; place-items:center; aspect-ratio:600 / 274;
  position:relative; overflow:hidden; border-radius:12px; container-type:inline-size;
  background:#d7c393 var(--art-town-flower-bridge) center 75% / cover;
}
.garage-scene.harbor { background:#394d55 var(--art-town-flower-night) center 75% / cover; }
.garage-car {
  position:relative; width:56%; aspect-ratio:3 / 2; background:var(--art-town-garage) no-repeat 0 0 / 200% 200%;
  filter:drop-shadow(0 .6cqi .5cqi #51321a55);
}
.racing .garage-car { background-position:100% 0; transform:scaleX(-1); width:63%; }
.legend .garage-car { background-position:0 100%; width:65%; }
.garage-trail {
  position:absolute; inset:60% 74% 23% 0;
  background:linear-gradient(90deg,transparent,#4cb2e9 60%,#e7fbff 85%,#fff);
  clip-path:polygon(0 18%,100% 32%,100% 74%,4% 100%,57% 59%);
}
.garage-plate {
  position:absolute; bottom:4%; left:50%; transform:translateX(-50%); color:#ffda8b;
  padding:.35em .65em; background:#172939; border:2px solid currentColor; border-radius:5px;
  font:700 clamp(11px,3.4cqi,20px)/1 monospace; letter-spacing:.15em;
}
.garage-plate.neon { color:#86f2fd; box-shadow:0 0 12px currentColor; }
@media (prefers-reduced-motion:no-preference) {
  .garage-plate.neon { animation: glow 2s ease-in-out infinite alternate; }
  .legend .garage-car { animation: shimmer 2.2s ease-in-out infinite alternate; }
  .garage-trail { transform-origin:right center; animation: jet .6s ease-in-out infinite alternate; }
  @keyframes shimmer { to { filter:drop-shadow(0 0 1cqi #8ee7f9) brightness(1.05); } }
  @keyframes glow { to { filter: drop-shadow(0 0 5px #5af3ff) hue-rotate(60deg); } }
  @keyframes jet { to { transform:scaleX(.68); opacity:.78; } }
}
</style>
