<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import { computed, nextTick, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import { windowNotes, type Ribbon, type WindowNote, type WindowState } from '@/api/v3-town-window'
import { useTownPond } from '@/stores/townPond'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import AlbumExport from '../album/AlbumExport.vue'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import { guests } from '../harvest/menu'
import { places } from '../walk/guide'
import { author, caption, letterPath, memories, notes, recipients, reply, ribbons, shortTitle, sources } from './gallery'
import { drawLetter, sill } from './print'
import WindowFrame from './WindowFrame.vue'
import WindRoute from './WindRoute.vue'
import './window.css'

const props = defineProps<{ state: Town; exhibition: WindowState; paused: boolean }>()
defineEmits<{ open: [page: 'home' | 'walk' | 'album'] }>()
const game = useTownStore()
const pond = useTownPond()
const panel = ref<HTMLElement>()
const arranging = ref(false)
const selectedId = ref('')
const ribbon = ref<Ribbon>('wheat')
const note = ref<WindowNote>('thanks')
const reading = ref<number>()
const exporting = ref(false)
const run = computed(() => props.exhibition.active)
const letters = computed(() => props.exhibition.letters)
const letter = computed(() => letters.value[reading.value ?? letters.value.length - 1])
const step = computed(() => {
  if (arranging.value || (!run.value && !letter.value)) return 'show'
  if (reading.value !== undefined || !run.value) return 'reply'
  return run.value.end ? 'mail' : 'walk'
})
const collecting = computed(() => step.value === 'show')
const trail = computed(() => pond.state?.trail)
const finding = computed(() => pond.loading || !!pond.error || !!pond.pending)
const choices = computed(() => memories(props.state, props.exhibition, trail.value?.pages ?? []))
const picked = computed(() => choices.value.find(m => m.piece.id === selectedId.value) ?? choices.value[0])
const groups = computed(() => Object.entries(sources).map(([key, title]) => ({
  title, items: choices.value.filter(m => m.piece.source === key),
})).filter(g => g.items.length))
const shown = computed(() => collecting.value ? picked.value : step.value === 'reply' ? letter.value : run.value)
const strand = computed(() => collecting.value ? ribbon.value : (step.value === 'reply' ? letter.value : run.value)?.ribbon)
const end = computed(() => step.value === 'mail' ? run.value?.end : step.value === 'reply' ? letter.value?.end : null)
const recipient = computed(() => end.value && recipients[end.value].guest)
const replaces = computed(() => letters.value.some(l => l.note === note.value && l.end === end.value))
const linkedFarm = computed(() => picked.value?.piece.source === 'supper' || picked.value?.piece.source === 'tables')
const disabled = computed(() => props.paused || game.blocked || !picked.value
  || (picked.value.piece.source === 'trail' && (pond.blocked || !trail.value))
  || (linkedFarm.value && (game.crossPending || !props.state.farm)))
const section = computed(() => ({ show: '窗前小展', walk: '听风辨路', mail: '雪夜寄画', reply: '街坊回信' })[step.value])
const seen = computed(() => {
  const visited = new Set(letters.value.filter(l => l.ribbon === ribbon.value).map(author))
  return [...visited].join('、')
})
const currentRibbon = computed(() => run.value?.ribbon ?? letter.value?.ribbon ?? 'wheat')

function cycle(delta: number) {
  const list = choices.value
  if (list.length < 2 || !picked.value) return
  selectedId.value = list[(list.indexOf(picked.value) + delta + list.length) % list.length]!.piece.id
}
function arrange() {
  ribbon.value = currentRibbon.value
  selectedId.value = shown.value?.piece.id ?? ''
  arranging.value = true
}
function place() {
  if (disabled.value || !picked.value) return
  const piece = picked.value.piece
  const version: Record<string, number> = linkedFarm.value ? { farmRevision: props.state.farm!.revision }
    : piece.source === 'trail' ? { pondRevision: pond.state!.revision } : {}
  void game.submit('window-show', { piece: piece.id, ribbon: ribbon.value, ...version }, run.value ? {
    title: '重新布展', message: '这次还没寄出画。换展品后要从第一站重新走，收到过的回信都会保留。',
  } : undefined)
}
function send() {
  if (step.value !== 'mail' || !run.value?.end || game.blocked || props.paused) return
  void game.submit('window-mail', { note: note.value }, replaces.value ? {
    title: '寄出新画', message: '这位街坊会用新回信替换同一种题字的旧回信。想保留旧图，可以先到回信里导出。',
  } : undefined)
}
function resume() {
  arranging.value = false
  reading.value = undefined
}
function read() {
  arranging.value = false
  reading.value = letters.value.length - 1
}
// 只有挑展品时才需要小路记录。刷新和重试也重新取池塘版本，以免一直带着旧版本布展。
watch([collecting, () => props.paused, () => game.loading], ([choosing, paused, loading]) => {
  if (!choosing) { pond.leave(); return }
  if (!paused && !loading && !game.stale && !pond.loading && !pond.busy) void pond.enter()
}, { immediate: true })

// 只随服务端版本推进。回执断流后核对原操作、换页归来或另一窗口写入时都以新存档为准。
watch(() => props.state.revision, () => {
  resume()
  selectedId.value = ''
  note.value = 'thanks'
  exporting.value = false
})
watch(() => props.paused, paused => { if (paused) exporting.value = false })
watch(step, async () => {
  await nextTick()
  if (!panel.value || props.paused) return
  panel.value.focus({ preventScroll: true })
  if (matchMedia('(max-width: 860px)').matches) panel.value.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <section ref="panel" class="town-window" :data-step="step" tabindex="-1" :aria-label="section">
    <header class="window-nav">
      <button type="button" @click="$emit('open', 'home')"><PetIcon name="home" />回小院</button>
      <ol aria-label="小展进度">
        <li v-for="(title, id) in { show: '窗前小展', walk: '听风辨路', mail: '雪夜寄画' }" :key="id"
          :aria-current="id === (step === 'reply' ? 'mail' : step) ? 'step' : undefined">{{ title }}</li>
      </ol>
      <button v-if="state.album !== undefined" type="button" @click="$emit('open', 'album')"><PetIcon name="course" />冬日画册</button>
    </header>
    <GameStatus :game="game" />
    <div class="window-stage">
      <WindRoute v-if="step === 'walk' && run" :walk="run" :paused="paused" />
      <template v-else>
        <div class="window-scene sill">
          <img :src="sill.src" alt="" width="1536" height="1024">
          <WindowFrame v-if="shown && strand" :piece="shown.piece" :ribbon="strand" />
          <template v-else>
            <img class="window-cat" :src="townImage('town/album/cat.webp')" width="240" height="240" alt="">
            <i class="window-letter" aria-hidden="true"></i>
          </template>
          <span v-if="recipient" class="window-guest"><HarvestGuest :name="recipient" /></span>
        </div>
        <section v-if="collecting" class="window-sheet">
          <div class="window-title">
            <small>窗前小展<span v-if="!finding">　·　{{ choices.length ? '已有 ' + choices.length + ' 件回忆' : '第一件展品' }}</span></small>
            <h1>{{ choices.length || finding ? '挑一件回忆' : '小猫在等一幅画' }}</h1>
            <p v-if="!choices.length && !finding">去小镇盖一枚纪念章，就能把它摆在窗前。</p>
          </div>
          <p v-if="pond.loading" role="status">正在翻找荷塘小路的回忆…</p>
          <template v-else-if="pond.error || pond.pending">
            <p>荷塘小路的回忆还没确认。可以先用其他展品，或去小镇盖一枚章。</p>
            <GameStatus :game="pond" />
          </template>
          <template v-if="picked">
            <div class="memory-choice">
              <button type="button" aria-label="上一件回忆" :disabled="choices.length < 2" @click="cycle(-1)"><PetIcon name="chevron" /></button>
              <select aria-label="挑选展品" :value="picked.piece.id" @change="selectedId = ($event.target as HTMLSelectElement).value">
                <optgroup v-for="group in groups" :key="group.title" :label="group.title">
                  <option v-for="{ piece } in group.items" :key="piece.id" :value="piece.id">
                    {{ shortTitle(piece) }}
                  </option>
                </optgroup>
              </select>
              <button type="button" aria-label="下一件回忆" :disabled="choices.length < 2" @click="cycle(1)"><PetIcon name="chevron" /></button>
            </div>
            <p class="source-day" aria-live="polite">{{ caption(picked.piece).detail }}<span v-if="picked.fromDay"> · {{ picked.fromDay }}</span></p>
            <div class="ribbon-choice">
              <strong>系一条引路丝带</strong>
              <div role="group" aria-label="引路丝带">
                <button v-for="(item, key) in ribbons" :key="key" type="button" :aria-pressed="ribbon === key"
                  :style="{ '--dye': item.color }" @click="ribbon = key">
                  <i aria-hidden="true"></i>{{ item.name }}
                </button>
              </div>
              <p v-if="seen">这条丝带带你见过{{ seen }}。岔路口还能换个方向。</p>
              <p v-else>{{ ribbons[ribbon].line }}换条丝带，风会带你去别处。</p>
            </div>
            <RouterLink v-if="linkedFarm && game.crossPending" to="/farm?from=town&back=window" class="window-link">先去农场核对上次操作</RouterLink>
            <button type="button" class="window-primary" :disabled="disabled" @click="place">摆上窗台 <PetIcon name="chevron" /></button>
          </template>
          <template v-else-if="!pond.loading">
            <p v-if="!finding">开张过的渡口菜单、走完的荷塘小路和招待完两桌的夜市手记，也都能拿来办展。</p>
            <button v-if="state.stamps" type="button" class="window-primary" @click="$emit('open', 'walk')">去小镇盖章<PetIcon name="chevron" /></button>
          </template>
        </section>
        <section v-else-if="step === 'mail' && recipient && end" class="window-sheet">
          <div class="window-title">
            <small>雪夜寄画　·　{{ places[end].name }}</small>
            <h1>寄给{{ guests[recipient].name }}</h1>
            <p>把窗边这幅画捎给街坊，想在背面写点什么？</p>
          </div>
          <div class="note-choice" role="group" aria-label="画背题字">
            <button v-for="id in windowNotes" :key="id" type="button" :aria-pressed="note === id" @click="note = id">
              <b>{{ id === 'thanks' ? '致谢' : '邀约' }}</b>{{ notes[id] }}
            </button>
          </div>
          <p>{{ replaces ? '这句题字寄过了。寄出会替换同一封回信。' : '只寄给小镇里的街坊。回信仅你可见。' }}</p>
          <button type="button" class="window-primary" :disabled="game.blocked" @click="send">寄出这幅画<PetIcon name="chevron" /></button>
        </section>
        <section v-else-if="letter" class="window-sheet">
          <div class="window-title">
            <small>雪夜寄画　·　已收 {{ letters.length }} / 6 封</small>
            <h1>{{ author(letter) }}的回信</h1>
          </div>
          <select v-if="letters.length > 1" class="letter-picker" aria-label="翻看回信"
            :value="reading ?? letters.length - 1" @change="reading = Number(($event.target as HTMLSelectElement).value)">
            <option v-for="(mail, i) in letters" :key="mail.end + mail.note" :value="i">
              {{ author(mail) }} · {{ mail.note === 'thanks' ? '致谢' : '邀约' }} · {{ caption(mail.piece).title }}
            </option>
          </select>
          <div class="window-reply" aria-live="polite">
            <small>你写下了「{{ notes[letter.note] }}」</small>
            <p>{{ reply(letter) }}</p>
            <small>{{ letter.day }}　{{ author(letter) }}</small>
          </div>
          <p class="letter-path">{{ letterPath(letter) }}</p>
          <button type="button" class="window-primary" :disabled="game.stale" @click="exporting = true">导出回信和画</button>
        </section>
      </template>
    </div>
    <footer class="window-foot">
      <button v-if="arranging || (run && step === 'reply')" class="back" type="button" @click="resume">
        <PetIcon name="chevron" />{{ run ? run.end ? '继续寄画' : '继续辨路' : '返回回信' }}
      </button>
      <button v-else-if="collecting && choices.length && state.stamps && state.stamps.length < 6" type="button" @click="$emit('open', 'walk')">去小镇盖章</button>
      <button v-if="!collecting" type="button" :disabled="game.blocked" @click="arrange"><PetIcon name="edit" />重新布展</button>
      <button v-if="letters.length && step !== 'reply' && !arranging" type="button" @click="read"><PetIcon name="history" />回信 {{ letters.length }} / 6</button>
    </footer>
    <AlbumExport v-if="exporting && letter" :title="author(letter) + '的回信'" alt="雪夜寄画导出预览"
      :draw="() => drawLetter(letter!)" :filename="'窗前小展-' + author(letter) + '-' + letter.day + '.png'" @close="exporting = false" />
  </section>
</template>
