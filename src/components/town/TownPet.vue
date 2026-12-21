<script setup lang="ts">
import { computed } from 'vue'
import type { Town } from '@/api/v3-town'
import { petCanSearch, petNote } from './town'
import { useTownStore } from '@/stores/town'
import { remaining } from '@/components/farm/farm'
import FarmArt from '@/components/farm/FarmArt.vue'

const props = defineProps<{ state: Town; now: number }>()
const game = useTownStore()
const pet = computed(() => props.state.pet)
const rice = computed(() => props.state.farm?.goods.find(g => g.id === 'rice'))
const canSearch = computed(() => petCanSearch(pet.value, props.now))
const blocked = computed(() => game.blocked || game.crossPending)
function bring(action: 'food' | 'search') {
  const s = props.state
  if (!s.farm || !s.pet || blocked.value || (action === 'search' && !canSearch.value)) return
  void game.submit(action, { farmRevision: s.farm.revision, petId: s.pet.id, day: s.day },
    action === 'food' ? { title: '换一份口粮', message: '从农场取出 ' + s.riceCost + ' 份水稻，给' + s.pet.name + '换 1 份口粮。今天可以换一次。' } : undefined)
}
</script>

<template>
  <h2>{{ pet ? pet.name + '的一天' : '院里的伙伴' }}</h2>
  <template v-if="pet">
    <div class="town-row"><b>{{ petNote(pet, now) }}</b><small>口粮 {{ pet.food }} 份</small></div>
    <p v-if="pet.activity && pet.endsAt > now">还有 {{ remaining(pet.endsAt - now) }} 结束。</p>
    <RouterLink class="town-cta" to="/pets?from=town">
      {{ pet.activity && pet.activity !== 'rest' && pet.endsAt <= now ? '去家园领取成果' : '去家园照顾它' }}
    </RouterLink>
    <template v-if="state.farm && rice">
      <div class="town-inline town-line town-relic">
        <FarmArt name="radish" />
        <div><b>一起找种子</b><p>每天一次，带回 {{ state.seeds }} 份萝卜种子。</p></div>
      </div>
      <button type="button" class="town-secondary" :disabled="blocked || state.searchedToday || !canSearch" @click="bring('search')">
        {{ state.searchedToday ? '今天已经找过了' : canSearch ? '去找种子' : '等伙伴空闲再来' }}
      </button>
      <div class="town-inline town-line town-relic">
        <FarmArt name="rice" />
        <div><b>自家口粮</b><p>{{ state.riceCost }} 份水稻换 1 份口粮，现有 {{ rice.stock }} 份水稻。</p></div>
      </div>
      <button type="button" class="town-secondary" :disabled="blocked || state.exchangedToday || rice.stock < state.riceCost" @click="bring('food')">
        {{ state.exchangedToday ? '今天已经换过了' : rice.stock < state.riceCost ? '水稻不足' : '换一份口粮' }}
      </button>
    </template>
    <RouterLink v-else to="/farm?from=town&back=pet" class="town-secondary">开垦农场，带它去找种子</RouterLink>
    <RouterLink class="town-link" to="/pets?from=town#pet-courtyard">去小院摆放收藏</RouterLink>
  </template>
  <template v-else>
    <FarmArt class="town-friends" name="friends" />
    <p>带一只宠物回家。它能和你一起去青竹谷，在农场找种子，也能陪你听风铃。</p>
    <RouterLink class="town-cta" to="/pets?from=town">去家园免费领养</RouterLink>
    <small>想独自旅行也可以，走古道就能带回第一张画页。</small>
  </template>
</template>

<style scoped>
.town-friends { width: 120px; align-self: center; }
</style>
