<script setup lang="ts">
import { computed } from 'vue'
import type { TrialCrop, TrialMenu } from '@/api/v3-farm-trial'
import { useTownStore } from '@/stores/town'
import TrialArt from '@/components/farm/TrialArt.vue'
import { heirlooms } from '@/components/farm/trial'
import { farmPath } from './menu'

const props = defineProps<{ menu: TrialMenu; crop: TrialCrop; day: string; farmRevision: number }>()
defineEmits<{ select: [crop: TrialCrop] }>()
const game = useTownStore()
const story = computed(() => heirlooms[props.crop])
const page = computed(() => props.menu.recipes.find(r => r.crop === props.crop))
const featured = computed(() => props.menu.featured === props.crop)

function serve() {
  if (featured.value || !page.value || game.blocked || game.crossPending) return
  void game.submit('trial-serve', { day: props.day, farmRevision: props.farmRevision, crop: props.crop })
}
</script>

<template>
  <section v-if="page" class="regulars" aria-label="田间食谱">
    <div>
      <span class="town-kicker">田间食谱 · {{ menu.recipes.length }} / 2</span>
      <h2>{{ story.guest }}{{ page.servedDay ? '的留话' : '来点菜了' }}</h2>
    </div>
    <div class="guest-line" aria-live="polite">
      <TrialArt :crop="crop" kind="guest" />
      <p>“{{ page.servedDay ? story.thanks : story.ask }}”</p>
    </div>
    <div class="plates" role="group" aria-label="选择田间菜谱">
      <button type="button" v-for="r in menu.recipes" :key="r.crop" :aria-pressed="crop === r.crop" @click="$emit('select', r.crop)">
        <TrialArt :crop="r.crop" kind="dish" />
        <strong>{{ heirlooms[r.crop].dish }}</strong>
        <small>{{ menu.featured === r.crop ? '主打菜' : r.servedDay ? '已招待' : '等你上菜' }}</small>
      </button>
      <RouterLink v-if="menu.recipes.length === 1" class="another" :to="farmPath + '&tab=trial'">
        <TrialArt :crop="crop === 'tomato' ? 'scallion' : 'tomato'" kind="crop" />
        <strong>去试验田</strong><small>再学一道菜 ›</small>
      </RouterLink>
    </div>
    <div class="origin">
      <TrialArt :crop="crop" kind="crop" />
      <div><b>{{ story.name }} · 第 {{ page.plot }} 块田</b>
        <small>{{ page.servedDay ? page.servedDay + ' 初次招待' : page.day + ' 学会这道菜' }}</small>
      </div>
    </div>
    <button v-if="!featured" type="button" class="town-cta" :disabled="game.blocked || game.crossPending" @click="serve">
      {{ page.servedDay ? '换成主打菜 · ' : '端上' }}{{ story.dish }}
    </button>
    <p v-else class="town-label" role="status">{{ story.dish }}已是摊上的主打菜</p>
    <p class="town-small">摊主免费备料，不扣库存。{{ menu.recipes.length === 1 ? '学会另一道菜，就能换主打菜。' : '可以随时换主打菜。' }}</p>
  </section>
</template>

<style scoped>
.regulars { display: grid; gap: 12px; container-type: inline-size; }
.regulars h2 { margin-top: 5px; }
.guest-line, .origin { display: flex; align-items: center; gap: 9px; }
.guest-line .guest { width: min(28cqw, 100px); }
.guest-line p { font-size: 15px; font-weight: 600; line-height: 1.7; text-wrap: pretty; }
.plates { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.plates > * {
  display: flex; flex-direction: column; align-items: center; border-radius: 12px; text-decoration: none; padding: 6px;
  background: var(--town-plain); border: 1px solid var(--town-line); font-size: 15px;
}
.plates .trial-art { width: min(29cqw, 110px); }
.plates .another { border-style: dashed; color: var(--town-green); background: transparent; }
.plates .another .trial-art { padding: 0; scale: .72; }
.plates button[aria-pressed=true], .plates > :hover { color: var(--town-green); background: var(--town-tint); border-color: currentColor; }
.plates button[aria-pressed=true] { box-shadow: inset 0 0 0 1px currentColor; }
.origin { font-size: 14px; }
.origin small { display: block; }
.origin .crop { width: 45px; }
.regulars .town-label { justify-content: center; padding: 12px 0; border-block: 1px dashed var(--town-line); }
@container (max-width: 305px) {
  .guest-line p { font-size: 14px; }
  .plates > * { font-size: 14px; }
}
</style>
