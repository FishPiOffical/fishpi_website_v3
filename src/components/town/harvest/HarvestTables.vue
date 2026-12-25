<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import type { Guest } from '@/api/v3-town-harvest'
import { tableGuests, tableSolution, tableStories, type HarvestTables, type TableStory } from '@/api/v3-harvest-tables'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import { guests } from './menu'
import { courses, dishAt, endings, preferences, previousDish, servedDishes, stories, tableFarmPath } from './tables'
import TableScene from './TableScene.vue'

const props = defineProps<{ state: Town; tables: HarvestTables; now: number; arrival: boolean }>()
const emit = defineEmits<{ back: [] }>()
const game = useTownStore()
const journal = ref<HTMLElement>()
const scene = ref<InstanceType<typeof TableScene>>()
const serveButton = ref<HTMLButtonElement>()
const blocked = computed(() => game.blocked || game.crossPending)
const memories = computed(() => props.tables.memories)
const active = computed(() => props.tables.active)
const unlocked = computed(() => tableStories.find(s => !memories.value.some(m => m.story === s)))
const chosen = ref<TableStory>()
const page = ref<number>()
const memory = computed(() => page.value == null ? undefined : memories.value[page.value])
const seat = computed(() => memory.value || active.value)
const missing = computed(() => tableStories.find(id => memories.value.filter(m => m.story === id).length < 2))
const story = computed(() => seat.value?.story ?? chosen.value ?? unlocked.value ?? missing.value ?? 'swap')
const chapter = computed(() => stories[story.value])
const orders = computed(() => active.value?.orders ?? [])
const turn = computed(() => orders.value[0]?.served.length ? 1 : 0)
const diner = computed(() => orders.value[turn.value])
const draft = ref<number[]>([])
const advice = ref('')
function remaining(plots: number[]) {
  return plots.filter(n => !orders.value[0]?.served.includes(n))
}
const current = computed(() => remaining(diner.value?.courses[draft.value.length] ?? []))
const waiting = computed(() => props.state.farm?.dates.filter(t => t <= props.now).length ?? 0)
const ending = computed(() => {
  const m = memory.value
  if (!m) return ''
  const lines: Partial<Record<Guest, string>> = endings[m.story]
  return lines[m.orders[0]!.guest]
})

function focusBook() {
  void nextTick(() => {
    if (!scene.value?.focusChoice(true)) journal.value?.focus({ preventScroll: true })
  })
}
onMounted(focusBook)
function browse(index?: number) {
  page.value = index
  focusBook()
}
// 轮换凭据、刷新同一张点菜单时保留试排。实际换桌或新一席才清空，身份由外层 key 隔离。
watch(() => JSON.stringify([active.value?.story, orders.value]), () => {
  draft.value = []
  advice.value = ''
  chosen.value = undefined
  focusBook()
})
// 同日重玩可能端出完全相同的两桌菜。记住自己是否在上第二桌，避免把主动结束误当成新纪念。
let finishing = false
watch(() => game.pending, command => {
  if (command) finishing = command.action === 'table-serve' && turn.value === 1
}, { immediate: true, flush: 'sync' })
watch(() => props.tables, (next, before) => {
  const last = next.memories.at(-1)
  if (!next.active && before.active?.orders[0]?.served.length && last?.story === before.active.story
      && last.orders[0]?.guest === before.active.orders[0].guest
      && (finishing || JSON.stringify(last) !== JSON.stringify(before.memories.at(-1)))) browse(next.memories.length - 1)
  finishing = false
})

function names(id: TableStory, separator = '、') {
  return tableGuests[id].map(g => guests[g].name).join(separator)
}
function preference(guest: Guest) {
  const dish = story.value === 'return' && previousDish(memories.value, guest)
  return dish ? '上回先尝了' + dish.name : preferences[guest]
}
function seen(guest: Guest) {
  return memories.value.some(m => m.story === story.value && m.orders[0]?.guest === guest)
}
function canPlay(i: number) {
  return unlocked.value === undefined || i <= tableStories.indexOf(unlocked.value)
}
// 键盘操作时，选完一道后聚焦下一道可选菜。手指点选时保持页面原位。
function focusNext(keyboard: boolean) {
  if (!keyboard) return
  void nextTick(() => {
    if (draft.value.length === 3) serveButton.value?.focus()
    else scene.value?.focusChoice()
  })
}
function pick(plot: number, keyboard = false) {
  if (blocked.value || memory.value || !diner.value) return
  advice.value = ''
  const index = draft.value.indexOf(plot)
  if (index >= 0) {
    draft.value = draft.value.slice(0, index)
    focusNext(keyboard)
    return
  }
  if (!current.value.includes(plot)) return
  const next = [...draft.value, plot]
  if (!tableSolution(orders.value, next)) {
    advice.value = '给' + guests[orders.value[1]!.guest].short + '留着 ' + plot + ' 号田这份吧，否则下一桌配不齐。'
    return
  }
  draft.value = next
  focusNext(keyboard)
}
function hint() {
  const next = tableSolution(orders.value, draft.value)?.[draft.value.length]
  if (next && active.value) advice.value = '试试 ' + next + ' 号田的' + dishAt(active.value, next).name + '，两桌都能配齐。'
}
async function action(name: 'prepare' | 'stop' | 'open' | 'serve', keyboard = false, guest?: Guest) {
  const farm = props.state.farm
  if (!farm || blocked.value || memory.value) return
  const base = { day: props.state.day, farmRevision: farm.revision, story: story.value }
  if (name === 'prepare') return game.submit('table-prepare', base)
  if (name === 'stop') return game.submit('table-stop', base, {
    title: '结束本席', message: '这次的收菜和上菜进度会清空。田里的作物、仓库和已完成的纪念都保留，下次要重新收齐六块田。',
  })
  if (name === 'open') {
    if (guest && await game.submit('table-open', { ...base, guest })) focusNext(keyboard)
    return
  }
  if (!diner.value || draft.value.length !== 3 || !tableSolution(orders.value, draft.value)) return
  const served = await game.submit('table-serve', { ...base, guest: diner.value.guest,
    starter: draft.value[0]!, main: draft.value[1]!, finish: draft.value[2]! })
  if (served && turn.value === 1) focusNext(keyboard)
}
</script>

<template>
  <TableScene ref="scene" :story="story" :seat="seat" :selected="memory ? [] : draft" :choices="current" :blocked="blocked" @pick="pick" />
  <aside ref="journal" class="town-book banquet-book" tabindex="-1" aria-label="换桌手记">
    <nav class="town-row" aria-label="换桌导航">
      <button type="button" class="town-inline" @click="emit('back')">
        <PetIcon name="chevron" />回摊前<span v-if="arrival"> · 有客到</span>
      </button>
      <button v-if="!memory && diner && !turn && !draft.length" type="button" :disabled="blocked"
        @click="action('open', $event.detail === 0, orders[1]!.guest)">换先后</button>
      <button v-if="memory" type="button" class="town-inline" @click="browse()">{{ active ? '继续本席' : '选席面' }}<PetIcon name="chevron" /></button>
      <button v-else type="button" class="town-inline" :disabled="!memories.length" @click="browse(memories.length - 1)">
        <PetIcon name="course" />纪念 {{ memories.length }}/6
      </button>
    </nav>
    <GameStatus :game="game" />
    <RouterLink v-if="game.crossPending" class="town-link" :to="tableFarmPath">去农场核对上次的操作</RouterLink>
    <template v-if="memory && page !== undefined">
      <header>
        <span class="town-kicker">{{ memory.day }} · 夜市手记</span>
        <h2>{{ chapter.title }}</h2>
      </header>
      <p class="letter">{{ ending }}</p>
      <div v-for="order in memory.orders" :key="order.guest" class="recap">
        <div class="town-row"><strong>{{ guests[order.guest].name }}</strong><small>地号 {{ order.served.join(' → ') }}</small></div>
        <p>{{ servedDishes(memory, order.served) }}</p>
      </div>
      <div class="town-row pages">
        <button type="button" :disabled="!page" @click="browse(page - 1)">上一页</button>
        <small>{{ page + 1 }} / {{ memories.length }} · 仅自己可见</small>
        <button type="button" :disabled="page === memories.length - 1" @click="browse(page + 1)">下一页</button>
      </div>
      <button type="button" class="town-cta" @click="browse()">{{ active ? '继续本席' : unlocked ? '去看下一席' : '再选一席' }}</button>
    </template>
    <template v-else-if="!active">
      <header>
        <span class="town-kicker">秋日夜市 · 两桌六味</span>
        <h2>今晚招待谁？</h2>
      </header>
      <p>接单后，亲手收获六块不同的田。每块田做一道菜，两桌客人各尝三道。</p>
      <div class="stories" role="group" aria-label="选择席面">
        <button v-for="(id, i) in tableStories" :key="id" type="button" :disabled="!canPlay(i) || blocked"
          :aria-pressed="id === story" @click="chosen = id">
          <b>{{ stories[id].no }}</b>
          <span><strong>{{ stories[id].title }}</strong><small>{{ names(id) }}</small></span>
          <small v-if="!canPlay(i)">完成上席解锁</small>
          <small v-else-if="unlocked === id">待赴席</small>
          <small v-else>纪念 {{ memories.filter(m => m.story === id).length }}/2</small>
        </button>
      </div>
      <RouterLink v-if="!state.farm" class="town-cta" :to="tableFarmPath">先去开垦农场</RouterLink>
      <button v-else type="button" class="town-cta" :disabled="blocked" @click="action('prepare')">接单备菜 · {{ chapter.title }}</button>
      <small>已种下、还没收的也算。每席都要新收六块，收成照常入仓，招待不扣库存。</small>
    </template>
    <template v-else>
      <template v-if="active.harvest.length < 6">
        <header>
          <div class="town-row"><span class="town-kicker">已接单 · {{ chapter.title }}</span><strong>{{ active.harvest.length }} / 6 块</strong></div>
          <h2>去田里收菜吧</h2>
        </header>
        <p>分几次收都行，同一块田只记第一次。不限品种，六块都种小葱也可以。</p>
        <p v-if="active.harvest.length" class="letter">已记下 {{ active.harvest.map(h => h.plot).join('、') }} 号田，换别的田继续收。</p>
        <p v-else class="letter">待会儿，{{ names(story, '和') }}会来小摊取餐。</p>
        <RouterLink class="town-cta" :to="tableFarmPath">{{ waiting ? '去农场收获' : '去农场看看' }}</RouterLink>
        <small>收齐后回到这里开席。进度会保留，隔天也能继续。</small>
      </template>
      <template v-else-if="!diner">
        <header>
          <span class="town-kicker">六份齐了 · {{ chapter.title }}</span>
          <h2>先请哪一桌？</h2>
        </header>
        <p>{{ story === 'return' ? '老客人先找上次的头道菜。' : '先到的客人先挑菜。' }}端出第一桌前，还能调换顺序。</p>
        <button v-for="guest in tableGuests[story]" :key="guest" type="button" class="town-secondary invite"
          :disabled="blocked" @click="action('open', $event.detail === 0, guest)">
          <span>先请{{ guests[guest].name }}<small>{{ preference(guest) }}</small></span>
          <small>{{ seen(guest) ? '已有纪念' : '尚未留念' }}</small><PetIcon name="chevron" />
        </button>
        <small>{{ chapter.clue }}同一道菜也要看清地号。</small>
      </template>
      <template v-else>
        <header>
          <span class="town-kicker">{{ chapter.title }} · 第{{ turn ? '二' : '一' }}桌</span>
          <h2>招待{{ guests[diner.guest].name }}</h2>
        </header>
        <div class="tickets">
          <section v-for="(order, i) in orders" :key="order.guest" :class="{ serving: i === turn }">
            <div class="town-row">
              <strong>{{ guests[order.guest].name }}</strong>
              <small>{{ order.served.length ? '已上桌' : i === turn ? '正在配菜' : '下一桌' }}</small>
            </div>
            <ol>
              <li v-for="(choice, j) in order.courses" :key="j" :class="{ next: i === turn && draft.length === j }">
                <small>{{ courses[j] }}</small>
                <strong v-if="order.served.length || (i === turn && draft[j])">{{ order.served[j] || draft[j] }} 号</strong>
                <span v-else>{{ remaining(choice).join('或') }}号</span>
              </li>
            </ol>
          </section>
        </div>
        <div class="guidance">
          <p role="status">{{ advice || (draft.length === 3 ? '三道菜配好了，可以上桌。' : courses[draft.length] + '请选 ' + current.join(' 或 ') + ' 号田的菜。') }}</p>
          <div class="town-row">
            <button type="button" class="town-link" :disabled="!draft.length || blocked" aria-label="撤回一道" @click="pick(draft.at(-1)!, $event.detail === 0)">撤回<span>一道</span></button>
            <button v-if="draft.length < 3" type="button" class="town-link" :disabled="blocked" aria-label="给个提示" @click="hint"><span>给个</span>提示</button>
          </div>
        </div>
      </template>
      <div class="finish">
        <button v-if="diner" ref="serveButton" type="button" class="town-cta" :disabled="blocked || draft.length !== 3"
          @click="action('serve', $event.detail === 0)">给{{ guests[diner.guest].name }}上菜</button>
        <button type="button" class="stop" :disabled="blocked" @click="action('stop')">结束本席</button>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.banquet-book { position: relative; gap: 15px; min-height: 0; outline: none; }
.banquet-book nav { border-bottom: 1px solid var(--town-line); color: var(--town-green); font-weight: 700; }
.banquet-book nav svg, .invite svg { width: 16px; height: 16px; }
.banquet-book nav button:first-child svg { rotate: 180deg; }
.banquet-book nav span { font-size: 12px; color: var(--town-amber); }
.banquet-book header { display: grid; gap: 4px; }
.banquet-book header strong { color: var(--town-green); }
.banquet-book button:not(.town-cta) { min-height: 40px; }
.banquet-book button:disabled:not(.town-cta) { color: var(--town-muted); }
.banquet-book :where(p) { line-height: 1.8; }
.stories { container-type: inline-size; display: grid; gap: 9px; }
.stories button, .tickets section {
  padding: 10px 12px; border-radius: 10px; border: 1px solid var(--town-line); background: var(--town-plain);
}
.stories button { display: flex; text-align: left; align-items: center; gap: 12px; }
.stories button:disabled { background: transparent; border-style: dashed; }
.stories button:hover:not(:disabled), .stories button[aria-pressed=true], .tickets .serving {
  border-color: var(--town-green); box-shadow: inset 0 0 0 1px var(--town-green); color: var(--town-green);
}
.stories button[aria-pressed=true] { background: var(--town-tint); }
.stories b { font: 900 22px/1 var(--town-title); }
.stories span { display: grid; }
.stories small { font-size: 12px; text-wrap: balance; }
@container (max-width: 286px) {
  .stories button { gap: 6px; padding: 8px; }
  .stories button > small { white-space: nowrap; }
}
.stories button > small, .invite small { margin-left: auto; }
.banquet-book button.invite { min-height: 58px; font-size: 16px; text-align: left; }
.invite span small { display: block; font-size: 12px; font-weight: 400; }
.invite > small { white-space: nowrap; }
.letter { border-block: 1px dashed var(--town-line); padding-block: 16px; color: var(--town-amber); font: 700 17px/1.8 var(--town-title); }
.finish { display: grid; gap: 8px; justify-items: center; }
.stop { color: var(--town-muted); font-size: 13px; padding: 0 12px; }
.tickets { display: grid; gap: 9px; }
.tickets section { padding-block: 8px; }
.tickets ol { margin: 5px 0 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(3,1fr); gap: 4px; }
.tickets li { display: grid; justify-items: center; padding: 3px; border-radius: 7px; font-variant-numeric: tabular-nums; }
.tickets li.next { background: var(--town-tint); font-weight: 700; }
.tickets li strong { color: var(--town-green); }
.tickets li span { white-space: nowrap; }
.guidance { color: var(--town-green); font-weight: 600; }
.guidance button, .banquet-book .town-link { font-size: 13px; }
.recap p { color: var(--town-muted); }
.pages button { color: var(--town-green); font-weight: 700; }
@media (max-width: 1170px), (max-height: 760px) {
  .banquet-book { padding: 9px 15px 12px; gap: 9px; }
}
@media (max-width: 869px) and (min-height: 501px) {
  .banquet-book { padding: 4px max(14px, (100% - 490px)/2) 10px; gap: 8px; }
  .banquet-book h2 { font-size: 21px; }
  .tickets { gap: 6px; }
  .tickets section { padding: 6px 10px; }
  .tickets ol { margin-top: 1px; }
  .tickets li { padding: 0; }
}
@media (min-width: 550px) and (max-height: 500px) {
  .banquet-book { padding: 2px 12px 5px; gap: 5px; border-left: 1px solid var(--town-line); border-top: 0; }
  .banquet-book h2 { font-size: 19px; }
  .banquet-book .town-kicker { display: none; }
  .tickets section, .stories button { padding: 4px 8px; }
  .tickets { gap: 5px; }
  .tickets li { padding: 0; }
  .tickets ol { margin: 0; }
  .tickets li small { font-size: 11px; }
}
/* 手指在桌上点菜时，两桌的要求和撤回答案应留在同一屏。 */
@media (max-width: 549px) and (max-height: 760px), (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .banquet-book:has(.tickets) { padding: 0 10px 6px; gap: 4px; }
  .banquet-book:has(.tickets) header, .banquet-book nav span, .guidance button span { display: none; }
  .banquet-book nav { gap: 5px; font-size: 13px; }
  .banquet-book .town-inline { gap: 3px; }
  .tickets { gap: 4px; }
  .tickets section { display: grid; grid-template-columns: 54px minmax(0,1fr); padding: 4px 5px; gap: 2px; font-size: 12px; }
  .tickets .town-row { display: grid; align-content: center; gap: 0; text-align: center; }
  .tickets ol { margin: 0; gap: 2px; }
  .tickets li { padding: 0; }
  .tickets small { font-size: 11px; }
  .tickets .serving .town-row small { color: var(--town-green); }
  .guidance { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 6px; font-size: 12px; }
  .guidance p { line-height: 1.45; }
  .guidance button { min-width: 40px; }
  .guidance .town-row { gap: 3px; }
  .finish:has(.town-cta) { grid-template-columns: minmax(0,1fr) auto; }
  .finish .stop { padding: 0 4px; }
  .finish .town-cta { min-height: 40px; padding-block: 5px; font-size: 14px; }
}
@media (max-width: 549px) {
  .banquet-book { padding-inline: 19px 12px; }
  .banquet-book:has(.tickets) { padding-left: 19px; }
}
@media (max-height: 340px) and (min-width: 550px) {
  .banquet-book:has(.tickets) { gap: 2px; }
  .tickets section { padding-block: 2px; }
}
</style>
