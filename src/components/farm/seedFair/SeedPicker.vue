<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Farm } from '@/api/v3-farm'
import { seedPlots, type SeedFair, type SeedSource } from '@/api/v3-farm-seed-fair'
import { useFarmStore } from '@/stores/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import { describe } from '../mix'
import { useFarmChallenges } from '../useFarmChallenges'
import SeedBoard from './SeedBoard.vue'
import SeedSeals from './SeedSeals.vue'

const props = defineProps<{ farm: Farm; fair: SeedFair }>()
const store = useFarmStore()
const source = ref<SeedSource>('village')
const sources = [['village', '街坊'], ['own', '自家'], ['friend', '互关好友']] as const
const batch = ref(1)
const harvests = computed(() => props.farm.puzzles?.sources ?? [])
const own = computed(() => harvests.value[batch.value - 1])
const { peerPage, page, loading, failure, issue, peer, readPeers, turnPage } =
  useFarmChallenges(() => props.farm, () => source.value === 'friend')
const preview = computed(() => {
  if (source.value === 'village') return props.fair.sample
  const counts = source.value === 'friend' ? peer.value?.start : own.value?.counts
  return counts && seedPlots(counts)
})
const waiting = computed(() => store.busy || store.confirming || !!store.pending)
function join() {
  if (store.blocked || !preview.value) return
  if (source.value === 'village') return store.submit('seed-join', { seedSource: 'village', number: props.fair.number })
  if (source.value === 'own' && own.value) return store.submit('seed-join', { seedSource: 'own', batch: batch.value })
  if (source.value === 'friend' && peer.value)
    return store.submit('seed-join', { seedSource: 'friend', ownerId: peer.value.ownerId, issue: peer.value.issue })
}
function revisit() {
  if (!document.hidden && source.value === 'friend' && !waiting.value && !store.loading) void readPeers()
}
onMounted(() => document.addEventListener('visibilitychange', revisit))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', revisit))
</script>

<template>
  <div class="seed-main">
    <SeedBoard :crops="farm.crops" :plots="preview">
      {{ source === 'own' ? '等你收齐一茬六格田' : loading ? '正在看好友的摊位…' : '暂未选中好友题' }}
    </SeedBoard>
    <section class="town-book seed-brief">
      <div class="seed-intro">
        <div class="town-row">
          <span class="town-kicker">第一步 · 邻里种子会</span>
          <small v-if="source === 'village'">第 {{ fair.number }} / {{ fair.total }} 袋</small>
        </div>
        <h2>选一袋种子</h2>
        <p>试着换两格作物，再留两格做种，看看能省下多少种钱。</p>
      </div>
      <div class="seed-sources" role="group" aria-label="种子来源">
        <button v-for="[id, name] in sources" :key="id" type="button" :aria-pressed="source === id"
          :disabled="waiting" @click="source = id">{{ name }}</button>
      </div>
      <p v-if="source === 'village'" class="seed-advice">街坊备好了六格种法，过关就能试下一袋。</p>
      <template v-else-if="source === 'own'">
        <label v-if="harvests.length" class="seed-select">已收齐的种法
          <select v-model="batch" :disabled="store.blocked">
            <option v-for="(entry, i) in harvests" :key="i" :value="i + 1">{{ i + 1 }} · {{ describe(farm.crops, entry.counts) }}</option>
          </select>
        </label>
        <p v-else class="seed-advice" role="status">一次混种六格基础作物，全部收齐后就能用自家的种法。现在可以先试街坊的种袋。</p>
      </template>
      <template v-else>
        <div class="town-row">
          <small>只用互关好友挂出的题面</small>
          <button type="button" class="town-link" :disabled="store.blocked || loading" @click="readPeers()">
            <PetIcon name="refresh" />{{ failure ? '重试' : '刷新题目' }}
          </button>
        </div>
        <p v-if="failure" class="seed-warning" role="alert">{{ failure }}</p>
        <p v-else-if="loading" role="status">正在读取好友题…</p>
        <template v-else-if="peerPage">
          <label v-if="peerPage.items.length" class="seed-select">出题人
            <select v-model="issue" :disabled="store.blocked">
              <option v-if="!peer" disabled value="">请重新选择</option>
              <option v-for="item in peerPage.items" :key="item.issue" :value="item.issue">{{ item.name }}</option>
            </select>
          </label>
          <p v-if="issue === ''" role="status">上次的题目已不在本页，请换一袋。</p>
          <p v-else-if="!peer" role="status">{{ page === 1 ? '还没有好友挂出题目。先试街坊种袋吧。' : '这一页已经没有题了。' }}</p>
          <p v-else class="seed-advice">好友收回或不再互关时，这一袋就不能继续了。已完成的手记会保留。</p>
          <div v-if="page > 1 || peerPage.more" class="town-row">
            <button class="town-secondary" type="button" :disabled="store.blocked || page === 1" @click="turnPage(page - 1)">上一页</button>
            <span>第 {{ page }} 页</span>
            <button class="town-secondary" type="button" :disabled="store.blocked || !peerPage.more" @click="turnPage(page + 1)">下一页</button>
          </div>
        </template>
      </template>
      <button v-if="preview" type="button" class="town-cta" :disabled="store.blocked" @click="join">用这袋试种<PetIcon name="chevron" /></button>
      <button v-else type="button" class="town-secondary" :disabled="waiting" @click="source = 'village'">去选街坊种袋</button>
      <small>只在纸上试种，不占田、不扣种子和游园币。</small>
      <SeedSeals :crops="farm.crops" :seals="fair.seals" />
    </section>
  </div>
</template>
