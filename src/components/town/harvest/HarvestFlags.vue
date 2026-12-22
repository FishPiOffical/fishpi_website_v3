<script setup lang="ts">
import { computed } from 'vue'
import { bannerIds, dishIds, type Banner, type Harvest } from '@/api/v3-town-harvest'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { courses, flags, guests } from './menu'
import HarvestBanner from './HarvestBanner.vue'

const props = defineProps<{ market: Harvest; selection: Banner; trying: boolean }>()
const emit = defineEmits<{ 'update:selection': [id: Banner] }>()
const selection = computed(() => props.selection)
const game = useTownStore()
const owned = computed(() => props.market.banners.includes(selection.value))
const missing = computed(() => dishIds.filter(id => !props.market.pages.some(p => p.dish === id && p.crop)).map(id => courses[id]))
function hang() {
  if (game.blocked || !owned.value) return
  void game.submit('harvest-banner', { banner: props.market.banner === selection.value ? '' : selection.value })
}
</script>

<template>
  <div class="flag-book">
    <div class="town-row"><h2>街坊的摊旗</h2><small>已收到 {{ market.banners.length }} / 4</small></div>
    <div class="rail" role="group" aria-label="试挂摊旗">
      <button v-for="id in bannerIds" :key="id" :aria-pressed="selection === id" type="button"
        :aria-label="flags[id].title + (market.banner === id ? '，已挂上' : market.banners.includes(id) ? '，已收到' : '，未收到')"
        :class="{ locked: !market.banners.includes(id) }" @click="emit('update:selection', id)">
        <HarvestBanner :name="id" />
        <span v-if="market.banner === id" class="marker">已挂</span>
        <PetIcon v-else-if="!market.banners.includes(id)" class="marker" name="lock" />
      </button>
    </div>
    <div class="town-line" aria-live="polite">
      <div class="town-row">
        <h3>{{ flags[selection].title }}</h3>
        <small>{{ market.banner === selection ? '餐车和小院已挂上' : trying ? '餐车试挂中' : '已收起' }}</small>
      </div>
      <p v-if="owned">{{ flags[selection].detail }}</p>
      <p v-else-if="selection === 'koi'">三类菜各做一道农家口味就能收到锦鲤旗。还差{{ missing.join('、') }}。</p>
      <p v-else>第一次招待{{ guests[selection].name }}后，就会收到这面摊旗。</p>
    </div>
    <button type="button" class="town-cta" :disabled="!owned" :aria-disabled="game.blocked || !owned" @click="hang">
      {{ !owned ? '还没收到这面旗' : market.banner === selection ? '收起摊旗' : '挂到餐车和小院' }}
    </button>
  </div>
</template>

<style scoped>
.flag-book { display: flex; flex-direction: column; justify-content: space-evenly; flex: 1; gap: 17px; }
.town-cta[aria-disabled=true]:enabled { cursor: wait; opacity: .65; }
.rail { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 5px; }
.rail button { position: relative; border: 1px solid transparent; border-radius: 12px; padding: 9px 5px 17px; }
.rail button[aria-pressed=true],.rail button:hover { border-color: var(--town-green); background: var(--town-tint); }
.rail .locked[aria-pressed=false] .harvest-banner { opacity: .55; filter: saturate(.38); }
.rail .marker { position: absolute; bottom: 1px; left: 50%; translate: -50% 0; }
.rail span.marker { color: #fff9e6; font-size: 11px; background: #1d6755; padding: 2px 5px; border-radius: 4px; white-space: nowrap; }
.rail svg { color: var(--town-muted); }
.flag-book p { margin-top: 7px; min-height: 3.4em; color: var(--town-muted); line-height: 1.7; }
.harvest-banner { width: min(100%, 72px); margin: auto; filter: drop-shadow(1px 3px 2px #4021002e); }
</style>
