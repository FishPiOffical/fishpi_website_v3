<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ApiError, getAuthContextVersion } from '@/api/http'
import {
  fetchContest, fetchContests,
  type ContestCommand, type ContestDetail, type ContestEntryInput, type ContestPage,
} from '@/api/v3-contests'
import { useAuthStore } from '@/stores/auth'
import { useV3ContestsStore } from '@/stores/v3Contests'
import { usePageSeo } from '@/composables/usePageSeo'
import ContestHall from '@/components/contests/ContestHall.vue'
import ContestEvent from '@/components/contests/ContestEvent.vue'
import { hallQuery, phases, type Filter } from '@/components/contests/presentation'
import '@/components/contests/contests.css'

const route = useRoute()
const auth = useAuthStore()
const writes = useV3ContestsStore()
const phase = computed<Filter>(() => {
  const value = route.query.phase
  return typeof value === 'string' && Object.hasOwn(phases, value) ? value as Filter : 'ALL'
})
const page = computed(() => {
  const value = route.query.p
  return typeof value === 'string' && /^[1-9]\d{0,7}$/.test(value) && Number(value) <= 42949672 ? Number(value) : 1
})
const list = computed(() => route.query.view === 'list')
const hall = computed(() => ({ path: '/vote', query: hallQuery(phase.value, page.value, list.value) }))
const id = computed(() => {
  const raw = route.query.id
  if (raw === undefined) return ''
  return typeof raw === 'string' && /^[1-9]\d{0,18}$/.test(raw) ? raw : null
})
const adminUrl = computed(() => {
  const url = new URL('/admin/vote', import.meta.env.VITE_BROWSER_API_ORIGIN || import.meta.env.VITE_API_TARGET || 'https://fishpi.cn')
  if (id.value) {
    url.searchParams.set('id', id.value)
    url.searchParams.set('section', 'entries')
  }
  return url.href
})

const events = shallowRef<ContestPage | null>(null)
const detail = shallowRef<ContestDetail | null>(null)
const draft = shallowRef<ContestEntryInput | null>(null)
const loading = ref(false)
const error = ref('')
const notice = ref('')
const failed = ref(false)
const banner = ref<HTMLElement>()
const pendingHere = computed(() => writes.pending?.id === id.value ? writes.pending.command : null)
const recoveryLabel = computed(() => {
  const command = pendingHere.value
  if (!command) return ''
  if (command.kind === 'draw') return '领取选票'
  if (command.kind === 'entry') return '投稿《' + command.input.title + '》'
  if (command.kind === 'appeal') return '提交申诉'
  return command.choices.length ? '投给第 ' + command.choices.map(i => i + 1).join('、') + ' 项' : '弃权'
})
const identity = computed(() => auth.accessToken && auth.account?.oId
  ? JSON.stringify([getAuthContextVersion(), auth.account.oId]) : '')
const resource = computed(() => id.value === '' ? phase.value + '/' + page.value : id.value)
let read: AbortController | undefined
let generation = 0

usePageSeo(() => ({
  title: detail.value ? detail.value.contest.title + ' · 鱼派评选' : '鱼派评选',
  path: id.value ? '/vote?id=' + id.value : '/vote', robots: 'noindex',
}))

async function load() {
  read?.abort()
  events.value = detail.value = null
  error.value = ''
  loading.value = false
  if (import.meta.env.SSR || route.name !== 'contests' || !identity.value) return
  if (id.value === null) {
    error.value = '活动链接中的编号不正确，请从评选大厅重新进入。'
    return
  }
  const request = read = new AbortController()
  loading.value = true
  try {
    if (id.value) {
      const data = await fetchContest(id.value, request.signal)
      if (!request.signal.aborted) detail.value = data
    } else {
      const data = await fetchContests(page.value, phase.value, request.signal)
      if (!request.signal.aborted) events.value = data
    }
  } catch (e) {
    if (request.signal.aborted) return
    error.value = e instanceof ApiError && e.status === 404
      ? (id.value ? '找不到这场评选，请检查活动链接。' : '评选服务暂未开放，请稍后再试。')
      : e instanceof Error ? e.message : '评选读取失败，请稍后再试。'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}

watch([identity, resource], () => {
  generation++
  draft.value = null
  failed.value = false
  notice.value = ''
  void load()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { generation++; read?.abort() })

function announce(text: string, isError = false) {
  failed.value = isError
  notice.value = text
  void nextTick(() => {
    if (notice.value === text) banner.value?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  })
}

// 完成事件只通知失效。即使是离开后又回来的页面，也以最新 GET 为准。
watch(() => writes.completed, result => {
  if (!result || result.id !== id.value) return
  if (result.kind === 'entry') draft.value = null
  const messages = { entry: '作品已送审。', draw: '已领取选票。', ballot: '选票已更新。', appeal: '申诉已提交。' }
  announce(messages[result.kind])
  void load()
})

async function submit(command?: ContestCommand) {
  if (!id.value || writes.busy || (command ? !detail.value || writes.pending : !pendingHere.value)) return
  const ticket = generation
  notice.value = ''
  try {
    if (command) await writes.run(id.value, command)
    else await writes.retry()
  } catch (e) {
    if (generation !== ticket) return
    const message = e instanceof Error ? e.message : '提交失败，请稍后再试。'
    if (!writes.pending && e instanceof ApiError && (e.code === 'contest_version_changed' || e.code === 'contest_conflict')) {
      // 审核也会改变版本。只保留这次编辑的内容，重新送审必须由用户核对后发起。
      if (command?.kind === 'entry') draft.value = command.input
      announce(message + (draft.value ? ' 已在本页保留草稿，请核对最新投稿。' : ' 请核对最新状态后再操作。'), true)
      await load()
    } else {
      announce(message, true)
    }
  }
}
</script>

<template>
  <div class="contest-page fp-page">
    <nav class="contest-nav" aria-label="评选导航">
      <RouterLink :to="id === '' ? '/activity' : hall">
        <span aria-hidden="true">←</span> {{ id === '' ? '活动中心' : '评选大厅' }}
      </RouterLink>
      <a v-if="auth.account?.isAdmin === true && auth.account.capabilities?.canAccessAdmin === true"
        :href="adminUrl" target="_blank" rel="noopener noreferrer">评选管理 ↗</a>
    </nav>

    <div ref="banner" class="contest-feedback">
      <p v-if="notice" :class="{ 'contest-warn': failed }" :role="failed ? 'alert' : 'status'">{{ notice }}</p>
      <div v-if="writes.pending" class="contest-recovery" role="status">
        <span v-if="writes.busy">操作提交中…</span>
        <template v-else-if="pendingHere">
          <span>“{{ recoveryLabel }}”的结果还未确认。重试将原样提交这次操作，请先核对。</span>
          <button type="button" class="ct-button" @click="submit()">重试原操作</button>
        </template>
        <template v-else>
          <span>另有一场评选的操作尚未确认。</span>
          <RouterLink :to="{ path: '/vote', query: { id: writes.pending.id } }">回到该活动</RouterLink>
        </template>
      </div>
    </div>
    <details v-if="draft" class="contest-panel contest-draft">
      <summary>查看未提交的草稿 · {{ draft.title }}</summary>
      <img v-if="draft.imageUrl" :src="draft.imageUrl" referrerpolicy="no-referrer" alt="草稿图片" />
      <p class="ct-prose">{{ draft.content }}</p>
    </details>
    <ContestHall v-if="id === ''" :events="events" :page="page" :phase="phase" :list="list" />
    <ContestEvent v-else-if="detail" :key="generation" :detail="detail" :draft="draft"
      :disabled="writes.busy || !!writes.pending" @submit="submit" @refresh="load" />
    <div v-if="loading" class="contest-panel ct-state" role="status">正在读取{{ id ? '活动详情' : '评选活动' }}…</div>
    <div v-else-if="error" class="contest-panel ct-state" role="alert">
      <p>{{ error }}</p>
      <button v-if="id !== null" type="button" class="ct-button" @click="load">重新读取</button>
      <RouterLink v-else to="/vote">返回评选大厅</RouterLink>
    </div>
  </div>
</template>
