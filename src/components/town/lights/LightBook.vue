<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Pond } from '@/api/v3-town-pond'
import type { PondLights } from '@/api/v3-pond-lights'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import AlbumExport from '../album/AlbumExport.vue'
import { chinaDay } from '../album/pages'
import { day, progress } from '../pond/pond'
import { colors, patterns, sameScene, scenes, story, type Choice } from './lights'
import { postcard, skyLimit } from './night'
import LightNight from './LightNight.vue'

const props = defineProps<{ book: PondLights; ferry: Pond['ferry']; paused: boolean }>()
defineEmits<{ choose: [scene: Choice]; back: []; home: [] }>()
const game = useTownPond()
const selected = ref<Choice>()
const cards = computed(() => scenes.map(scene => ({
  ...scene, page: props.book.pages.find(item => sameScene(item, scene)), title: story(scene).title,
})))
const page = computed(() => props.book.pages.find(item => selected.value && sameScene(item, selected.value)) ?? props.book.pages.at(-1))
const memory = computed(() => page.value && story(page.value))
const exporting = ref(false)
watch([() => props.paused, () => game.stale, page], () => { exporting.value = false })
</script>

<template>
  <div class="lantern-view">
    <LightNight :ferry="ferry" :color="page?.color" :pattern="page?.pattern">
      <div v-if="memory" class="night-verse" aria-hidden="true">{{ memory.title }}</div>
    </LightNight>
    <div class="lantern-ledger" role="group" aria-label="全镇共建">
      <div class="town-row">
        <strong>邻里灯会</strong>
        <span>本周 {{ ferry.thisWeek }} 人参与　·　累计 {{ ferry.total }} 次</span>
      </div>
      <progress :max="ferry.goals[2]" :value="ferry.total" aria-label="渡口共建进度" />
      <div class="town-row">
        <span>{{ progress(ferry) }}{{ ferry.thisWeek > skyLimit ? ' · 天灯最多展示 ' + skyLimit + ' 盏' : '' }}</span>
        <span>{{ ferry.contributed ? '本周已参与，' + day(ferry.nextWeek) + '可再参与' : '本周还没参与' }}</span>
      </div>
    </div>
  </div>
  <aside class="lights-sheet lights-book" aria-label="渡口灯册">
    <header class="lights-heading">
      <div class="town-row">
        <span class="lights-kicker"><span>个人收藏　·　</span>{{ book.pages.length }} / 9</span>
        <button class="town-label" type="button" @click="$emit('home')"><PetIcon name="home" />回小院</button>
      </div>
      <h2>我的灯册</h2>
      <p v-if="book.pages.length === scenes.length">九页都收齐了，重玩会更新对应的那一页。</p>
      <p v-else-if="book.active">点亮这一组，再来收集新灯景。</p>
      <p v-else>{{ page ? '选一页看灯景，点空位可去挑灯。' : '选一个喜欢的搭配，去点第一组灯。' }}</p>
    </header>
    <div class="lights-options" role="group" aria-label="九种灯景">
      <button v-for="card in cards" :key="card.pattern + card.color" type="button" :class="{ earned: card.page }"
        :disabled="!card.page && !!book.active" :aria-pressed="!!card.page && card.page === page"
        :aria-label="colors[card.color] + patterns[card.pattern] + '，' + (card.page ? card.title : '未收集')"
        @click="card.page ? selected = card : $emit('choose', card)">
        <span v-if="card.page" class="page-title"><PetIcon name="check" />{{ card.title }}</span>
        <span v-else>{{ colors[card.color] }}{{ patterns[card.pattern] }}</span>
      </button>
    </div>
    <div v-if="page && memory" class="memory" aria-live="polite">
      <div class="town-row">
        <strong>{{ colors[page.color] }} · {{ patterns[page.pattern] }}</strong>
        <small>{{ chinaDay(page.at) }}{{ page.contributed ? ' · 计入共建' : '' }}</small>
      </div>
      <p>{{ memory.text }}</p>
    </div>
    <footer class="town-row">
      <button v-if="page" class="town-secondary" type="button" :disabled="game.blocked" @click="exporting = true">保存灯景</button>
      <button class="town-cta" type="button" @click="$emit('back')">{{ book.active ? '回到灯阵' : page ? '再点一组' : '去点第一盏灯' }}</button>
    </footer>
  </aside>
  <AlbumExport v-if="page && memory && exporting" class="lights-export" :title="memory.title" alt="渡口灯景导出预览"
    :draw="() => postcard(page!, ferry)" :filename="'渡口点灯-' + memory.title + '-' + chinaDay(page.at) + '.png'"
    @close="exporting = false" />
</template>

<style scoped>
.night-verse {
  position: absolute; top: 7%; left: 0; width: 100%; text-align: center;
  color: #fff1c9; font: 900 5.3cqw/1.4 var(--town-title); letter-spacing: .17em; text-shadow: 0 2px 10px #041d35;
}
.page-title { display: inline-flex; align-items: center; justify-content: center; gap: 2px; }
.page-title svg { width: 14px; height: 14px; }
.lights-book .lights-options button {
  min-height: clamp(44px, 4vw, 60px); font-size: 13px; color: var(--town-muted); font-weight: 500; border-style: dashed; background: transparent;
}
.lights-book .lights-options button.earned {
  color: var(--town-green); border-style: solid; background: var(--town-plain); font-weight: 700;
}
.lights-book .lights-options button[aria-pressed=true] { background: var(--town-tint); }
.memory strong { color: var(--town-amber); }
.memory p { margin-top: 5px; line-height: 1.75; }
.lantern-view { min-width: 0; display: flex; flex-direction: column; }
.lantern-view .lights-night { flex: 1 0 auto; }
.lantern-ledger { padding: 12px min(2vw, 26px) 15px; font-size: 13px; background: #102e46; color: #d6eaf6; }
.lantern-ledger strong { font: 800 18px/1.4 var(--town-title); color: #ffe5a9; letter-spacing: .1em; }
.lantern-ledger .town-row { flex-wrap: wrap; gap: 2px 8px; }
.lantern-ledger progress {
  display: block; appearance: none; height: 5px; width: 100%; margin: 10px 0; overflow: hidden; border: 0;
  background: #42617b; border-radius: 4px;
}
.lantern-ledger progress::-webkit-progress-bar { background: #42617b; }
.lantern-ledger progress::-webkit-progress-value { background: #ffd173; }
.lantern-ledger progress::-moz-progress-bar { background: #ffd173; }
@media (max-width: 940px) {
  .lantern-ledger { padding: 9px 18px 11px; font-size: 12px; }
  .lantern-ledger strong { font-size: 16px; }
  .lantern-ledger progress { margin: 7px 0; }
}
@media (max-width: 520px) {
  .lights-kicker span { display: none; }
  .memory p { margin-top: 3px; font-size: 14px; line-height: 1.55; }
}
@media (max-width: 370px) {
  .page-title svg { display: none; }
  .lights-book .lights-options button { font-size: 12px; }
}
footer button { flex: 1; min-height: 45px; }
</style>
