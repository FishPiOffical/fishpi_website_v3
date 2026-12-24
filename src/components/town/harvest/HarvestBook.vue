<script setup lang="ts">
import { computed } from 'vue'
import type { Town } from '@/api/v3-town'
import { routesFor } from '@/components/farm/trial'
import type { Harvest } from '@/api/v3-town-harvest'
import { gameScene } from '@/utils/parkGameArt'
import { menu } from '../town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { farmPath, guests, recipes, source, specialty, type Plate } from './menu'
import HarvestPlate from './HarvestPlate.vue'

const props = defineProps<{ state: Town; market: Harvest }>()
const reading = defineModel<Plate>('reading', { required: true })
const learned = computed(() => props.market.pages.find(p => p.dish === reading.value.dish && p.crop === reading.value.crop))
</script>

<template>
  <div class="recipe-book">
    <div class="town-row"><h2>河畔食谱</h2><small>已记录 {{ market.pages.length }} / 12</small></div>
    <div class="shelf" role="group" aria-label="十二道夜市菜">
      <button v-for="meal in recipes" :key="meal.name" type="button" :aria-pressed="reading.name === meal.name"
        :aria-label="meal.name + (market.pages.some(p => meal.dish === p.dish && meal.crop === p.crop) ? '，已记录' : '，未记录')"
        :class="{ locked: source(state, meal) === 'locked' }" @click="reading = meal">
        <HarvestPlate :meal="meal" />
        <PetIcon v-if="market.pages.some(p => meal.dish === p.dish && meal.crop === p.crop)" name="check" />
        <PetIcon v-else-if="source(state, meal) === 'locked'" name="lock" />
      </button>
    </div>
    <section class="note town-line" aria-live="polite">
      <div class="town-row">
        <h3>{{ reading.name }}</h3>
        <small>{{ learned?.day ?? '还没端出过' }}</small>
      </div>
      <p v-if="learned">第一份做给了{{ guests[learned.guest].name }}。{{ reading.crop ? '已学会这个口味，今后不需要仓库备货。' : guests[learned.guest].thanks }}</p>
      <p v-else-if="reading.crop && source(state, reading) === 'locked'">
        先在<RouterLink :to="farmPath" class="town-link">溪畔农场</RouterLink>收获{{ specialty[reading.crop][0] }}。仓库留一份就能解锁口味，上菜不扣库存。
      </p>
      <p v-else-if="reading.crop">仓库里有{{ specialty[reading.crop][0] }}。在摊前选这个口味，端出后就能照谱再做。</p>
      <p v-else>这道原味菜用摊主的免费备料，端给客人就能记进食谱。</p>
    </section>
    <RouterLink v-if="state.farm?.trial" class="partners" :to="farmPath + '&tab=trial'">
      <PetIcon name="growth" />去试验田学种法 · 田间食谱 {{ state.farm.trial.recipes.length }} / {{ routesFor(state.farm.trial).length }} <PetIcon name="chevron" />
    </RouterLink>
    <RouterLink class="partners" to="/partners?tab=stall&from=town&back=harvest">
      <span v-if="state.market.recipes.length" class="joint">
        <img v-for="r in state.market.recipes" :key="r.dish" :src="gameScene(r.dish)" :alt="menu[r.dish].name" />
      </span>
      {{ state.market.recipes.length ? '查看搭子摊的联名菜谱' : '去搭子摊做一道联名菜' }}
      <PetIcon name="chevron" />
    </RouterLink>
  </div>
</template>

<style scoped>
.recipe-book { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; gap: 12px; min-width: 0; }
.shelf { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 8px; }
.shelf button { padding: 3px; border: 1px solid transparent; border-radius: 10px; position: relative; min-height: 44px; }
.shelf button:hover, .shelf button[aria-pressed="true"] { border-color: var(--town-green); background: var(--town-tint); }
.shelf button[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--town-green); }
.shelf .harvest-plate { width: min(100%, 80px); margin: auto; }
.locked:not([aria-pressed=true]) .harvest-plate { opacity: .56; filter: saturate(.3); }
.shelf svg { position: absolute; bottom: 1px; right: 0; width: 20px; height: 20px; padding: 2px; border-radius: 50%; background: #246550; color: white; }
.shelf .locked svg { color: var(--town-muted); background: var(--town-plain); }
.partners { display: flex; align-items: center; gap: 6px; min-height: 42px; font-weight: 700; color: var(--town-green); font-size: 13px; }
.joint { display: flex; align-items: center; margin-right: 3px; }
.joint img { display: block; width: 34px; height: 34px; object-fit: contain; }
.joint img + img { margin-left: -9px; }
.note p { min-height: 3.4em; color: var(--town-muted); line-height: 1.7; margin-top: 5px; }
@media (max-width: 1070px) {
  .shelf { gap: 3px; }
  .shelf .harvest-plate { width: min(100%, 67px); }
}
</style>
