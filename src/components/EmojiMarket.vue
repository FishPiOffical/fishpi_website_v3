<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ApiError } from '@/api/http'
import { fetchEmojiMarket, fetchEmojiMarketPack, fetchMyEmojiSubmissions, type EmojiMarketPack } from '@/api/v3-emojis'
import { imageThumbnail } from '@/utils/avatar'
import { formatDateTime } from '@/utils/time'

const props = defineProps<{ busy: boolean; refreshKey: number }>()
const emit = defineEmits<{ install: [id: string]; withdraw: [id: string] }>()
type Submission = Awaited<ReturnType<typeof fetchMyEmojiSubmissions>>['list'][number]
type PackDetail = Awaited<ReturnType<typeof fetchEmojiMarketPack>>
const tab = ref<'catalog' | 'mine'>('catalog')
const submissions = ref<Submission[]>([])
const packs = ref<EmojiMarketPack[]>([])
const pack = ref<PackDetail | null>(null)
const target = ref('')
const page = ref(1), pageCount = ref(0), loading = ref(false), error = ref('')
const statusNames = { pending: '待审核', approved: '已上架', rejected: '未上架', withdrawn: '已撤回' }
let active: AbortController | null = null

function start() {
  active?.abort()
  active = new AbortController()
  error.value = ''
  loading.value = true
  return active
}

async function load(next = 1) {
  const controller = start()
  const mine = tab.value === 'mine'
  target.value = ''
  pack.value = null
  page.value = next
  packs.value = []
  submissions.value = []
  try {
    if (mine) {
      const result = await fetchMyEmojiSubmissions(next, controller.signal)
      if (active === controller) {
        submissions.value = result.list
        pageCount.value = result.pageCount
      }
    } else {
      const result = await fetchEmojiMarket(next, controller.signal)
      if (active === controller) {
        packs.value = result.list
        pageCount.value = result.pageCount
      }
    }
  } catch (reason) {
    if (active === controller) error.value = reason instanceof ApiError && reason.status === 404
      ? '表情包目录暂未开放。' : reason instanceof Error ? reason.message : '读取表情包失败'
  } finally {
    if (active === controller) loading.value = false
  }
}

function selectTab(next: typeof tab.value) {
  if (props.busy || next === tab.value) return
  tab.value = next
  void load()
}

async function preview(id: string) {
  const controller = start()
  target.value = id
  pack.value = null
  try {
    const result = await fetchEmojiMarketPack(id, controller.signal)
    if (active === controller) pack.value = result
  } catch (reason) {
    if (active === controller) error.value = reason instanceof ApiError && reason.status === 404
      ? '这个表情包已下架。' : reason instanceof Error ? reason.message : '读取表情包失败'
  } finally {
    if (active === controller) loading.value = false
  }
}

onMounted(() => { void load() })
watch(() => props.refreshKey, () => { void load(page.value) })
onBeforeUnmount(() => { active?.abort(); active = null })
</script>

<template>
  <div class="emoji-market fp-ui">
    <nav class="fp-tabs" aria-label="表情包目录">
      <button type="button" :aria-pressed="tab === 'catalog'" :disabled="busy" @click="selectTab('catalog')">浏览表情包</button>
      <button type="button" :aria-pressed="tab === 'mine'" :disabled="busy" @click="selectTab('mine')">我的投稿</button>
    </nav>
    <button v-if="target" class="fp-control" type="button" :disabled="busy" @click="load(page)">返回目录</button>
    <p v-if="loading" role="status">正在读取…</p>
    <p v-else-if="error" role="alert">{{ error }}
      <button type="button" @click="target ? preview(target) : load(page)">重试</button>
    </p>
    <template v-else-if="pack">
      <h3>{{ pack.name }}</h3>
      <div class="market-images">
        <img v-for="item in pack.items" :key="item.url" :src="imageThumbnail(item.url, 72)" :alt="item.name"
          width="72" height="72" loading="lazy" referrerpolicy="no-referrer" />
      </div>
      <button type="button" class="fp-control" data-tone="primary" :disabled="busy" @click="emit('install', pack.id)">免费添加整包</button>
    </template>
    <template v-else-if="tab === 'mine'">
      <p v-if="!submissions.length">暂无投稿。在自定义分组的「管理分组」里可以提交。</p>
      <ul v-else>
        <li v-for="item in submissions" :key="item.id"><b>{{ item.name }}</b>
          <span>{{ statusNames[item.status] }} · {{ formatDateTime(item.submittedAt) }}</span>
          <button v-if="item.status === 'pending' || item.status === 'approved'" type="button" :disabled="busy"
            @click="emit('withdraw', item.id)">{{ item.status === 'pending' ? '撤回投稿' : '下架' }}</button>
        </li>
      </ul>
    </template>
    <template v-else>
      <p v-if="!packs.length">暂无已上架的表情包。</p>
      <ul v-else>
        <li v-for="item in packs" :key="item.id">
          <button type="button" :aria-label="'预览 ' + item.name" @click="preview(item.id)">{{ item.name }}</button>
          <span>{{ item.count }} 张</span>
        </li>
      </ul>
    </template>
    <nav v-if="!target && !loading && !error && pageCount > 1" class="fp-pagination" aria-label="表情包分页">
      <button type="button" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
      <span>{{ page }} / {{ pageCount }}</span>
      <button type="button" :disabled="page >= pageCount" @click="load(page + 1)">下一页</button>
    </nav>
  </div>
</template>

<style scoped>
.emoji-market { display: grid; gap: 12px; }
.emoji-market :is(h3, p, ul) { margin: 0; }
.emoji-market ul { list-style: none; padding: 0; }
.emoji-market li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-block: 8px;
  border-bottom: 1px solid var(--fp-divider);
  overflow-wrap: anywhere;
}
.emoji-market li span { font-size: 12px; color: var(--fp-muted); }
.market-images { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 8px; }
.market-images img { width: 100%; max-width: 84px; height: auto; aspect-ratio: 1; object-fit: contain; }
</style>
