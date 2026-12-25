<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import type { LampColor, PondFriend } from '@/api/v3-town-pond'
import { useGameClock } from '@/composables/useGameClock'
import { useTownPond } from '@/stores/townPond'
import PetIcon from '@/components/pets/PetIcon.vue'
import GameStatus from '../GameStatus.vue'
import { tabs, type PondTab } from './pond'
import PondScene from './PondScene.vue'
import PondStory from './PondStory.vue'
import PondFriends from './PondFriends.vue'
import PondAlbum from './PondAlbum.vue'
import PondFerry from './PondFerry.vue'

const props = defineProps<{ initial: PondTab }>()
const emit = defineEmits<{ home: []; trail: []; lights: [] }>()
const game = useTownPond()
const now = useGameClock(game)
const book = ref<HTMLElement>()
const tab = ref<PondTab>(props.initial === 'trail' ? 'story' : props.initial)
const state = computed(() => game.state)
const peer = shallowRef<PondFriend>()
const preview = ref<LampColor>()
const focusStory = ref(false)

watch(() => game.identity, () => {
  tab.value = 'story'
  peer.value = preview.value = undefined
}, { flush: 'sync' })

async function open(page: PondTab, start = false) {
  if (game.confirming || game.busy) return
  if (page === 'trail') return emit('trail')
  if (page !== tab.value) {
    peer.value = preview.value = undefined
    focusStory.value = start
    tab.value = page
  }
  await nextTick()
  if (book.value) {
    book.value.scrollTop = 0
    book.value.focus({ preventScroll: true })
    if (matchMedia('(max-width: 940px)').matches) {
      book.value.scrollIntoView({ block: 'nearest' })
    }
  }
}
</script>

<template>
  <div class="town-board pond-board" :aria-busy="game.loading || game.busy">
    <PondScene :state="state" :tab="tab" :now="now" :peer="peer" :preview="preview" @open="open" />
    <aside class="town-book detail pond-book" ref="book" tabindex="-1" :aria-label="'池塘' + tabs[tab].label">
      <div class="town-row town-book-title">
        <strong class="town-inline"><PetIcon name="course" />小院手记</strong>
        <button type="button" class="town-inline" @click="emit('home')"><PetIcon name="home" />回小院</button>
      </div>
      <GameStatus :game="game" />
      <template v-if="state">
        <PondStory v-if="tab === 'story'" :state="state" :now="now" :start="focusStory"
          @open="open" @preview="preview = $event" />
        <PondFriends v-else-if="tab === 'friends'" :state="state" :now="now" @visit="peer = $event" @open="open" />
        <PondAlbum v-else-if="tab === 'album'" :state="state" @open="open" />
        <PondFerry v-else :state="state" @open="open" @lights="emit('lights')" />
      </template>
      <p v-else-if="!game.error && !game.pending" class="town-empty" role="status">正在展开信笺…</p>
    </aside>
  </div>
</template>

<style scoped>
.pond-board { --pond-red: #ad4b30; }
html[data-theme="classic-dark"] .pond-board { --pond-red: #ffb49c; }
.pond-book :deep(p:not(.town-notice)) { color: var(--town-muted); line-height: 1.85; }
.pond-book :deep(.pond-heading) { gap: 5px; }
.pond-book :deep(.pond-heading h2), .pond-book :deep(p) { overflow-wrap: anywhere; }
.pond-book :deep(.pond-foot) { margin-top: auto; }
.pond-book :deep(.pond-options) { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
.pond-book :deep(.town-secondary[aria-pressed="true"]) {
  color: var(--town-green); border-color: currentColor; background: var(--town-tint); box-shadow: inset 0 0 0 1px currentColor;
}
.pond-book :deep(.pond-snapshot) {
  background: url(/images/town/pond.webp) center / cover; display: flex; justify-content: center; align-items: end;
  position: relative; border: 5px solid #fffcf2; box-shadow: 0 0 0 1px var(--town-line), 0 3px 7px #582b0a24;
  rotate: -1deg; margin: 4px; min-height: 134px;
}
.pond-book :deep(.pond-snapshot .pond-art) { width: 88px; filter: drop-shadow(0 2px 8px #ffeec0bc); }
.pond-book :deep(.pond-snapshot figcaption) {
  position: absolute; top: 9px; left: 8px; padding: 3px 9px; border-radius: 4px; color: white;
  background: #142c2ec9; font-weight: 600; font-size: 12px;
}
@media (max-width: 940px) {
  .pond-board .pond-book { min-height: 325px; }
  .pond-book :deep(.pond-snapshot) { min-height: 100px; }
  .pond-book :deep(.pond-snapshot .pond-art) { width: 65px; }
}
</style>
