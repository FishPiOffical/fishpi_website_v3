<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'
import { ApiError, getAuthContextVersion } from '@/api/http'
import {
  fetchNotificationEmail, notificationEmailTypes, saveNotificationEmail, sendNotificationEmailCode, verifyNotificationEmail,
  type NotificationEmailSettings, type NotificationEmailTypes,
} from '@/api/v3-notification-email'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const { accessToken, account } = storeToRefs(auth)
const identity = () => [getAuthContextVersion(), !!accessToken.value, account.value?.oId ?? ''].join(':')
const state = ref<NotificationEmailSettings | null>(null)
const choices = ref<NotificationEmailTypes>({ replies: false, mentions: false, messages: false })
const code = ref('')
const busy = ref(false), notice = ref(''), error = ref('')
const changed = computed(() => state.value && (['replies','mentions','messages'] as const)
  .some(kind => state.value?.[kind] !== choices.value[kind]))
let active: AbortController | null = null
let mounted = false

function apply(value: NotificationEmailSettings) {
  state.value = value
  choices.value = { replies: value.replies, mentions: value.mentions, messages: value.messages }
}

async function run(action: (signal: AbortSignal, valid: () => boolean) => Promise<void>) {
  if (!mounted || busy.value || !accessToken.value || !account.value?.oId) return
  const reader = identity()
  const controller = new AbortController()
  active = controller
  const valid = () => active === controller && mounted && !controller.signal.aborted && reader === identity()
  busy.value = true
  error.value = notice.value = ''
  try {
    await action(controller.signal, valid)
  } catch (reason) {
    if (valid()) error.value = reason instanceof ApiError && reason.status === 404 ? '邮件提醒暂未开放。'
      : reason instanceof Error ? reason.message : '邮件提醒操作失败'
  } finally {
    if (valid()) { busy.value = false; active = null }
  }
}

function load() {
  return run(async (signal, valid) => {
    const current = await fetchNotificationEmail(signal)
    if (valid()) apply(current)
  })
}

function sendCode() {
  return run(async (signal, valid) => {
    await sendNotificationEmailCode(signal)
    if (valid()) notice.value = '验证邮件已发送，请查看当前绑定的邮箱。'
  })
}

function verify() {
  return run(async (signal, valid) => {
    const current = await verifyNotificationEmail(code.value.trim(), signal)
    if (valid()) { apply(current); code.value = ''; notice.value = '邮箱已验证，可以选择提醒类型。' }
  })
}

function save() {
  if (!changed.value || !state.value?.verified) return
  return run(async (signal, valid) => {
    const current = await saveNotificationEmail({ ...choices.value }, signal)
    if (valid()) { apply(current); notice.value = '邮件提醒设置已保存。' }
  })
}

function clear() {
  active?.abort()
  active = null
  busy.value = false
  state.value = null
  choices.value = { replies: false, mentions: false, messages: false }
  code.value = error.value = notice.value = ''
}

watch(identity, () => { clear(); void load() }, { flush: 'sync' })
onMounted(() => { mounted = true; void load() })
onBeforeUnmount(() => { mounted = false; clear() })
</script>

<template>
  <section class="fp-card mail-settings">
    <h2>邮件提醒</h2>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="!state && busy" role="status">正在读取邮件提醒设置…</p>
    <button v-else-if="!state" class="fp-control" type="button" @click="load">重试读取</button>
    <p v-else-if="!state.emailAvailable">设置提醒前，请先到<RouterLink to="/settings/account#bind-email">账号安全</RouterLink>绑定邮箱。</p>
    <template v-else-if="!state.verified">
      <p>验证码会发到当前绑定的邮箱。验证通过后可选择接收哪些提醒。</p>
      <button type="button" class="fp-control" :disabled="busy" @click="sendCode">发送验证码</button>
      <form @submit.prevent="verify">
        <label>邮件验证码
          <input v-model="code" class="fp-control" type="text" autocomplete="one-time-code" autocapitalize="off"
            :disabled="busy" maxlength="16" spellcheck="false" />
        </label>
        <button type="submit" class="fp-control" :disabled="busy || code.trim().length !== 16">验证邮箱</button>
      </form>
    </template>
    <form v-else @submit.prevent="save">
      <fieldset :disabled="busy">
        <legend>接收提醒的类型</legend>
        <label v-for="(label, type) in notificationEmailTypes" :key="type">
          <input v-model="choices[type]" type="checkbox" /> {{ label }}
        </label>
      </fieldset>
      <p>未读消息会合并提醒，邮件中只提供站内查看入口。</p>
      <button type="submit" class="fp-control" data-tone="primary" :disabled="busy || !changed">保存邮件提醒</button>
    </form>
    <button v-if="state && error" type="button" class="fp-control" :disabled="busy" @click="load">重新读取当前设置</button>
  </section>
</template>

<style scoped>
.mail-settings { display: grid; justify-items: start; gap: 12px; }
.mail-settings :is(h2, p) { margin: 0; }
.mail-settings form, .mail-settings fieldset { display: grid; gap: 8px; justify-items: start; min-width: 0; }
.mail-settings fieldset { padding: 0; border: 0; }
.mail-settings [role="alert"] { color: var(--fp-danger); }
</style>
