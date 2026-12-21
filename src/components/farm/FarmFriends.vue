<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { getFarmFriends } from '@/api/v3-farm'
import { useFarmStore } from '@/stores/farm'

const store = useFarmStore()
const friends = shallowRef<Awaited<ReturnType<typeof getFarmFriends>>>()
const error = ref(''), loading = ref(false)
let sequence = 0, current = 1
async function load(page = current) {
  const serial = ++sequence, owner = store.identity
  current = page
  loading.value = true
  error.value = ''
  friends.value = undefined
  try {
    const result = await getFarmFriends(page)
    if (sequence === serial && owner === store.identity) friends.value = result
  } catch (reason) {
    if (sequence === serial) error.value = reason instanceof Error ? reason.message : '读取好友失败'
  } finally {
    if (sequence === serial) loading.value = false
  }
}
async function help(ownerId: string, revision: number) {
  await store.submit('help', { ownerId, revision })
}

watch(() => store.pending, (next, old) => {
  if (!next && old?.action === 'help' && store.identity) void load()
})
onMounted(() => void load())
onBeforeUnmount(() => { ++sequence })
</script>

<template>
  <template v-if="store.state">
    <div class="town-row">
      <h2>邻里互助</h2>
      <button type="button" class="town-secondary" :aria-pressed="store.state.visitable" :disabled="store.blocked"
        @click="store.submit('visits', { allow: !store.state.visitable })">
        {{ store.state.visitable ? '关闭照料' : '允许照料' }}
      </button>
    </div>
    <p class="town-small">开启后，互相关注的鱼友可以浇水、除草，帮作物提前成熟。只有你能收获。好友累计照料了 {{ store.state.helpCount }} 块田。</p>
    <div class="farm-neighbors town-line">
      <p v-if="loading" role="status">正在看谁需要帮忙…</p>
      <p v-else-if="error" role="alert">{{ error }} <button class="town-link" type="button" @click="load()">重试</button></p>
      <template v-else-if="friends">
        <p v-if="!friends.items.length" class="town-small">这一页暂时没有开放农场的好友。</p>
        <div v-for="person in friends.items" :key="person.id" class="town-row neighbor">
          <div><strong>{{ person.name }}</strong><p class="town-small">农场 {{ person.level }} 级 · {{ person.count ? person.count + ' 块待照料' : '田地已照料' }}</p></div>
          <button type="button" class="town-secondary" :disabled="store.blocked || !person.count" @click="help(person.id, person.revision)">帮忙</button>
        </div>
      </template>
    </div>
    <div v-if="friends && (friends.page > 1 || friends.more)" class="town-row">
      <button type="button" class="town-secondary" :disabled="friends.page === 1 || store.busy" @click="load(current - 1)">上一页</button>
      第 {{ friends.page }} 页
      <button type="button" class="town-secondary" :disabled="!friends.more || store.busy" @click="load(current + 1)">下一页</button>
    </div>
  </template>
</template>

<style scoped>
.farm-neighbors { max-height: 300px; overflow: auto; }
.neighbor { padding: 9px 0; overflow-wrap: anywhere; }
.neighbor button { flex: none; }
</style>
