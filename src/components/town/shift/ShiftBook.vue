<script setup lang="ts">
import { gameScene } from '@/utils/parkGameArt'
import { computed, ref, watch } from 'vue'
import { dishes, type TownDish } from '@/api/v3-town'
import type { TownShift } from '@/api/v3-town-shift'
import PetIcon from '@/components/pets/PetIcon.vue'
import HarvestPlate from '../harvest/HarvestPlate.vue'
import { guests, plate } from '../harvest/menu'
import { menu } from '../town'
import { combos, openings, roles } from './counter'

const props = defineProps<{ shift: TownShift }>()
defineEmits<{ back: []; prepare: [dish: TownDish] }>()
const cards = computed(() => combos.map(c => ({
  ...c, page: props.shift.pages.find(p => p.dish === c.dish && p.side === c.side),
})))
const recent = computed(() => props.shift.pages.at(-1))
const selected = ref(0)
const recipe = computed(() => cards.value[selected.value]!)
const page = computed(() => recipe.value.page)
watch(() => recent.value && recent.value.dish + recent.value.side, () => {
  selected.value = Math.max(0, cards.value.findIndex(c => c.page && c.page === recent.value))
}, { immediate: true })
</script>

<template>
  <section class="book-rack" aria-label="九道招牌">
    <div class="pantry">
      <button v-for="(item, index) in cards" :key="item.title" type="button" :aria-pressed="selected === index"
        :class="{ empty: !item.page }" :aria-label="(item.page ? item.title : '待收集') + '，' + menu[item.dish].name + '配' + plate(item.side).name"
        @click="selected = index">
        <span class="sample">
          <img :src="gameScene(item.dish)" alt="" width="88" height="72" />
          <HarvestPlate :meal="plate(item.side)" />
        </span>
        <strong>{{ item.page ? item.title : '待收集' }}</strong>
      </button>
    </div>
  </section>
  <section class="shift-sheet" aria-label="招牌留念">
    <div class="town-row">
      <span class="shift-kicker">
        {{ shift.pages.length === 9 ? '招牌集齐' : page && page === recent ? '最近出餐' : '秋夜招牌' }} · {{ shift.pages.length }}/9
      </span>
      <small v-if="page">{{ page.day }} · {{ openings[page.lead] }}</small>
    </div>
    <div aria-live="polite" class="description">
      <h2>{{ page ? recipe.title : '等你来配' }}</h2>
      <b>{{ menu[recipe.dish].name }} · {{ plate(recipe.side).name }}</b>
      <template v-if="page">
        <p>{{ recipe.story }}</p>
        <small>{{ guests[page.guest].name }}点的餐 · {{ page.source ? '来自双人摊，你上回' + roles[page.source.role] + '，得了 ' + page.source.stars + ' 星' : '和街坊搭班' }}</small>
      </template>
      <p v-else>用{{ menu[recipe.dish].name }}开摊，每班优先补齐这道菜还缺的搭配。</p>
    </div>
    <section class="badges">
      <div class="town-row">
        <strong>双人摊印记</strong>
        <small>{{ shift.seals.length }} / 6</small>
      </div>
      <div v-for="(name, role) in roles" :key="role" class="seals">
        <b>{{ name }}</b>
        <span v-for="dish in dishes" :key="dish" :class="{ ink: shift.seals.some(s => s.role === role && s.dish === dish) }">
          {{ menu[dish].name.slice(0, 2) }}
          <PetIcon v-if="shift.seals.some(s => s.role === role && s.dish === dish)" name="check" aria-label="已盖章" />
        </span>
      </div>
      <small v-if="shift.seals.length === 6">三道菜都当过跑堂和掌勺，六枚印记集齐了。</small>
      <small v-else>用联名菜出餐，按上回分工盖章。两人可分开玩。</small>
    </section>
    <button v-if="!shift.active && !page" type="button" class="town-cta" @click="$emit('prepare', recipe.dish)">
      选{{ menu[recipe.dish].name }}
    </button>
    <button v-else type="button" class="town-cta" @click="$emit('back')">{{ shift.active ? '接着换班' : '再来一班' }}</button>
  </section>
</template>

<style scoped>
.book-rack {
  position: relative; isolation: isolate; min-width: 0; display: grid; place-items: center;
  padding: clamp(12px, 2vw, 24px); background: #794520 var(--art-town-shift) center / cover;
}
.book-rack::before { content: ""; position: absolute; inset: 0; background: #491d0d45; z-index: -1; }
.pantry {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(6px, 1vw, 13px);
  width: min(100%, 590px);
}
.pantry button {
  color: #603710; background: #fff5da; border-radius: 7px; padding: 8px; border: 1px solid #ae7125;
  display: grid; gap: 4px; justify-items: center; box-shadow: 0 3px 0 #743b1e;
  font: 800 clamp(12px, 1.35vw, 17px)/1.5 var(--town-title); min-width: 0;
}
.pantry .empty { color: #fff7df; background: #452617ec; border-color: #e9b979; }
.empty .sample { opacity: .65; filter: sepia(.8); }
.pantry button[aria-pressed=true] { outline: 3px solid #ffe594; outline-offset: 1px; background: #145745; color: #fff8e0; }
.pantry button:focus-visible { box-shadow: inset 0 0 0 3px #faab38; }
.sample { position: relative; width: 100%; max-width: 126px; aspect-ratio: 1.35; }
.sample img { width: 75%; height: 98%; position: absolute; left: 0; top: 0; object-fit: contain; }
.sample :deep(.harvest-plate) { position: absolute; right: 0; width: 50%; bottom: 0; }
.description, .badges { display: grid; gap: 10px; }
.description h2 { color: var(--town-amber); }
.description p { min-height: 3.2em; }
.badges { padding-top: 14px; border-top: 1px dashed var(--town-line); }
.seals { display: grid; gap: 6px; grid-template-columns: auto repeat(3, minmax(0, 1fr)); align-items: center; font-size: 13px; }
.seals span {
  color: var(--town-muted); padding: 3px 0; display: flex; gap: 3px; justify-content: center; align-items: center;
  border: 1px dashed var(--town-line); border-radius: 4px;
}
.seals .ink { color: var(--town-danger); border: 3px double; font-weight: 700; padding-block: 1px; }
.ink svg { width: 14px; height: 14px; }
@media (max-width: 880px) {
  .pantry { max-width: 440px; }
  .pantry button { padding: 3px; gap: 0; }
  .sample { max-width: 82px; }
}
@media (max-width: 520px) {
  .description, .badges { gap: 6px; }
  .description p { min-height: 0; }
  .badges { padding-top: 9px; }
}
</style>
