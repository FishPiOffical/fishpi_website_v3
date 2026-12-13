<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ApiError } from '@/api/http'
import { readArticleAdminPermissions, type AdminArticleAction } from '@/api/v3-article-admin'
import type { ArticleSummary } from '@/api/fishpi'
import { useV3ArticleAdminStore } from '@/stores/v3ArticleAdmin'
import { fpConfirm } from '@/composables/useDialog'
import { articleTitle } from '@/utils/text'

const props = defineProps<{ article: ArticleSummary; refreshing: boolean; refreshFailed: boolean }>()
const emit = defineEmits<{ changed: [id: string] }>()
const admin = useV3ArticleAdminStore()
const id = computed(() => props.article.oId)
const pending = computed(() => admin.pending.get(id.value))
const busy = computed(() => admin.busy.has(id.value))
const opened = ref(false)
const trigger = ref<HTMLButtonElement>()
const loading = ref(false)
const permissions = ref<Awaited<ReturnType<typeof readArticleAdminPermissions>>>()
const failure = ref('')
const notice = ref('')
const confirming = ref(false)
let read: AbortController | undefined
let confirmation: AbortController | undefined

const editUrl = computed(() => new URL('/admin/article/' + encodeURIComponent(id.value),
  import.meta.env.VITE_BROWSER_API_ORIGIN || import.meta.env.VITE_API_TARGET || 'https://fishpi.cn').href)
const labels = {
  feature: '设为优选', unfeature: '取消优选', pin: '永久置顶', unpin: '取消置顶',
} as const
const can = (action: AdminArticleAction) => {
  const rights = permissions.value
  if (!rights) return false
  if (action === 'pin') return rights.pin
  if (action === 'unpin') return rights.unpin
  return rights.edit
}
const actions = computed(() => {
  const { articlePerfect, stick } = props.article
  const items: AdminArticleAction[] = []
  if (articlePerfect === 0 || articlePerfect === 1) items.push(articlePerfect ? 'unfeature' : 'feature')
  if (stick && !stick.permanent) items.push('pin')
  if (stick?.active) items.push('unpin')
  return items.filter(can)
})
const incomplete = computed(() => permissions.value && (
  (permissions.value.edit && props.article.articlePerfect === undefined)
  || ((permissions.value.pin || permissions.value.unpin) && !props.article.stick)
))

function close() {
  read?.abort()
  confirmation?.abort()
  read = confirmation = undefined
  loading.value = opened.value = confirming.value = false
  permissions.value = undefined
  failure.value = notice.value = ''
}

async function open() {
  if (!admin.actor || loading.value) return
  close()
  opened.value = loading.value = true
  const controller = read = new AbortController()
  try {
    const rights = await readArticleAdminPermissions(admin.actor, controller.signal)
    if (!controller.signal.aborted) permissions.value = rights
  } catch (error) {
    if (!controller.signal.aborted) failure.value = error instanceof Error ? error.message : '管理权限读取失败'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function explanation(action: AdminArticleAction) {
  const temporary = props.article.stick?.active && !props.article.stick.permanent
  switch (action) {
    case 'feature': return '游客将可以浏览这篇文章，作者会收到通知和积分奖励。后台会重置文章朗读音频。'
    case 'unfeature': return '移除优选标记，游客浏览权限不会自动恢复。后台会重置文章朗读音频。'
    case 'pin': return temporary ? '将覆盖当前限时置顶。取消永久置顶后，原限时置顶不会恢复。' : '文章将一直置顶，直到管理员取消。不扣除个人积分。'
    case 'unpin': return temporary ? '将立即结束当前限时置顶。' : '文章将不再永久置顶。'
  }
}

async function run(action: AdminArticleAction, recover = false) {
  const allowed = () => opened.value && !!admin.actor && !busy.value && !props.refreshing && !props.refreshFailed
    && can(action) && (recover ? pending.value?.action === action : !pending.value && actions.value.includes(action))
  if (confirming.value || !allowed()) return
  const target = id.value
  const controller = confirmation = new AbortController()
  confirming.value = true
  failure.value = notice.value = ''
  const accepted = await fpConfirm({
    signal: controller.signal,
    title: recover ? '恢复管理操作' : labels[action],
    message: '《' + articleTitle(props.article) + '》\n' + (recover ? '将用原请求恢复「' + labels[action] + '」。' : '') + explanation(action),
    confirmText: recover ? '确认恢复' : labels[action],
  })
  if (controller.signal.aborted) return
  confirming.value = false
  if (!accepted || !allowed()) return
  try {
    await admin.submit(target, action, recover)
  } catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof ApiError && [401, 403].includes(error.status)) permissions.value = undefined
    failure.value = error instanceof Error ? error.message : '文章管理失败'
  }
}

watch([id, () => admin.identity], close, { flush: 'sync' })
// 确认期间若实时更新改变了目标状态，先让操作者看清新状态。
watch([() => props.article.articlePerfect, () => props.article.stick?.active, () => props.article.stick?.permanent], () => {
  if (!confirming.value) return
  confirmation?.abort()
  confirming.value = false
  notice.value = '文章状态已变更，请重新确认'
}, { flush: 'sync' })
watch(() => admin.completed, result => {
  if (!result || result.id !== id.value) return
  notice.value = '管理操作已确认'
  emit('changed', result.id)
})
onBeforeUnmount(close)
</script>

<template>
  <div v-if="admin.actor" class="article-admin" @keydown.esc="close(); trigger?.focus()">
    <button ref="trigger" type="button" class="admin-trigger" :aria-expanded="opened" @click="opened ? close() : open()">
      <svg viewBox="0 0 24 24" aria-hidden="true" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        <path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6z" />
        <path d="m8.5 11.5 2.5 2.5 4.5-5" />
      </svg>
      文章管理
      <svg viewBox="0 0 16 16" aria-hidden="true" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 6 5 5 5-5" /></svg>
    </button>
    <span v-if="busy" role="status">正在提交…</span>
    <span v-else-if="pending" role="status">「{{ labels[pending.action] }}」结果未确认</span>
    <span v-else-if="refreshFailed" role="alert">操作已确认，文章状态读取失败</span>
    <span v-else-if="notice && opened" role="status">{{ refreshing ? '正在更新文章…' : notice }}</span>
    <button v-if="refreshFailed" type="button" @click="emit('changed', id)">重读文章状态</button>
    <template v-if="opened">
      <span v-if="loading" role="status">正在核对权限…</span>
      <span v-if="failure" role="alert">{{ failure }}</span>
      <button v-if="!permissions && !loading" type="button" @click="open">重新核对权限</button>
      <template v-if="permissions">
        <template v-if="pending">
          <button v-if="can(pending.action)" type="button" :disabled="busy || confirming || refreshing || refreshFailed" @click="run(pending.action, true)">恢复原操作</button>
          <span v-else>当前没有恢复该操作的权限</span>
        </template>
        <template v-else-if="!refreshFailed">
          <span v-if="incomplete">部分状态暂不可用，请到后台核对</span>
          <button v-for="action of actions" :key="action" type="button" :disabled="confirming || refreshing" @click="run(action)">
            {{ labels[action] }}
          </button>
        </template>
        <a :href="editUrl" target="_blank" rel="noopener noreferrer">后台详情 ↗</a>
      </template>
    </template>
  </div>
</template>

<style scoped>
.article-admin {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin-inline-start: auto;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
}
button, a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  padding: 5px 8px;
  min-height: 30px;
  color: var(--la-link, var(--fp-primary-ink, var(--fp-primary)));
  font: inherit;
  cursor: pointer;
  text-decoration: none;
}
button:hover, a:hover, .admin-trigger[aria-expanded="true"] { background: var(--la-hover, var(--fp-primary-soft)); }
.admin-trigger { border: 1px solid var(--la-border, var(--fp-border)); color: var(--la-strong, var(--fp-title)); }
.admin-trigger[aria-expanded="true"] svg:last-child { transform: rotate(180deg); }
button:disabled { opacity: .55; cursor: wait; }
[role="alert"] { color: var(--fp-danger, #bb3746); overflow-wrap: anywhere; }
@media (pointer: coarse) { button, a { min-height: 40px; } }
@media (max-width: 540px) {
  .article-admin { column-gap: 2px; }
  button, a { padding-inline: 4px; }
  .admin-trigger { gap: 3px; }
}
</style>
