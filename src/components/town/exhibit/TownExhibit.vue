<script setup lang="ts">
import { imageThumbnail } from '@/utils/avatar'
import { computed, nextTick, ref, watch } from 'vue'
import { exhibitCovers, type Curio, type ExhibitCover } from '@/api/town-catalog'
import type { Town } from '@/api/v3-town'
import { farmPieces, pondPieces, type Exhibit, type Memory, type Piece } from '@/api/v3-town-exhibit'
import { useTownStore } from '@/stores/town'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import AlbumExport from '../album/AlbumExport.vue'
import { chinaDay, pic } from '../album/pages'
import { ornamentStyle } from './art'
import { arrangement, frames, type Puzzle } from './riddle'
import { labelFor, signFor, story } from './story'
import { drawEdition } from './print'
import CurioTray from './CurioTray.vue'
import RevisitShop from './RevisitShop.vue'
import RiddleClues from './RiddleClues.vue'
import ShareCard from './ShareCard.vue'
import WinterStage from './WinterStage.vue'
import './exhibit.css'

const props = defineProps<{ state: Town; exhibit: Exhibit; paused: boolean }>()
defineEmits<{ open: [page: 'home' | 'walk' | 'album'] }>()
const game = useTownStore()
const pond = useTownPond()
const active = computed(() => props.exhibit.active)
const saved = computed(() => props.exhibit.edition)
const root = ref<HTMLElement>()
const heading = ref<HTMLElement>()
const browsing = ref(false)
const lookingBack = ref(false)
const sharing = ref(false)
const printing = ref(false)
const announced = ref('')
const held = computed(() => props.paused || game.blocked)
const cover = ref<ExhibitCover>('snow')
const items = ref<Curio[]>([])
const stage = computed(() => {
  if (saved.value && sharing.value) return 'share'
  if (saved.value && (lookingBack.value || (!active.value && !browsing.value))) return 'saved'
  if (active.value) return active.value.revisited ? 'create' : 'visit'
  return 'pick'
})
const headings = { pick: '挑一件回忆', visit: '重访老店', create: '给新人留题', saved: '我的三年小展', share: '分享匿名题卡' }
const captions = { pick: '第一步 · 选展品', visit: '第二步 · 理顺序', create: '第三步 · 出题', saved: '已经定稿 · 仅自己可见', share: '题卡预览' }
const collecting = computed(() => stage.value === 'pick')
const viewing = computed(() => stage.value === 'saved' || stage.value === 'share')
const readingPond = computed(() => pond.loading || pond.busy || pond.pending || pond.error)
const choices = computed(() => {
  const all: Memory[] = [...props.exhibit.choices]
  for (const piece of pondPieces) {
    const page = pond.state?.[piece]?.pages.at(-1)
    if (page) all.push({ piece, stop: 'pond', day: chinaDay(page.at) })
  }
  return all
})
const selected = ref<Piece>()
const picked = computed(() => choices.value.find(m => m.piece === selected.value) ?? choices.value[0])
const pageSize = 6
const page = computed(() => picked.value ? Math.floor(choices.value.indexOf(picked.value) / pageSize) : 0)
const pageCount = computed(() => Math.ceil(choices.value.length / pageSize))
const visible = computed(() => choices.value.slice(page.value * pageSize, (page.value + 1) * pageSize))
const fromFarm = computed(() => farmPieces.some(p => p === picked.value?.piece))
const fromPond = computed(() => pondPieces.some(p => p === picked.value?.piece))
const unavailable = computed(() => held.value || !picked.value || (fromPond.value && pond.blocked)
  || (fromFarm.value && (game.crossPending || !props.state.farm)))
const shown = computed(() => sharing.value ? undefined : collecting.value ? picked.value
  : viewing.value ? saved.value ?? undefined : active.value ?? undefined)
const scene = computed(() => viewing.value && saved.value ? saved.value.cover : cover.value)
const puzzle = computed<Puzzle | undefined>(() => {
  // 新建纯题面，分享窗口不接收个人展品、日期、账号或版次。
  const question = viewing.value ? saved.value?.question : arrangement(items.value)
  return question && { cover: scene.value, question }
})
const shelf = computed(() => sharing.value ? [] : viewing.value ? saved.value?.question
  : stage.value === 'create' ? items.value : undefined)
const sameEdition = computed(() => {
  const old = saved.value, next = active.value
  return old && next && old.piece === next.piece && old.stop === next.stop && old.day === next.day
    && old.cover === cover.value && old.question.join() === items.value.join()
})
function choose() {
  if (!collecting.value || unavailable.value || !picked.value) return
  const version: Record<string, number> = fromFarm.value ? { farmRevision: props.state.farm!.revision }
    : fromPond.value ? { pondRevision: pond.state!.revision } : {}
  void game.submit('exhibit-start', { piece: picked.value.piece, ...version })
}
function revisit(steps: readonly [string, string, string]) {
  if (stage.value === 'visit' && !held.value) void game.submit('exhibit-revisit', { steps })
}
function bind() {
  if (stage.value !== 'create' || held.value || !puzzle.value) return
  void game.submit('exhibit-bind', { ...puzzle.value }, saved.value && !sameEdition.value ? {
    title: '替换上一版小展', message: '账号保留一版小展。想留住原版，可以先返回查看并导出。已分享的题码和冬日画册不受影响。',
  } : undefined)
}
function cancel() {
  if (held.value || !active.value) return
  void game.submit('exhibit-cancel', {}, {
    title: '放弃这次草稿', message: '这次挑的展品和重访进度会清除。已定稿的小展、原来的回忆都保留。',
  })
}
function browse() {
  selected.value = saved.value?.piece
  lookingBack.value = false
  browsing.value = true
}
function resume() {
  browsing.value = lookingBack.value = sharing.value = false
}

// 同一份草稿刷新时保留未定稿的摆法。新草稿或归档后只认服务端重读的结果。
watch(() => props.state.revision, () => {
  resume()
  announced.value = game.notice
  printing.value = false
  items.value = []
  cover.value = saved.value?.cover ?? 'snow'
}, { immediate: true })
watch(() => props.paused, paused => {
  if (paused) { printing.value = false; sharing.value = false }
})
watch([collecting, () => props.paused, () => game.loading], ([picking, paused, loading]) => {
  if (!picking) { pond.leave(); return }
  // 从池塘切来时上一笔操作可能还在途中。先恢复读取，写完后由池塘再核对一次。
  if (!paused && !loading && !game.stale && !pond.loading) void pond.enter()
}, { immediate: true })
watch(stage, async () => {
  await nextTick()
  if (props.paused) return
  heading.value?.focus({ preventScroll: true })
  root.value?.scrollIntoView({ block: matchMedia('(max-width: 940px)').matches ? 'start' : 'nearest' })
})
watch(() => game.error, error => {
  if (error && !props.paused) root.value?.querySelector('.town-issue')?.scrollIntoView({ block: 'center' })
}, { flush: 'post' })
</script>

<template>
  <section ref="root" class="town-board winter-exhibit" :data-stage="stage"
    :class="{ announced: game.busy || announced === game.notice }" aria-label="三年小展">
    <WinterStage :cover="scene" :memory="shown" :items="shelf"
      :title="sharing ? '小镇留题' : '三年小展'" :caption="sharing ? frames[scene].name : '第三年 · 冬'" />
    <div class="town-book winter-book" :aria-busy="game.busy || game.loading">
      <nav class="winter-nav" aria-label="展厅">
        <button type="button" @click="$emit('open', 'home')"><PetIcon name="home" />回小院</button>
        <button v-if="state.album !== undefined" type="button" @click="$emit('open', 'album')">冬日画册</button>
        <RouterLink to="/town/riddle">输入题码<PetIcon name="chevron" /></RouterLink>
      </nav>
      <GameStatus :game="game" />
      <header>
        <p class="town-kicker">{{ captions[stage] }}</p>
        <h2 ref="heading" tabindex="-1">{{ headings[stage] }}</h2>
      </header>
      <template v-if="collecting">
        <GameStatus :game="pond" />
        <template v-if="picked">
          <p>从自己的故事里选一件，在老店重走一遍，再给新人留道小谜题。</p>
          <div class="winter-choices" role="group" aria-label="我的回忆">
            <button v-for="entry in visible" :key="entry.piece" type="button" :data-piece="entry.piece"
              :aria-pressed="entry.piece === picked.piece" :disabled="held" @click="selected = entry.piece">
              <span class="winter-object" :style="ornamentStyle(signFor(entry))"></span>
              <span><b>{{ labelFor(entry) }}</b><small>{{ entry.day ?? '开饭手记' }}</small></span>
              <PetIcon v-if="entry.piece === picked.piece" name="check" />
            </button>
          </div>
          <div v-if="pageCount > 1" class="town-row">
            <button type="button" class="winter-text" :disabled="!page || held" @click="selected = choices[(page - 1) * pageSize]?.piece">上一页</button>
            <small aria-live="polite">{{ page + 1 }} / {{ pageCount }} 页 · 共 {{ choices.length }} 件</small>
            <button type="button" class="winter-text" :disabled="page + 1 === pageCount || held" @click="selected = choices[(page + 1) * pageSize]?.piece">下一页</button>
          </div>
          <small v-if="fromFarm && game.crossPending">请先回农场核对未完成的操作。</small>
          <button type="button" class="town-cta" :disabled="unavailable" @click="choose">摆上展台</button>
          <small>小展只归自己，原来的回忆会保留。</small>
        </template>
        <p v-else-if="pond.loading" role="status">正在找池塘里的回忆…</p>
        <template v-else>
          <p>{{ readingPond ? '池塘的回忆还没核实。' : '第一件展品，可以是一枚小小的印章。' }}去小院旁边的路牌盖个章，带回来就能办展。</p>
          <button v-if="state.stamps" type="button" class="town-cta" @click="$emit('open', 'walk')">去盖一枚章</button>
        </template>
        <button v-if="saved" type="button" class="winter-text" @click="resume">返回已定稿的小展</button>
      </template>
      <div v-if="active && !active.revisited" v-show="stage === 'visit'" class="winter-revisit">
        <RevisitShop :key="state.revision" :memory="active" :disabled="held || viewing" @revisit="revisit" />
      </div>
      <template v-if="stage === 'create'">
        <p>选一幅冬景，再从左到右摆三件小物。冬景决定解谜的方式。</p>
        <div class="winter-frames" role="group" aria-label="冬景与玩法">
          <button v-for="id in exhibitCovers" :key="id" type="button" :data-frame="id" :aria-pressed="cover === id"
            :disabled="held" @click="cover = id">
            <img :src="imageThumbnail(pic(frames[id].view).src, 120)" alt="" width="120" height="54">
            <strong>{{ frames[id].name }}</strong><small>{{ frames[id].subject }}</small>
          </button>
        </div>
        <CurioTray v-model="items" :disabled="held" />
        <details v-if="puzzle"><summary>预览题目</summary><RiddleClues :puzzle="puzzle" /></details>
        <button type="button" class="town-cta" :disabled="held || !puzzle" @click="bind">
          {{ sameEdition ? '沿用原版' : '定稿并保存' }}
        </button>
        <small>小展默认私有。定稿后可以单独分享题卡。</small>
      </template>
      <template v-if="active && !viewing">
        <div class="town-row town-line">
          <button type="button" class="winter-text" :disabled="held" @click="cancel">放弃草稿</button>
          <button v-if="saved" type="button" class="winter-text" :disabled="held" @click="lookingBack = true">查看原版</button>
        </div>
      </template>
      <template v-if="saved && stage === 'saved'">
        <p class="town-label">第 {{ saved.edition }} 版 · {{ saved.boundDay }} · {{ frames[saved.cover].name }}</p>
        <h3>{{ labelFor(saved) }}</h3>
        <p>{{ story(saved.piece).ending }}</p>
        <p class="winter-sequence">{{ story(saved.piece).phrases.join(' → ') }}</p>
        <p class="town-small">小展图会印上这段回忆和日期。只想请人来解谜，可以单独分享匿名题卡。</p>
        <button type="button" class="town-cta" :disabled="held" @click="sharing = true">分享题卡</button>
        <div class="winter-pair">
          <button type="button" class="town-secondary" :disabled="held" @click="printing = true">导出小展</button>
          <button v-if="active" type="button" class="town-secondary" @click="resume">继续草稿</button>
          <button v-else type="button" class="town-secondary" :disabled="held" @click="browse">重新布展</button>
        </div>
        <AlbumExport v-if="printing" title="我的三年小展" :filename="'三年小展-第' + saved.edition + '版.png'"
          alt="有展品、日期和三个摆件的小展纪念图" :draw="() => drawEdition(saved!)" @close="printing = false" />
      </template>
      <ShareCard v-if="stage === 'share' && puzzle" :puzzle="puzzle" @close="sharing = false" />
    </div>
  </section>
</template>
