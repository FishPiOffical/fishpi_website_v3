<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import { bindInput, notes, snowFriends, snowSeats, type Album } from '@/api/v3-town-album'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import type { TownPanel } from '../town'
import { useAlbumDraft } from './draft'
import { chapters, dateLabel, figures, messages, paper, photo, sealPic, seasons, seats, snowPic,
  spriteStyle, stampName, tabs, type Chapter } from './pages'
import AlbumPhoto from './AlbumPhoto.vue'
import SeasonPicker from './SeasonPicker.vue'
import AlbumExport from './AlbumExport.vue'
import { drawAlbum } from './print'
import './album.css'

const props = defineProps<{ state: Town; saved: Album | null }>()
const emit = defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const draft = useAlbumDraft()
const layout = computed(() => draft.layout)
const page = computed(() => draft.page)
const desk = ref<HTMLElement>()
const exporting = ref(false)
const edition = computed(() => props.saved?.edition ?? 0)
const contents = computed(() => seasons.map(id => ({ id, frame: photo(layout.value, id) })))
const filled = computed(() => contents.value.filter(c => c.frame).length)
const canSave = computed(() => !game.blocked && draft.editing && edition.value === draft.edition
  && (!props.saved || JSON.stringify(bindInput(props.saved)) !== JSON.stringify(bindInput(layout.value))))
const chapterTitle = computed(() => page.value === 'winter' || page.value === 'seal' ? '冬日画册' : paper[page.value].title)
const advance = computed(() => chapters[chapters.indexOf(page.value) + 1])
const ribbon = ref<HTMLElement>()
function navigate(event: KeyboardEvent) {
  const current = event.target as HTMLElement
  const buttons = Array.from(ribbon.value?.querySelectorAll('button') ?? [])
  const i = buttons.findIndex(el => el === current)
  if (i < 0) return
  const offset = event.key === 'ArrowLeft' ? -1 : 1
  const next = (i + offset + chapters.length) % chapters.length
  draft.page = chapters[next]
  buttons[next]?.focus({ preventScroll: true })
}
const saving = computed(() => !!game.pending || game.busy || game.confirming)
const changedElsewhere = ref(false)

watch(edition, (version, previous) => {
  if (version === draft.edition) return
  const wasEditing = draft.editing
  const different = draft.edition !== undefined && props.saved
    && JSON.stringify(bindInput(props.saved)) !== JSON.stringify(bindInput(layout.value))
  changedElsewhere.value = !!(wasEditing && different)
  exporting.value = false
  draft.open(props.saved)
  if (previous !== undefined) void focusPage()
}, { immediate: true })

async function focusPage() {
  await nextTick()
  const el = desk.value
  if (!el) return
  el.focus({ preventScroll: true })
  if (matchMedia('(max-width: 720px)').matches) el.scrollIntoView({ block: 'start' })
}
function turn(next: Chapter) {
  if (next === page.value) return
  draft.page = next
  void focusPage()
}
function edit(start: boolean) {
  if (saving.value) return
  changedElsewhere.value = false
  const current = draft.page
  draft.open(props.saved, start)
  if (start) draft.page = current
  void focusPage()
}
function bind() {
  if (!canSave.value) return
  const confirmation = props.saved ? {
    title: '保存第 ' + (edition.value + 1) + ' 版',
    message: '每个账号只保留一本。保存后会替换第 ' + edition.value + ' 版。想留住旧图，可以先取消这次保存，点「导出原版」。',
  } : undefined
  void game.submit('album-bind', bindInput(layout.value), confirmation)
}
</script>

<template>
  <section ref="desk" class="winter-desk" :class="{ rebinding: saved && draft.editing && state.window }" :data-page="page" tabindex="-1" :aria-label="'画册 · ' + tabs[page]">
    <header class="desk-top">
      <button type="button" @click="emit('open', 'home')"><PetIcon name="chevron" />回小院</button>
      <button v-if="draft.editing && saved" type="button" :disabled="saving" @click="edit(false)"><PetIcon name="close" />取消改版</button>
      <button v-if="state.window" type="button" @click="emit('open', 'window')">窗前小展<PetIcon name="chevron" /></button>
      <span v-if="draft.editing" class="page-count">已选 {{ filled }} / 3 页回忆</span>
    </header>
    <div class="album-binding wrap">
      <nav class="album-ribbons" ref="ribbon" aria-label="画册选页" @keydown.left.prevent="navigate" @keydown.right.prevent="navigate">
        <button v-for="key in chapters" :key="key" type="button" :class="[key, { chosen: key !== 'winter' && key !== 'seal' && layout[key] }]" :aria-pressed="key === page"
          @click="turn(key)">{{ tabs[key] }}</button>
      </nav>
      <figure class="album-left">
        <figcaption><h1>{{ chapterTitle }}<span class="chop">小镇</span></h1></figcaption>
        <AlbumPhoto :page="page" :layout="layout" :movable="draft.editing && page === 'winter' && !saving"
          @move="layout.seat = $event" />
        <span class="album-ornament" aria-hidden="true"></span>
      </figure>
      <div class="album-right" role="region" :aria-label="draft.editing ? '编排画册' : '已装订的画册'">
        <GameStatus :game="game" />
        <p v-if="changedElsewhere" role="status" class="album-help">画册在别处改过了，已翻到最新版。</p>
        <template v-if="draft.editing">
          <fieldset class="album-editor" :disabled="saving">
            <template v-if="page === 'winter'">
              <h2>院里下雪了</h2>
              <p class="album-help">挑个雪伙伴，放在喜欢的地方。</p>
              <div class="snow-friends" role="group" aria-label="雪伙伴">
                <button v-for="id in snowFriends" :key="id" class="paper-choice" type="button"
                  :aria-pressed="id === layout.snow" @click="layout.snow = id">
                  <i :style="spriteStyle(snowPic(id))"></i>{{ figures[id] }}
                </button>
              </div>
              <div class="snow-seats" role="group" aria-label="雪伙伴的位置">
                <button v-for="seat in snowSeats" :key="seat" type="button"
                  :aria-pressed="seat === layout.seat" @click="layout.seat = seat">
                  <PetIcon v-if="seat === layout.seat" name="check" />{{ seats[seat] }}
                </button>
              </div>
              <p class="album-tip">春夏秋各挑一件回忆，也可以只装订冬景。</p>
            </template>
            <template v-else-if="page === 'seal'">
              <div class="album-line">
                <h2>写在最后</h2>
                <button v-if="saved" type="button" class="album-link" :disabled="game.stale || game.loading" @click="exporting = true">导出原版</button>
              </div>
              <div class="last-words" role="group" aria-label="选择题字">
                <button v-for="id in notes" :key="id" type="button" class="paper-choice" :aria-pressed="id === layout.note"
                  @click="layout.note = id">{{ messages[id] }}<PetIcon v-if="layout.note === id" name="check" /></button>
              </div>
              <div class="album-line">
                <strong>纪念章</strong>
                <button type="button" class="album-link" @click="emit('open', 'walk')">去集章<PetIcon name="outing" /></button>
              </div>
              <div v-if="state.stamps?.length" class="album-stamps" role="group" aria-label="选择纪念章">
                <button type="button" :aria-pressed="!layout.stamp" @click="layout.stamp = null">不盖</button>
                <button v-for="s in state.stamps" :key="s.stop" type="button" :aria-pressed="layout.stamp?.stop === s.stop"
                  :title="stampName(s)" :aria-label="stampName(s)" @click="layout.stamp = s">
                  <i :style="spriteStyle(sealPic(s))"></i>
                </button>
              </div>
              <p v-else class="album-help">还没集到印章，可以先装订，以后再盖。</p>
              <p class="album-tip">{{ filled ? '冬景和 ' + filled + ' 页回忆' : '只收录冬景' }}{{ layout.stamp ? ' · ' + stampName(layout.stamp) + '印章' : '' }}。
                <template v-if="!saved">装订后可改版、导出图片。</template>
                <template v-else-if="!game.blocked">{{ canSave ? '保存会替换原版。' : '与原版相同。' }}</template>
              </p>
            </template>
            <SeasonPicker v-else :key="page" :page="page" :state="state" :layout="layout"
              @open="emit('open', $event)" @change="Object.assign(layout, $event)" />
          </fieldset>
          <div class="album-actions">
            <template v-if="page === 'seal'">
              <button type="button" class="album-link" @click="turn('winter')">回看冬景</button>
              <button type="button" class="book-primary" :disabled="!canSave" @click="bind">
                <PetIcon name="course" />{{ saved ? '保存第 ' + (edition + 1) + ' 版' : '装订画册' }}
              </button>
            </template>
            <template v-else>
              <button v-if="page === 'winter'" type="button" class="album-link" @click="turn('seal')">直接去落款</button>
              <button v-else type="button" class="album-link" @click="turn(chapters[chapters.indexOf(page) - 1])">上一页</button>
              <button type="button" class="book-primary" @click="turn(advance)">
                {{ page === 'winter' ? '挑选回忆' : '去' + tabs[advance] }}<PetIcon name="chevron" />
              </button>
            </template>
          </div>
        </template>
        <template v-else-if="saved">
          <div class="album-index">
            <h2>小镇四季</h2>
            <p class="album-help">第 {{ saved.edition }} 版，{{ dateLabel(saved.day) }} 装订</p>
            <button type="button" :aria-pressed="page === 'winter'" @click="turn('winter')">
              <i :style="spriteStyle(snowPic(layout.snow))"></i><b>冬</b>{{ figures[layout.snow] }}<PetIcon name="chevron" />
            </button>
            <button v-for="entry in contents" :key="entry.id" type="button" :aria-pressed="page === entry.id" @click="turn(entry.id)">
              <i v-if="entry.frame" :class="{ scenery: entry.id === 'spring' }"
                :style="spriteStyle(entry.frame.layers[0]?.image ?? entry.frame.image)"></i>
              <i v-else class="unfilled"></i>
              <b>{{ tabs[entry.id][0] }}</b>{{ entry.frame?.title || '留白' }}<PetIcon name="chevron" />
            </button>
            <p v-if="page === 'seal' && layout.stamp" class="album-tip">{{ stampName(layout.stamp) }}印章，{{ dateLabel(layout.stamp.day) }} 收集</p>
          </div>
          <div class="album-actions">
            <button v-if="state.exhibit" type="button" class="album-link" :disabled="saving" @click="emit('open', 'exhibit')">三年小展</button>
            <button type="button" class="album-link" :disabled="saving" @click="edit(true)"><PetIcon name="edit" />重新编排</button>
            <button type="button" class="book-primary" :disabled="game.stale || game.loading" @click="exporting = true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
              </svg>导出图片
            </button>
          </div>
        </template>
      </div>
    </div>
    <AlbumExport v-if="exporting && saved" :title="'第 ' + saved.edition + ' 版 · 冬日画册'" alt="冬日画册导出预览"
      :draw="() => drawAlbum(saved!)" :filename="'冬日画册-' + saved.day + '-第' + saved.edition + '版.png'" @close="exporting = false" />
  </section>
</template>
