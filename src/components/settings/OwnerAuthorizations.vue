<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { fetchAuthorizations, revokeAuthorization, type Authorization } from '@/api/v3-authorizations'
import { fpConfirm } from '@/composables/useDialog'
import { formatDateTime, timeISO } from '@/utils/time'

const labels = new Map([
  ['profile.basic', '编号、昵称和头像'], ['membership.read', '会员状态和等级'], ['points.balance.read', '积分余额'],
  ['articles.read', '文章'], ['comments.read', '评论'], ['chat.read', '聊天记录'],
  ['checkin.read', '签到情况'], ['points.history.read', '积分记录'],
  ['profile.read', '账号资料'], ['content.read', '查看内容'], ['activity.read', '查看活动'],
  ['content.write', '发布内容'], ['comments.write', '发表评论'], ['reactions.write', '参与互动'],
  ['follows.write', '管理关注'], ['notifications.read', '查看通知'], ['notifications.write', '管理通知'],
  ['activity.write', '参与活动'], ['settings.write', '修改设置'], ['uploads.write', '上传文件'],
  ['messages.read', '查看私信'], ['messages.write', '发送私信'],
])
function scopeNames(scopes: string[]) {
  return [...new Set(scopes.map(key => labels.get(key) ?? '其他权限'))].join('、')
}

const auth = useAuthStore()
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const grants = ref<Authorization[] | null>(null)
const busy = ref(false)
const feedback = ref('')
const error = ref('')
let identity: AbortController | undefined
let refreshOnReturn = false

function finish(signal: AbortSignal, refresh = false) {
  if (signal.aborted) return
  busy.value = false
  if ((refresh || refreshOnReturn) && !document.hidden) void read()
}

async function read() {
  const signal = identity?.signal
  if (!signal || signal.aborted || busy.value) return
  refreshOnReturn = false
  busy.value = true
  error.value = ''
  try {
    const rows = await fetchAuthorizations(signal)
    if (!signal.aborted) grants.value = rows
  } catch (cause) {
    if (!signal.aborted) {
      grants.value = null
      if (cause instanceof ApiError && cause.status === 404) {
        error.value = '暂时无法查看授权'
      } else {
        error.value = cause instanceof Error ? cause.message : '授权应用暂时无法读取'
      }
    }
  } finally {
    finish(signal)
  }
}

async function remove(grant: Authorization) {
  const signal = identity?.signal
  if (!signal || signal.aborted || busy.value || !grants.value?.includes(grant)) return
  busy.value = true
  let refresh = false
  try {
    const yes = await fpConfirm({
      title: '解除授权', message: `解除「${grant.name}」在所有设备上的授权？`,
      confirmText: '解除', tone: 'danger', signal,
    })
    if (!yes || signal.aborted) return
    error.value = feedback.value = ''
    await revokeAuthorization(grant.id, signal)
    if (!signal.aborted) {
      feedback.value = `「${grant.name}」已解除授权`
      refresh = true
    }
  } catch (cause) {
    if (signal.aborted) return
    if (cause instanceof ApiError && cause.status === 409) {
      feedback.value = '授权已变化，请重新确认'
      refresh = true
    } else {
      grants.value = null
      error.value = cause instanceof ApiError && cause.status >= 400 && cause.status < 500
        ? cause.message : '解除结果未知，请刷新核对'
    }
  } finally {
    finish(signal, refresh)
  }
}

watch(() => [mounted.value, !!auth.accessToken, auth.account?.oId, getAuthContextVersion()].join('|'), (_, __, cleanup) => {
  const controller = new AbortController()
  identity = controller
  cleanup(() => controller.abort())
  grants.value = null
  busy.value = false
  refreshOnReturn = false
  feedback.value = error.value = ''
  if (!mounted.value || !auth.accessToken || !auth.account?.oId) return

  let away = document.hidden
  const leave = () => {
    away = true
    refreshOnReturn = false
  }
  const resume = () => {
    if (!away || document.hidden) return
    away = false
    if (busy.value) refreshOnReturn = true
    else void read()
  }
  const options = { signal: controller.signal }
  window.addEventListener('blur', leave, options)
  window.addEventListener('focus', resume, options)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave()
    else resume()
  }, options)
  if (!away) void read()
}, { immediate: true, flush: 'sync' })
</script>

<template>
  <section id="authorizations" class="authorizations" aria-label="授权应用">
    <header class="settings-section-head">
      <h3>已授权应用</h3>
      <button class="fp-control settings-refresh" type="button" :disabled="busy" aria-label="刷新授权应用" @click="read">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-2l2 2M4 17l2 2a7 7 0 0 0 12-2" /></svg>
      </button>
    </header>
    <p v-if="feedback" role="status">{{ feedback }}</p>
    <p v-if="error" role="alert" class="grant-error">{{ error }}</p>
    <p v-else-if="grants === null && busy" role="status">正在读取授权应用…</p>
    <p v-else-if="grants?.length === 0">暂无授权应用</p>
    <ul v-if="grants?.length">
      <li v-for="grant in grants" :key="grant.id">
        <div class="grant-info">
          <strong>{{ grant.name }}</strong>
          <span>{{ scopeNames(grant.scopes) }}</span>
          <span>最近活动 <time :datetime="timeISO(grant.lastActiveAt)">{{ formatDateTime(grant.lastActiveAt) }}</time></span>
        </div>
        <button class="fp-control" type="button" :aria-label="`解除 ${grant.name} 的授权`"
          :disabled="busy" @click="remove(grant)">解除</button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.authorizations header, .authorizations li { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.authorizations h3, .authorizations ul { margin: 0; padding: 0; }
.authorizations ul { list-style: none; }
.authorizations li { padding: 12px 0; border-top: 1px solid var(--fp-divider); }
.authorizations header { margin-bottom: 10px; }
.authorizations button { flex-shrink: 0; }
.grant-info { min-width: 0; display: grid; gap: 3px; overflow-wrap: anywhere; }
.grant-info span, .authorizations p { color: var(--fp-muted); font-size: 13px; }
.authorizations .grant-error { color: var(--fp-danger); }
</style>
