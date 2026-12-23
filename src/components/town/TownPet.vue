<script setup lang="ts">
import { computed, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import { petCanSearch } from './town'
import { usePetsStore } from '@/stores/pets'
import { usePetClock } from '@/components/pets/usePetClock'
import { petActivityStatus } from '@/components/pets/petActivityStatus'
import PetActions from '@/components/pets/PetActions.vue'
import PetFeedback from '@/components/pets/PetFeedback.vue'
import { useTownStore } from '@/stores/town'
import FarmArt from '@/components/farm/FarmArt.vue'

const props = defineProps<{ state: Town; now: number; paused?: boolean }>()
const game = useTownStore()
const pet = computed(() => props.state.pet)
const pets = usePetsStore()
const { now: petNow } = usePetClock()
const current = computed(() => pet.value && pets.pet?.id === pet.value.id ? pets.pet : null)
const activity = computed(() => current.value?.activity)
const claimable = computed(() => activity.value && activity.value.kind !== 'rest'
  && (activity.value.status === 'claimable' || activity.value.endsAt <= petNow.value))
const locked = computed(() => pets.loading || pets.busy || !!pets.pending || pets.refreshNeeded || pets.offline)
function refresh() {
  if (pet.value && !props.paused) return pets.ensureLoaded({ refreshState: true })
}
defineExpose({ refresh })
watch([() => pet.value?.id, () => props.paused, () => props.state.exchangedToday], refresh, { immediate: true })
const rice = computed(() => props.state.farm?.goods.find(g => g.id === 'rice'))
const canSearch = computed(() => petCanSearch(pet.value, props.now))
const blocked = computed(() => game.blocked || game.crossPending || pets.busy || !!pets.pending || (!!pets.state && !current.value))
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
    <PetFeedback />
    <template v-if="current">
      <div class="town-row"><b>{{ petActivityStatus(current.activity, petNow) }}</b><small>口粮 {{ pets.foodQuantity }} 份</small></div>
      <dl class="vitals">
        <div v-for="(value, label) in { 饱食: current.hunger, 水分: current.water, 心情: current.mood, 精力: current.energy }" :key="label">
          <dt>{{ label }}</dt><dd>{{ value }}</dd>
        </div>
      </dl>
      <button v-if="claimable" class="town-cta" type="button" :disabled="locked" @click="pets.claimActivity()">领取成果</button>
      <template v-else-if="!activity || activity.kind === 'rest'">
        <PetActions v-if="pets.catalog" compact :active="!paused" />
        <p v-else-if="pets.catalogLoading" role="status">正在读取宠物目录…</p>
        <button v-else type="button" class="town-secondary" :disabled="pets.offline" @click="pets.reloadCatalog()">宠物目录加载失败，重新读取</button>
      </template>
    </template>
    <p v-else-if="pets.loading" role="status">正在看看它的近况…</p>
    <button v-else-if="pets.state && !pets.error" type="button" class="town-secondary" :disabled="game.loading"
      @click="game.reload()">伙伴有变化，刷新小院</button>
    <div class="town-row">
      <RouterLink class="town-link" to="/pets?from=town">宠物家园</RouterLink>
      <RouterLink class="town-link" to="/pets?from=town#pet-activities">{{ activity ? '查看活动' : '安排活动' }}</RouterLink>
      <RouterLink class="town-link" to="/pets?from=town#pet-courtyard">布置小院</RouterLink>
    </div>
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
  </template>
  <template v-else>
    <FarmArt class="town-friends" name="friends" />
    <p>带一只宠物回家。它能和你一起去青竹谷，在农场找种子，也能陪你听风铃。</p>
    <RouterLink class="town-cta" to="/pets?from=town">去家园免费领养</RouterLink>
    <small>想独自旅行也可以，走古道就能带回第一张画页。</small>
  </template>
</template>

<style scoped>
.vitals { display: grid; grid-template-columns: repeat(4, 1fr); margin: 0; padding: 8px 0; border-radius: 10px; background: var(--town-tint); }
.vitals div { text-align: center; font-size: 12px; color: var(--town-muted); }
.vitals div + div { border-left: 1px solid var(--town-line); }
.vitals dd { margin: 0; color: var(--town-green); font-weight: 800; font-size: 17px; }
.pet-actions.compact :deep(button) { background: var(--town-plain); color: var(--town-ink); border-color: var(--town-line); }
.pet-actions.compact :deep(button:not(:disabled):hover) { background: var(--town-tint); }
.pet-actions.compact :deep(button > small) { font-size: 10px; line-height: 1.35; }
.town-friends { width: 120px; align-self: center; }
</style>
