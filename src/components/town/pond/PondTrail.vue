<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { canJoin, trailRoutes, trailStories, type TrailPage, type TrailRoute, type TrailStory } from '@/api/v3-town-trail'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import { day } from './pond'
import { pageKey, places, routes, scenes } from './trail'
import TrailMap from './TrailMap.vue'
import TrailCompanion from './TrailCompanion.vue'

const props = defineProps<{ paused: boolean }>()
defineEmits<{ back: []; home: [] }>()
const game = useTownPond()
const trail = computed(() => game.state?.trail)
const pet = computed(() => trail.value?.pet)
const run = computed(() => trail.value?.active)
const pages = computed(() => trail.value?.pages ?? [])
const done = computed(() => new Set(pages.value.map(p => p.story)))
const next = computed(() => trailStories.find(story => !done.value.has(story)))
const chosen = ref<TrailStory>()
const route = ref<TrailRoute>('track')
const history = ref(false)
const reading = ref('')
const memory = computed(() => pages.value.find(p => pageKey(p) === reading.value))
const story = computed(() => run.value?.story ?? memory.value?.story ?? chosen.value ?? next.value ?? 'basket')
const scene = computed(() => scenes[story.value])
const branch = computed(() => run.value?.route ?? memory.value?.route ?? route.value)
const skill = computed(() => routes[branch.value])
const eligible = computed(() => canJoin(pet.value ?? null, route.value))
const footprints = computed(() => {
  const steps = run.value?.steps ?? memory.value?.steps ?? []
  return [0, 1, 2].map(i => {
    const spot = steps[i]
    return spot && places[spot].name
  })
})
const map = ref<HTMLElement>()
const book = ref<HTMLElement>()

async function focus(where: 'map' | 'book') {
  await nextTick()
  const element = where === 'map' ? map.value : book.value
  if (!element || props.paused) return
  element.scrollTop = 0
  element.focus({ preventScroll: true })
  // 短屏上选路和线索可能分处两屏。优先露出线索或手记标题，能看全时不挪动页面。
  const fits = element.clientHeight + parseFloat(getComputedStyle(element).scrollMarginTop) <= window.innerHeight
  element.scrollIntoView({ block: fits ? 'nearest' : where === 'map' ? 'end' : 'start' })
}

function showHistory(open: boolean) {
  history.value = open
  void focus('book')
}

function choose(key: TrailStory, to: 'book' | 'map' = 'book') {
  if (run.value) return
  chosen.value = key
  reading.value = ''
  history.value = false
  route.value = pages.value.some(p => p.story === key && p.route === 'track')
    && !pages.value.some(p => p.story === key && p.route === 'ask') ? 'ask' : 'track'
  void focus(to)
}

function tryOtherPath() {
  const other = branch.value === 'track' ? 'ask' : 'track'
  choose(story.value)
  route.value = other
}

function read(page: TrailPage) {
  reading.value = pageKey(page)
  history.value = false
  void focus('book')
}

function depart(together: boolean) {
  if (game.blocked || run.value || (together && !eligible.value)) return
  return game.submit('trail-start', { story: story.value, route: route.value, petId: together ? pet.value!.id : '' })
}

function leave() {
  return game.submit('trail-leave', {}, {
    title: '重新选路', message: '这趟没走完的脚印会清掉，已经收下的回忆都会保留。只想歇一会儿，可以直接回渡口。',
  })
}

// 原键核对、刷新和正常落脚都只观察服务器重读的结果。收起当前行程不会误打开旧结尾。
watch(trail, (value, previous) => {
  if (!value) {
    chosen.value = undefined
    reading.value = ''
    history.value = false
    route.value = 'track'
    return
  }
  if (value.active) {
    reading.value = ''
    history.value = false
    if (previous && (!previous.active || (previous.active.petId && !value.active.petId))) void focus('map')
  } else if (previous?.active) {
    const last = value.pages.at(-1)
    const before = previous.pages.at(-1)
    if (last && (!before || pageKey(last) !== pageKey(before) || last.at !== before.at)) read(last)
    else choose(previous.active.story)
  }
})

watch(() => game.error, error => {
  if (error) void focus('book')
})
</script>

<template>
  <div v-if="trail" class="town-board trail-board" :aria-busy="game.loading || game.busy">
    <section ref="map" class="trail-stage" tabindex="-1" aria-label="荷塘小路地图"
      :aria-description="memory ? undefined : '左右方向键切换，回车确认'">
      <TrailMap :trail="trail" :story="story" :memory="memory" :blocked="game.blocked" :paused="paused"
        @choose="choose" @step="game.submit('trail-step', { spot: $event })" />
    </section>
    <aside ref="book" class="town-book trail-book" aria-label="荷塘小路手记" tabindex="-1">
      <div class="town-row trail-top">
        <button type="button" :disabled="game.confirming" @click="$emit('back')"><PetIcon name="chevron" />渡口</button>
        <h1>荷塘小路</h1>
        <button type="button" :disabled="game.confirming" @click="$emit('home')"><PetIcon name="home" />小院</button>
      </div>
      <GameStatus :game="game" class="trail-status" />

      <template v-if="history">
        <div class="town-row">
          <h2>小路回忆</h2>
          <button type="button" class="town-link" @click="showHistory(false)">收起回忆</button>
        </div>
        <div v-for="key in trailStories" v-show="done.has(key)" :key="key" class="town-col history-group">
          <h3>{{ scenes[key].title }}</h3>
          <button v-for="page in pages.filter(p => p.story === key)" :key="pageKey(page)"
            type="button" class="town-row history-entry" @click="read(page)">
            <PetIcon :name="page.petName ? 'pet' : 'outing'" />
            <span>{{ routes[page.route].name }} · {{ page.petName || '步行' }}</span>
            <PetIcon name="chevron" />
          </button>
        </div>
      </template>

      <template v-else>
        <div class="town-col trail-heading">
          <div class="town-row">
            <span class="town-kicker">第{{ ['一', '二', '三'][trailStories.indexOf(story)] }}段　·　{{ scene.time }}</span>
            <button v-if="!run && pages.length" type="button" class="town-label" @click="showHistory(true)">
              <PetIcon name="course" />回忆 {{ pages.length }}
            </button>
            <small v-else-if="!run">走完解锁下一段</small>
          </div>
          <h2>{{ scene.title }}</h2>
          <p v-if="!memory">{{ scene.intro }}</p>
        </div>
        <div v-if="run || memory" class="town-col town-line">
          <div class="town-row">
            <strong class="town-label"><PetIcon :name="skill.icon" />{{ skill.name }}</strong>
            <small v-if="memory">{{ day(memory.at) }} · 已走完</small>
            <small v-else-if="run">{{ run.steps.length }} / 3 站</small>
          </div>
          <ol class="footprints" aria-label="走过的地方">
            <li v-for="(place, index) in footprints" :key="index" :class="{ found: place }">
              <b>{{ index + 1 }}</b>
              <span>{{ place || '待寻找' }}</span>
            </li>
          </ol>
        </div>
        <template v-if="run">
          <div class="town-col town-line">
            <strong>{{ run.petId ? run.clue ? '和' + pet?.name + '同行' : '伙伴暂时不在' : '一个人步行' }}</strong>
            <p v-if="!run.clue">可以先去<RouterLink class="town-link" to="/pets?from=town#pet-activities">家园查看伙伴</RouterLink>，也可以改为步行。</p>
            <p v-else-if="run.petId">{{ skill.skill }}本领能带你去另一处地方。中途改为步行，这趟会记作步行。</p>
            <p v-else>点地图上的地名试试。走错了会有提示，随时离开都能接着走。</p>
            <button v-if="run.petId" type="button" class="town-secondary" :disabled="game.blocked" @click="game.submit('trail-walk')">
              改为步行
            </button>
          </div>
          <div class="town-row trail-foot">
            <button type="button" class="town-link" :disabled="game.blocked" @click="leave">重新选路</button>
            <button type="button" class="town-secondary" :disabled="game.confirming" @click="$emit('back')">回渡口歇歇</button>
          </div>
        </template>
        <template v-else-if="memory">
          <div class="town-col ending">
            <p>{{ scene[branch].ending }}</p>
            <p v-if="memory.petName"><strong>和{{ memory.petName }}的回忆</strong>{{ scene[branch].withPet }}</p>
          </div>
          <div class="town-col trail-foot">
            <button v-if="next" type="button" class="town-cta" @click="choose(next)">去下一段 · {{ scenes[next].title }}</button>
            <button type="button" class="town-secondary" @click="tryOtherPath">
              换条路走
            </button>
            <button type="button" class="town-link" @click="choose(story, 'map')">重选故事</button>
          </div>
        </template>
        <template v-else>
          <div class="town-col town-line">
            <strong>选一条路</strong>
            <div class="paths">
              <button v-for="key in trailRoutes" :key="key" type="button" :aria-pressed="route === key"
                :disabled="game.blocked" @click="route = key">
                <PetIcon :name="routes[key].icon" />{{ routes[key].name }}
                <small>{{ scene[key].task }}</small>
                <small v-if="pages.some(p => p.story === story && p.route === key)" class="collected">已走过</small>
              </button>
            </div>
          </div>
          <div class="town-col trail-foot">
            <div v-if="pet" class="partner-line">
              <TrailCompanion :pet="pet" action="idle" />
              <div>
                <strong>{{ pet.name }}{{ pet.busy ? ' · 正忙' : '' }}</strong>
                <small v-if="pet.busy">伙伴正在忙，可以先步行。<RouterLink class="town-link" to="/pets?from=town#pet-activities">去家园看看</RouterLink></small>
                <small v-else-if="!eligible">需要{{ skill.skill }}本领。学完{{ skill.course }}并领取，就能同行。<RouterLink class="town-link" :to="'/pets?from=town' + skill.school">去家园上课</RouterLink></small>
                <small v-else>学过{{ skill.skill }}，能找到不同的线索。同行不占活动位，也不消耗口粮。</small>
              </div>
            </div>
            <button type="button" class="town-cta" :disabled="game.blocked" @click="depart(false)">步行出发</button>
            <button v-if="pet" type="button" class="town-secondary together" :disabled="game.blocked || !eligible"
              @click="depart(true)">
              <PetIcon :name="eligible ? 'pet' : 'lock'" />带{{ pet.name }}同行 · {{ skill.skill }}
            </button>
            <small v-if="!pet">自己也能走完所有故事。<RouterLink class="town-link" to="/pets?from=town">去家园领养伙伴</RouterLink>，学会{{ skill.skill }}后还能发现不同的线索。</small>
          </div>
        </template>
      </template>
    </aside>
  </div>
  <div v-else class="town-col town-empty">
    <GameStatus :game="game" />
    <p v-if="!game.error && !game.pending" role="status">{{ game.state ? '这个版本还没开放荷塘小路。' : '正在展开小路地图…' }}</p>
    <button type="button" class="town-secondary" @click="$emit('back')">回渡口</button>
  </div>
</template>

<style scoped>
.town-home .trail-board.town-board {
  grid-template-areas: "map book";
  grid-template-rows: auto;
}
.trail-stage {
  grid-area: map; min-width: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto;
  background: #143e39; outline: none; scroll-margin-top: calc(var(--fp-nav-h, 64px) + 12px);
}
.trail-book { grid-area: book; container-type: inline-size; }
.trail-book p { color: var(--town-muted); line-height: 1.85; }
.trail-top { color: var(--town-green); border-bottom: 1px solid var(--town-line); padding-bottom: 10px; }
.trail-top button { min-height: 44px; display: flex; align-items: center; gap: 4px; font-weight: 600; }
.trail-top button:first-child svg { rotate: 180deg; }
.trail-heading { gap: 6px; }
.trail-heading .town-row { min-height: 36px; }
.trail-heading button, .trail-book .town-link, .trail-book .town-secondary { min-height: 44px; }
.trail-book a.town-link { display: inline-flex; align-items: center; }
.trail-foot { margin-top: auto; }
.paths {
  display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px;
}
.paths button {
  display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 5px;
  padding: 14px 4px; border: 1px solid var(--town-line); border-radius: 11px; background: var(--town-plain);
  font-weight: bold;
}
.paths button[aria-pressed=true] {
  background: var(--town-tint); border-color: currentColor; color: var(--town-green); box-shadow: inset 0 0 0 1px;
}
.paths small { display: block; flex-basis: 100%; font-weight: 400; font-size: 12px; }
.paths button[aria-pressed=true] small { color: inherit; }
.paths button:hover:enabled { border-color: var(--town-green); }
.trail-status.town-notice { display: none; }
.paths small.collected { font-size: 11px; font-weight: 700; color: var(--town-green); }
.partner-line { display: flex; align-items: center; gap: 12px; margin-block: 4px 8px; }
.partner-line .pet-animation { width: 62px; }
.partner-line small { display: block; }
.together { overflow-wrap: anywhere; }
.trail-book .together:disabled { opacity: 1; color: var(--town-muted); background: transparent; }
.footprints {
  display: flex; list-style: none; padding: 0; margin: 6px 0 0; justify-content: space-around; color: var(--town-muted);
}
.footprints li { flex: 1; position: relative; display: grid; justify-items: center; gap: 5px; font-size: 13px; }
.footprints li + li::before {
  content: ""; position: absolute; height: 0; border-top: 2px dotted var(--town-line);
  width: calc(100% - 40px); right: calc(50% + 20px); top: 14px;
}
.footprints li.found { color: var(--town-green); font-weight: 700; }
.footprints li.found::before { border-color: currentColor; }
.footprints b {
  display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid var(--town-line); border-radius: 50%;
}
.footprints .found b { color: #ffefcc; border-color: #195b48; background: #195b48; }
.ending strong { color: var(--town-green); display: block; }
.ending p:first-child { color: var(--town-ink); font-size: 15px; }
.history-group { gap: 0; }
.history-group h3 { margin-bottom: 6px; }
.history-entry { min-height: 44px; justify-content: start; color: var(--town-green); border-top: 1px dashed var(--town-line); }
.history-entry span { text-align: left; }
.history-entry svg:last-child { margin-left: auto; }
.history-entry:hover { background: var(--town-tint); }
@media (min-width: 941px) {
  .trail-book {
    min-height: clamp(567px, min(51vw, 100svh - var(--fp-nav-h, 64px) - 26px), 720px);
    max-height: max(740px, 76vh);
    overflow-y: auto;
  }
}
@media (min-width: 941px) and (max-width: 1150px) {
  .trail-book { gap: 12px; }
  .trail-book .partner-line { margin-block: 0; }
  .trail-heading { gap: 4px; }
}
@media (max-width: 940px) {
  .town-home .trail-board.town-board {
    grid-template-areas:
      "map"
      "book";
    grid-template-rows: auto auto;
  }
  .trail-book { border-top: none; gap: 12px; }
  .trail-top { padding-bottom: 5px; }
}
@container (max-width: 292px) {
  .paths button { gap: 3px; padding: 10px 3px; }
  .trail-top h1 { font-size: 18px; }
  .trail-top button { font-size: 13px; }
}
</style>
