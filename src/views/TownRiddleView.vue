<script setup lang="ts">
import { townBackdrops } from '@/components/town/backdrops'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePageSeo } from '@/composables/usePageSeo'
import type { Curio } from '@/api/town-catalog'
import CurioTray from '@/components/town/exhibit/CurioTray.vue'
import WinterStage from '@/components/town/exhibit/WinterStage.vue'
import RiddleClues from '@/components/town/exhibit/RiddleClues.vue'
import { curios, frames, readCode, riddleCode, type Puzzle } from '@/components/town/exhibit/riddle'
import '@/components/town/scene.css'
import '@/components/town/exhibit/exhibit.css'

usePageSeo(() => ({ title: '小镇留题 · 摸鱼小镇', path: '/town/riddle', robots: 'noindex' }))
const route = useRoute()
const router = useRouter()
const title = ref<HTMLElement>()
const field = ref<HTMLInputElement>()
const input = ref('')
const invalid = ref('')
const puzzle = ref<Puzzle>()
const answer = ref<Curio[]>([])
const hints = ref(false)
const feedback = ref('')
const solved = ref(false)
const result = computed(() => answer.value.map(id => curios[id].name).join(' → '))
const scene = computed(() => puzzle.value?.cover ?? 'snow')
const sample = riddleCode({ cover: 'snow', question: ['basket', 'mail', 'boat'] })

function reset() {
  answer.value = []
  hints.value = solved.value = false
  feedback.value = ''
}
function open(hash: string) {
  reset()
  const code = hash.slice(1)
  puzzle.value = readCode(code)
  input.value = ''
  invalid.value = code && !puzzle.value ? '题码不对，请核对题卡上的四位数字。' : ''
}
async function change(code: string) {
  const next = readCode(code)
  if (!next) {
    invalid.value = '题码不对，请核对题卡上的四位数字。'
    field.value?.focus()
    return
  }
  await router.replace({ path: '/town/riddle', hash: '#' + riddleCode(next) })
}
function check() {
  if (solved.value || !puzzle.value || answer.value.length !== 3) return
  const solution = puzzle.value.question
  const correct = answer.value.filter((id, i) => solution[i] === id).length
  if (correct === 3) {
    solved.value = true
    void focusTitle()
    return
  }
  feedback.value = answer.value.every(id => solution.includes(id))
    ? '三件都找对了，再对照左右位置排一下。'
    : '有' + correct + '件摆在了正确的位置。再看看线索，也可以打开提示。'
}
async function focusTitle() {
  await nextTick()
  const el = title.value
  if (!el) return
  el.focus({ preventScroll: true })
  if (el.getBoundingClientRect().top < 64) el.scrollIntoView({ block: 'start' })
}

// 题码只存在地址片段中。服务端和水合首帧都显示输入框，不读账号、展册或答题历史。
onMounted(() => open(route.hash))
watch(() => route.hash, hash => {
  open(hash)
  if (hash) void focusTitle()
  else void nextTick(() => field.value?.focus())
})
watch(answer, () => { feedback.value = '' })
</script>

<template>
  <section class="town-play riddle-page" :style="townBackdrops">
    <nav class="town-path" aria-label="小镇留题导航">
      <RouterLink to="/games">游戏大厅</RouterLink>
      <RouterLink to="/town?page=exhibit">我也去办展</RouterLink>
    </nav>
    <section class="town-board winter-exhibit" aria-label="小镇留题">
      <WinterStage title="小镇留题" :caption="puzzle ? frames[scene].name : '三年小展'"
        :cover="scene" :items="puzzle ? answer : undefined" :solved="solved" />
      <div class="town-book winter-book">
        <template v-if="puzzle">
          <div class="town-row">
            <p class="town-kicker">题码 · {{ riddleCode(puzzle) }}</p>
            <button type="button" class="winter-text" @click="router.replace('/town/riddle')">换个题码</button>
          </div>
          <h2 ref="title" tabindex="-1">{{ solved ? '三件都摆对了' : frames[scene].subject }}</h2>
          <template v-if="solved">
            <p>小店重新亮起了灯。三件小物排成了出题人记忆里的样子。</p>
            <p class="winter-sequence">{{ result }}</p>
            <button type="button" class="town-cta" @click="reset(); focusTitle()">再玩一次</button>
            <RouterLink class="town-secondary" to="/town?page=exhibit">去三年小展留题</RouterLink>
          </template>
          <template v-else>
            <p class="town-small">{{ frames[scene].note }}</p>
            <RiddleClues :puzzle="puzzle" :hints="hints" />
            <CurioTray v-model="answer" />
            <p v-if="feedback" class="winter-error" role="status">{{ feedback }}</p>
            <button type="button" class="town-cta" :disabled="answer.length !== 3" @click="check">核对摆法</button>
            <button type="button" class="winter-text" :aria-pressed="hints" @click="hints = !hints">
              {{ hints ? '收起提示' : '再给点提示' }}
            </button>
          </template>
        </template>
        <form v-else class="riddle-entry" @submit.prevent="change(input)">
          <p class="town-kicker">小镇留题 · 无需登录</p>
          <h2><label for="riddle-code">输入题码</label></h2>
          <p>有人给你留了一道题。照着题卡上的线索，找出三件小物，摆回窗前。</p>
          <input id="riddle-code" ref="field" v-model="input" type="text" inputmode="text"
            placeholder="如 XZ-0017 或 0017" maxlength="32" autocapitalize="characters" autocomplete="off" spellcheck="false"
            :aria-invalid="!!invalid" aria-describedby="riddle-feedback" @input="invalid = ''">
          <p id="riddle-feedback" class="winter-error" role="alert">{{ invalid }}</p>
          <button type="submit" class="town-cta" :disabled="!input.trim()">打开题卡</button>
          <button type="button" class="winter-text" @click="change(sample)">没有题码？先试一道</button>
        </form>
      </div>
    </section>
  </section>
</template>
