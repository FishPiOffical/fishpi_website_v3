<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { formatDateTime } from '@/utils/time'
import type { CultivationCatalog, CultivationInput, CultivationJourneyPage, CultivationState } from '@/api/v3-cultivation'
import FramedJourneyArt from './FramedJourneyArt.vue'
import JourneyPage from './JourneyPage.vue'
import { sourceForJourney } from './journeyPageDisplay'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput]; station: [region: number, route: string]; atelier: [source?: string, work?: string] }>()
const journal = computed(() => props.player.journey)
const pageKey = (page: CultivationJourneyPage) => page.region + '/' + page.route
const atelier = computed(() => journal.value.atelier)
const mountedPrint = computed(() => atelier.value?.works.find(work => work.id === atelier.value?.mounted))
const currentKey = computed(() => atelier.value?.mounted ? 'print:' + atelier.value.mounted : journal.value.framed)
const frames = computed(() => {
  const originals = journal.value.pages.flatMap(page => {
    const key = pageKey(page)
    const reflection = journal.value.reflections?.find(item => pageKey(item) === key)
    return reflection
      ? [{ key, page, label: '首游' }, { key: 'mirror:' + key, page: reflection, label: '重游留影' }]
      : [{ key, page, label: '' }]
  })
  const prints = atelier.value?.works.map(work => ({
    key: 'print:' + work.id, page: work.page,
    label: [work.frame === 'bamboo' ? '青竹框' : '素框', work.page.travelers?.guestName || work.page.petName,
      formatDateTime(work.page.completedAt, '成行时间未记录')].filter(Boolean).join(' · '),
  })) ?? []
  return [...prints, ...originals]
})
const framed = computed(() => frames.value.find(frame => frame.key === currentKey.value))
function openShop() {
  emit('atelier', sourceForJourney(framed.value?.page, atelier.value?.sources)?.id, mountedPrint.value?.id)
}
const choosing = ref(false), group = ref(0)
const perGroup = 3
const groups = computed(() => Math.ceil(frames.value.length / perGroup))
const visibleGroup = computed(() => Math.max(0, Math.min(group.value, groups.value - 1)))
const choices = computed(() => frames.value.slice(visibleGroup.value * perGroup, (visibleGroup.value + 1) * perGroup))
const toggle = ref<HTMLButtonElement | null>(null)
function toggleChoices() {
  if (!choosing.value) {
    const index = frames.value.findIndex(frame => frame.key === currentKey.value)
    group.value = Math.floor(Math.max(0, index) / perGroup)
  }
  choosing.value = !choosing.value
}
function hang(page: string) {
  if (props.locked || page === currentKey.value) return
  if (page && !frames.value.some(frame => frame.key === page)) return
  choosing.value = false
  if (page.startsWith('print:') || (!page && atelier.value?.mounted)) {
    emit('command', { action: 'trip-print-hang', work: page ? page.slice('print:'.length) : '' })
  } else {
    emit('command', { action: 'trip-frame', page })
  }
  nextTick(() => toggle.value?.focus({ preventScroll: true }))
}
</script>

<template>
  <section class="abode-gallery" aria-label="洞府挂画">
    <header class="gallery-head">
      <h3>洞府挂画</h3>
      <button v-if="frames.length" ref="toggle" type="button" :aria-expanded="choosing" @click="toggleChoices">
        {{ choosing ? '返回画架' : currentKey ? '换画' : '挂画' }}
      </button>
      <button v-else type="button" @click="emit('station', player.world.region, 'foot')">前往山海驿站</button>
    </header>

    <div v-if="choosing && frames.length" class="gallery-picker" role="group" aria-label="选择挂画" data-hint-group>
      <div class="gallery-choices">
        <JourneyPage v-for="frame in choices" :key="frame.key" :catalog="catalog" :page="frame.page" v-slot="{ title, art, detail }">
          <button type="button" class="gallery-choice" :data-page-key="frame.key" :data-item-name="title" :aria-description="detail"
            :aria-label="[title, frame.label].filter(Boolean).join(' · ')" :aria-current="currentKey === frame.key ? 'true' : undefined"
            :aria-disabled="locked || currentKey === frame.key" data-dismiss-hint @click="hang(frame.key)">
            <img v-if="art" :src="art" width="116" height="76" alt="">
            <strong>{{ title }}</strong><span v-if="frame.label" class="frame-edition">{{ frame.label }}</span>
            <small v-if="currentKey === frame.key">已挂</small>
          </button>
        </JourneyPage>
      </div>
      <div v-if="groups > 1" class="gallery-pager">
        <button type="button" aria-label="上一组画页" :disabled="visibleGroup === 0" @click="group = visibleGroup - 1">‹</button>
        <span aria-live="polite">{{ visibleGroup + 1 }} / {{ groups }}</span>
        <button type="button" aria-label="下一组画页" :disabled="visibleGroup === groups - 1" @click="group = visibleGroup + 1">›</button>
      </div>
    </div>
    <FramedJourneyArt v-else-if="mountedPrint" :catalog="catalog" :page="mountedPrint.page" :frame="mountedPrint.frame"
      :inscription="mountedPrint.inscription" :signature="mountedPrint.signature" />
    <JourneyPage v-else-if="framed" :catalog="catalog" :page="framed.page" v-slot="{ title, art, detail }">
      <figure class="gallery-wall" tabindex="0" :data-item-name="title" :aria-label="[title, framed.label].filter(Boolean).join(' · ')" :aria-description="detail">
        <img v-if="art" :src="art" width="640" height="320" alt="">
        <figcaption>{{ title }}<span v-if="framed.label" class="frame-edition"> · {{ framed.label }}</span></figcaption>
      </figure>
    </JourneyPage>
    <div v-else class="gallery-empty">
      <strong>{{ currentKey ? '挂画记录待核对' : '尚未悬挂画页' }}</strong>
      <small v-if="currentKey">收藏中未找到对应的画页</small>
      <small v-else-if="!journal.pages.length">走完一条驿站路线可获得首张画页</small>
    </div>
    <footer class="gallery-foot">
      <span>已收藏 {{ journal.pages.length }} 张<template v-if="journal.reflections?.length"> · 留影 {{ journal.reflections.length }} 张</template><template v-if="atelier?.works.length"> · 装裱 {{ atelier.works.length }} 幅</template></span>
      <button v-if="journal.pages.length" type="button" @click="emit('station', player.world.region, 'foot')">去驿站集画</button>
      <button v-if="atelier" type="button" @click="openShop">山海装裱铺</button>
      <button v-if="currentKey" type="button" :disabled="locked" @click="hang('')">收起画页</button>
    </footer>
  </section>
</template>

<style scoped>
.abode-gallery {
  display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: .65rem;
  min-width: 0; padding: clamp(.7rem, 1.8vw, 1.1rem);
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 48%, var(--cult-line));
  border-radius: .6rem;
  background: linear-gradient(180deg, var(--cult-paper-elevated), var(--cult-paper));
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.gallery-head, .gallery-foot, .gallery-pager { display: flex; align-items: center; justify-content: space-between; gap: .4rem; }
.gallery-head h3 { margin: 0; font: 650 1.15rem/1.4 var(--cult-display); color: var(--cult-ink); }
.gallery-head button { padding: .32rem .65rem; border-color: var(--cult-jade); color: var(--cult-jade); }
.gallery-wall, .gallery-empty, .gallery-picker {
  position: relative; min-height: clamp(9.8rem, 23dvh, 15.5rem); min-width: 0; margin: 0;
  border: 2px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-line));
  border-radius: .42rem;
  overflow: hidden;
  box-shadow: inset 0 0 0 2px rgba(255, 248, 224, .22), 0 3px 10px rgba(24, 48, 41, .12);
}
.gallery-wall { display: grid; align-items: end; background: #29463d; }
.gallery-wall img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.gallery-wall figcaption {
  position: relative; color: #fff9e8; font: 650 clamp(1.05rem, 2vw, 1.45rem)/1.35 var(--cult-display);
  text-shadow: 0 1px 2px #234036; padding: 2.1rem .8rem .65rem; background: linear-gradient(transparent, #173a30ed);
}
.gallery-empty {
  display: grid; place-content: center; text-align: center; padding: .65rem; border: .25rem double var(--cult-line);
  background: var(--fp-surface-subtle); color: var(--cult-reading);
}
.gallery-empty strong { font: 600 1.05rem var(--cult-display); }
.gallery-empty small { margin: .3rem 0 0; }
.gallery-picker { display: grid; align-content: center; gap: .7rem; padding: .45rem; border: 0; background: var(--fp-surface-subtle); }
.gallery-choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .35rem; }
.gallery-choices .gallery-choice { display: flex; align-items: stretch; flex-direction: column; position: relative; gap: .25rem; padding: .2rem .2rem .35rem; }
.gallery-choice img { width: 100%; height: auto; aspect-ratio: 1.55; max-height: 5.4rem; object-fit: cover; border-radius: .2rem; }
.gallery-choice strong { margin-block: auto; color: var(--cult-ink); font: 600 .85rem/1.35 var(--cult-display); overflow-wrap: anywhere; }
.frame-edition { font-size: .78rem; }
.gallery-choice[aria-current] { border-color: var(--cult-jade); background: var(--fp-primary-soft); }
.gallery-choice small { position: absolute; inset: .3rem .3rem auto auto; margin: 0; padding: .04rem .22rem; border-radius: .2rem; background: #214438; color: #fff9e8; font-size: .72rem; }
.gallery-pager { justify-content: center; font-size: .85rem; color: var(--cult-reading); }
.gallery-pager button { padding: .05rem .6rem; min-height: 1.8rem; }
.gallery-foot { flex-wrap: wrap; min-height: 1.7rem; color: var(--cult-reading); font-size: .86rem; }
.gallery-foot button { padding: .15rem .25rem; background: transparent; border-color: transparent; color: var(--cult-jade); }
</style>
