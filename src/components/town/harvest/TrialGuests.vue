<script setup lang="ts">
import { computed } from 'vue'
import { trialOrder, type TrialId, type TrialMenu } from '@/api/v3-farm-trial'
import { useTownStore } from '@/stores/town'
import TrialArt from '@/components/farm/TrialArt.vue'
import TrialPager from '@/components/farm/TrialPager.vue'
import { heirlooms, routesFor } from '@/components/farm/trial'
import { farmPath } from './menu'

const props = defineProps<{ menu: TrialMenu; recipe: TrialId; day: string; farmRevision: number }>()
const emit = defineEmits<{ select: [recipe: TrialId] }>()
const game = useTownStore()
const story = computed(() => heirlooms[props.recipe])
const page = computed(() => props.menu.recipes.find(r => r.id === props.recipe))
const featured = computed(() => props.menu.featured === props.recipe)
const options = computed(() => props.menu.recipes.map(r => ({
  id: r.id, label: heirlooms[r.id].dish + '·' + heirlooms[r.id].guest,
})))
const waiting = computed(() => props.menu.recipes.filter(r => !r.servedDay))
// 直接选人也能定位到对应的那一页。保留同页的菜盘位置，不把整本手记铺开。
const plates = computed(() => {
  const list = props.menu.recipes
  const index = list.findIndex(r => r.id === props.recipe)
  // 如果最后一页只剩一道菜，就把最后四道分作两页，每页两盘。
  const split = list.length - 4
  if (split >= 0 && split % 3 === 0 && index >= split) {
    return index < split + 2 ? list.slice(split, split + 2) : list.slice(split + 2)
  }
  const start = Math.floor(index / 3) * 3
  return list.slice(start, start + 3)
})
const trialLink = farmPath + '&tab=trial'

function serve() {
  if (featured.value || !page.value || game.blocked || game.crossPending) return
  void game.submit('trial-serve', { day: props.day, farmRevision: props.farmRevision, ...trialOrder(props.recipe) })
}
</script>

<template>
  <section v-if="page" class="regulars" aria-label="田间食谱">
    <div>
      <div class="town-row">
        <span class="town-kicker">田间食谱 · {{ menu.recipes.length }} / {{ routesFor(menu).length }}</span>
        <button v-if="waiting.length && page.servedDay" class="town-link" type="button"
          @click="emit('select', waiting[0]!.id)">待招待 {{ waiting.length }} 位 ›</button>
        <RouterLink v-else-if="menu.recipes.length > 1" class="town-link" :to="trialLink">回试验田 ›</RouterLink>
      </div>
      <h2>{{ story.guest }}{{ page.servedDay ? '的留话' : '来点菜了' }}</h2>
    </div>
    <div class="guest-line" aria-live="polite">
      <TrialArt :recipe="recipe" kind="guest" />
      <p>“{{ page.servedDay ? story.thanks : story.ask }}”</p>
    </div>
    <TrialPager v-if="menu.recipes.length > 3" label="找菜" previous="上一位常客" next="下一位常客"
      :options="options" :current="recipe" @choose="emit('select', $event)" />
    <div class="plates" :class="{ three: plates.length === 3 }" role="group" aria-label="选择田间菜谱">
      <button type="button" v-for="r in plates" :key="r.id" :aria-pressed="recipe === r.id" @click="emit('select', r.id)">
        <TrialArt :recipe="r.id" kind="dish" />
        <strong>{{ heirlooms[r.id].dish }}</strong>
        <small>{{ menu.featured === r.id ? '主打菜' : r.servedDay ? '已招待' : '等你上菜' }}</small>
      </button>
      <RouterLink v-if="menu.recipes.length === 1" class="another" :to="trialLink">
        <TrialArt :recipe="recipe" kind="crop" />
        <strong>去试验田</strong><small>再学一道菜 ›</small>
      </RouterLink>
    </div>
    <div class="origin">
      <TrialArt :recipe="recipe" kind="crop" />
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
.regulars { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; container-type: inline-size; }
.regulars .town-link { display: inline-flex; align-items: center; min-height: 36px; font-size: 13px; }
.regulars h2 { font-size: 23px; }
.guest-line, .origin { display: flex; align-items: center; gap: 9px; }
.guest-line .guest { width: min(28cqw, 100px); }
.guest-line p { font-size: 15px; font-weight: 600; line-height: 1.7; text-wrap: pretty; }
.plates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.plates > * {
  display: flex; flex-direction: column; align-items: center; border-radius: 12px; text-decoration: none; padding: 6px;
  background: var(--town-plain); border: 1px solid var(--town-line); font-size: 15px;
}
.plates .trial-art { width: min(29cqw, 110px); }
.plates.three { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.plates.three > * { padding: 6px 2px; font-size: 14px; }
.plates.three .trial-art { width: min(22cqw, 84px); }
.plates .another { border-style: dashed; color: var(--town-green); background: transparent; }
.plates .another .trial-art { scale: .72; }
.plates button[aria-pressed=true], .plates > :hover { color: var(--town-green); background: var(--town-tint); border-color: currentColor; }
.plates button[aria-pressed=true] { box-shadow: inset 0 0 0 1px currentColor; }
.origin { font-size: 14px; }
.origin small { display: block; }
.origin .crop { width: 45px; }
.regulars .town-label { justify-content: center; padding: 12px 0; border-block: 1px dashed var(--town-line); }
@container (max-width: 305px) {
  .guest-line p { font-size: 14px; }
  .plates > *, .plates.three > * { font-size: 13px; }
  .plates.three small { font-size: 12px; }
}
@media (pointer: coarse) {
  .regulars .town-link { min-height: 44px; }
}
</style>
