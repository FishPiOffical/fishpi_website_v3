<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { Farm } from '@/api/v3-farm'
import type { SeedCounts } from '@/api/v3-farm-mix'
import { getFarmChallenges, goals, type ChallengePage, type FarmPuzzles, type PuzzleGoal } from '@/api/v3-farm-puzzles'
import { useFarmStore } from '@/stores/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '@/components/town/GameStatus.vue'
import PondArt from '@/components/town/pond/PondArt.vue'
import FarmArt from './FarmArt.vue'
import TrialArt from './TrialArt.vue'
import PuzzleRound from './PuzzleRound.vue'
import { describe } from './mix'
import { heirlooms } from './trial'
import { draftTask, objectives } from './puzzle'
import './puzzle.css'

const props = defineProps<{ farm: Farm; puzzles: FarmPuzzles }>()
defineEmits<{ back: []; mix: [] }>()
const store = useFarmStore()
const route = useRoute(), router = useRouter()
const modes = [['practice', '街坊练习'], ['mine', '我出题'], ['friends', '好友题']] as const
type Mode = typeof modes[number][0]
const initial = route.query.puzzle
const mode = ref<Mode>(initial === 'mine' || initial === 'friends' ? initial : 'practice')
const book = ref<PuzzleGoal>(goals.find(key => key === initial) ?? 'cost')
const title = ref<HTMLElement>()
const fieldId = useId()
const exercise = computed(() => props.puzzles.practice.find(p => p.goal === book.value)!)
const post = computed(() => props.puzzles.post)
const editing = ref(false)
const creating = computed(() => mode.value === 'mine' && (!post.value || editing.value))
const source = ref(1)
const choice = ref<PuzzleGoal>()
const batch = computed(() => props.puzzles.sources[source.value - 1])
const goal = computed(() => {
  const allowed = batch.value?.goals
  return choice.value && allowed?.includes(choice.value) ? choice.value : allowed?.[0]
})
const peerPage = shallowRef<ChallengePage>()
const page = ref(1), loading = ref(false), failure = ref('')
// 初次进入自动挑第一道。原题消失时清掉旧题号，让玩家明确选择新题。
const issue = ref<string>()
const peer = computed(() => peerPage.value?.items.find(item => item.issue === issue.value))
let sequence = 0
async function readPeers(number = page.value) {
  const current = ++sequence, identity = store.identity
  failure.value = ''
  peerPage.value = undefined
  page.value = number
  loading.value = false
  if (!identity || mode.value !== 'friends' || store.stale) return
  loading.value = true
  try {
    const list = await getFarmChallenges(number, props.farm.crops)
    if (sequence !== current || identity !== store.identity) return
    peerPage.value = list
    if (issue.value === undefined) issue.value = list.items[0]?.issue
    else if (!peer.value) issue.value = ''
  } catch (error) {
    if (sequence === current && identity === store.identity)
      failure.value = error instanceof Error ? error.message : '读取好友题失败'
  } finally {
    if (sequence === current) loading.value = false
  }
}
function turnPage(number: number) {
  issue.value = undefined
  void readPeers(number)
}
watch([mode, () => props.farm, () => store.stale, () => store.identity], () => {
  if (mode.value !== 'friends') issue.value = undefined
  void readPeers()
}, { immediate: true })
onBeforeUnmount(() => { ++sequence })

const task = computed(() => {
  if (mode.value === 'practice') return exercise.value
  if (mode.value === 'friends') return peer.value
  if (!creating.value) return post.value
  if (batch.value && goal.value) return draftTask(props.farm.crops, batch.value.counts, goal.value)
  return null
})
const objective = computed(() => task.value && objectives[task.value.goal])
const roundKey = computed(() => JSON.stringify([mode.value, creating.value, task.value?.goal,
  mode.value === 'friends' ? issue.value : mode.value === 'practice' ? exercise.value.number : source.value,
  task.value?.start, task.value?.answer]))
const reviewing = computed(() => mode.value === 'mine' && !creating.value)
const locked = computed(() => store.busy || store.confirming || !!store.pending)
const available = computed(() => mode.value === 'practice' ? goals : batch.value?.goals ?? [])
const guest = computed(() => objective.value && heirlooms[objective.value.guest].guest)

function locate() {
  const el = title.value
  if (!el) return
  el.focus({ preventScroll: true })
  const top = el.getBoundingClientRect().top
  if (top < parseFloat(getComputedStyle(el).scrollMarginTop) || top > innerHeight * .5)
    el.scrollIntoView({ block: 'start' })
}
onMounted(locate)
watch(() => store.error, message => {
  if (message) title.value?.closest('.puzzle-head')?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
watch(() => props.farm.revision, () => {
  editing.value = false
  source.value = 1
})
watch([mode, book], () => {
  const puzzle = mode.value === 'practice' ? book.value : mode.value
  if (puzzle !== route.query.puzzle)
    void router.replace({ query: { ...route.query, tab: 'challenge', puzzle }, hash: route.hash })
})
function selectGoal(id: PuzzleGoal) {
  if (creating.value) choice.value = id
  else book.value = id
}
async function submit(counts: SeedCounts) {
  if (store.blocked || !task.value || reviewing.value) return
  if (mode.value === 'practice') await store.submit('puzzle-solve', { goal: book.value, counts })
  else if (mode.value === 'friends' && peer.value)
    await store.submit('puzzle-answer', { ownerId: peer.value.ownerId, issue: peer.value.issue, counts })
  else if (creating.value && goal.value) {
    await store.submit('puzzle-create', { source: source.value, goal: goal.value, counts },
      post.value ? { title: '替换私题', message: '仅保留一道自出的题。确认用这份新题替换原来的私题吗？' } : undefined)
  }
}
function share() {
  void store.submit('puzzle-share', {}, { title: '确认挂出',
    message: '互相关注的鱼友能看到你的名字、原种法和目标，可以来答题。你的解法和库存仍保密，随时可以收回。' })
}
async function next() {
  if (await store.submit('puzzle-next', { goal: book.value })) {
    await nextTick()
    locate()
  }
}
</script>

<template>
  <section class="town-board farm-puzzle" aria-label="街坊出题" :aria-busy="store.loading || store.busy">
    <header class="puzzle-head">
      <div class="puzzle-title">
        <button type="button" class="puzzle-back" @click="$emit('back')"><PetIcon name="chevron" />回农场</button>
        <h1 ref="title" tabindex="-1">街坊出题</h1>
        <span>只试排，不耗种子</span>
      </div>
      <div role="group" aria-label="出题与作答" class="puzzle-modes">
        <button v-for="[id, text] in modes" :key="id" type="button" :aria-pressed="mode === id"
          :disabled="locked" @click="mode = id">{{ text }}</button>
      </div>
      <GameStatus :game="store" />
      <RouterLink v-if="store.crossPending" class="town-link" to="/town">请先回小镇核对上次的操作</RouterLink>
    </header>

    <section class="puzzle-brief town-col" aria-label="选择题目">
      <template v-if="mode === 'friends'">
        <div class="town-row">
          <h2>好友挂出的题</h2>
          <button class="puzzle-refresh town-inline" type="button" :disabled="loading || store.blocked"
            @click="readPeers()"><PetIcon name="refresh" />刷新题目</button>
        </div>
        <p v-if="loading" role="status">正在看谁出了题…</p>
        <p v-else-if="failure" role="alert" class="puzzle-failure">{{ failure }}
          <button type="button" class="town-link" @click="readPeers()">重试</button>
        </p>
        <template v-else-if="peerPage">
          <label v-if="peerPage.items.length" :for="fieldId" class="puzzle-select">
            <span>挑一题</span>
            <select :id="fieldId" v-model="issue" :disabled="locked">
              <option v-if="!peer" disabled value="">请重新选择题目</option>
              <option v-for="item in peerPage.items" :key="item.issue" :value="item.issue">
                {{ item.name }} · {{ objectives[item.goal].name }}{{ item.answer ? ' · 已通过' : '' }}
              </option>
            </select>
          </label>
          <div v-if="page > 1 || peerPage.more" class="town-row">
            <button type="button" class="town-secondary" :disabled="locked || page === 1" @click="turnPage(page - 1)">上一页</button>
            <span>第 {{ page }} 页</span>
            <button type="button" class="town-secondary" :disabled="locked || !peerPage.more" @click="turnPage(page + 1)">下一页</button>
          </div>
          <p v-if="issue === ''" role="status">上次的题目已不在本页。{{ peerPage.items.length ? '请重新选择。' : '' }}</p>
          <p v-else-if="!peer" role="status">{{ page === 1 ? '暂时没有互关好友挂出题目。' : '这一页已经没有题了。' }}</p>
          <p v-else class="town-small">达到或超过好友的成绩就能通过。解法只有你能看，保留最近 24 道好友题的最佳解法。</p>
        </template>
        <p v-else-if="store.stale" role="status">好友可能已收回题目或不再互关，请重新读取。</p>
      </template>

      <template v-if="creating">
        <div class="town-row">
          <h2>从收成里挑一题</h2>
          <button v-if="post" type="button" class="town-link" :disabled="locked" @click="editing = false">取消改题</button>
        </div>
        <label v-if="batch" class="puzzle-select" :for="fieldId">
          <span>原种法</span>
          <select :id="fieldId" v-model="source" :disabled="locked">
            <option v-for="(item, i) in puzzles.sources" :key="i" :value="i + 1">{{ describe(farm.crops, item.counts) }}</option>
          </select>
        </label>
        <p v-else-if="puzzles.pending.length">这一批还差 {{ puzzles.pending[0] }} 格收齐。收完六格，就能拿它出题。</p>
        <p v-else>先用混种或渡口备菜，一次种满六格基础作物。分几次收也行，收齐就能出题。</p>
      </template>

      <div v-if="mode === 'practice' || (creating && batch)" class="puzzle-goals" role="group" aria-label="挑战目标">
        <button v-for="id in goals" :key="id" type="button" :disabled="locked || !available.includes(id)"
          :aria-pressed="task?.goal === id" @click="selectGoal(id)">
          <PetIcon :name="objectives[id].icon" />{{ objectives[id].name }}
        </button>
      </div>
      <div v-if="mode === 'practice' && objective" class="puzzle-guest">
        <TrialArt :recipe="objective.guest" kind="guest" />
        <div>
          <div class="town-row"><strong>{{ guest }}</strong>
            <span>{{ exercise.completed ? '已通关 · ' : '' }}第 {{ exercise.number }} / {{ exercise.total }} 题</span></div>
          <p>{{ exercise.answer ? objective.thanks : objective.ask }}</p>
        </div>
      </div>
      <p v-else-if="creating && batch" class="town-small">先自己试出更好的种法。灰色目标没有解，保存后仅自己可见。</p>
      <template v-else-if="reviewing && post">
        <div class="town-row"><h2>我的题目</h2>
          <strong class="town-label"><PetIcon :name="post.shared ? 'care' : 'lock'" />{{ post.shared ? '仅互关好友可答' : '仅自己可见' }}</strong>
        </div>
        <p>{{ post.shared ? '收回后，好友无法再提交这道题。' : '你的解法已经通过。挂出后，互关好友才能看到题面。' }}</p>
      </template>
    </section>

    <PuzzleRound v-if="task" :key="roundKey" :task="task" :crops="farm.crops" :reviewing="reviewing"
      :creating="creating" :hint="mode === 'practice' ? exercise.hint : undefined" :blocked="store.blocked" @submit="submit">
      <template v-if="reviewing && post">
        <button v-if="post.shared" type="button" class="town-cta" :disabled="store.blocked"
          @click="store.submit('puzzle-hide')">收回题目</button>
        <template v-else>
          <button type="button" class="town-cta" :disabled="store.blocked" @click="share">挂给互关好友</button>
          <button type="button" class="town-secondary" :disabled="store.blocked" @click="editing = true">重新出题</button>
        </template>
      </template>
      <button v-if="mode === 'practice' && task.answer" type="button" class="town-cta" :disabled="store.blocked" @click="next">
        {{ exercise.number === exercise.total ? '从第一题再练' : '下一题' }}<PetIcon name="chevron" />
      </button>
    </PuzzleRound>
    <template v-else>
      <div class="puzzle-desk puzzle-empty" aria-hidden="true">
        <FarmArt v-if="creating" name="harvest" /><PondArt v-else name="letter" />
      </div>
      <div class="puzzle-score town-col">
        <template v-if="creating">
          <p class="town-small">例如，小葱、生菜和萝卜各种两格。只记最近收齐的六种种法，渡口留存的种法也可选。</p>
          <button v-if="puzzles.pending.length" type="button" class="town-cta" @click="$emit('back')">回田里看看</button>
          <button v-else-if="farm.mix" type="button" class="town-cta" @click="$emit('mix')">去混种</button>
        </template>
        <button type="button" class="town-secondary" :disabled="locked" @click="mode = 'practice'">去街坊练习</button>
      </div>
    </template>
  </section>
</template>
