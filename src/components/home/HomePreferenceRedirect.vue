<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { getAuthContextVersion } from '@/api/http'
import { useFunctionPreferencesStore } from '@/stores/functionPreferences'
import { SITE_ORIGIN } from '@/seo/site'
import { homeRedirectBases, homeRedirectDestination } from '@/utils/homeRedirect'

const auth = useAuthStore(), route = useRoute(), router = useRouter()
const functions = useFunctionPreferencesStore()
const pending = ref(false), message = ref('')
const stayingHome = ref(false)
const offerRedirect = ref(false)
let waitingForResume = false
let mounted = false, generation = 0
const identity = () => JSON.stringify([getAuthContextVersion(), !!auth.accessToken, auth.account?.oId || ''])
const eligible = () => mounted && auth.initialized && auth.isLoggedIn && route.path === '/' && !Object.keys(route.query).length && !route.hash
async function check(recovering = false) {
  const run = ++generation, reader = identity(), entry = route.fullPath
  waitingForResume = false
  offerRedirect.value = false
  stayingHome.value = false
  pending.value = false; message.value = ''
  if (!eligible()) {
    // 带查询参数或锚点的首页无需自动跳转，也能正常展示首页活动。
    stayingHome.value = mounted && auth.initialized && auth.isLoggedIn && route.path === '/'
    return
  }
  const current = () => eligible() && run === generation && identity() === reader && route.fullPath === entry
  pending.value = true
  let navigating = false
  try {
    const settings = await functions.load()
    if (!current()) return
    const target = homeRedirectDestination(String(settings.indexRedirectURL), router,
      homeRedirectBases(SITE_ORIGIN, import.meta.env.VITE_API_TARGET, window.location.origin))
    if (target.kind === 'none') stayingHome.value = true
    else if (target.kind === 'unsupported') message.value = '首页跳转目标暂不支持，已保留首页。'
    else if (target.kind === 'target') {
      // 用户可能已经在阅读首页。冷却后的补读只提供入口，不突然切换页面。
      if (recovering) {
        offerRedirect.value = true
        message.value = '已恢复首页设置。'
        return
      }
      navigating = true
      const failure = await router.replace(target.path)
      if (failure && current()) message.value = '首页跳转未完成，已保留首页。'
    }
  } catch (error) {
    if (!current()) return
    const code = (error as { code?: string } | null)?.code
    waitingForResume = !navigating && (code === 'home_reads_paused' || code === 'offline')
    if (waitingForResume && code === 'home_reads_paused') return
    message.value = navigating ? '首页跳转未完成，已保留首页。' : '首页跳转设置读取失败，已保留首页。'
  } finally { if (run === generation) pending.value = false }
}
watch(() => JSON.stringify([auth.initialized, identity(), route.fullPath]), () => { if (mounted) void check() }, { flush: 'sync' })
function resume() { if (waitingForResume && eligible()) void check(true) }
// 偏好可能是连续断线中的第一项。首页接管恢复后只保留统一提示。
function pause() { if (waitingForResume) message.value = '' }
onMounted(() => {
  mounted = true
  window.addEventListener('fp:home-reads-paused', pause)
  window.addEventListener('fp:home-reads-resumed', resume)
  void check()
})
onBeforeUnmount(() => {
  window.removeEventListener('fp:home-reads-paused', pause)
  window.removeEventListener('fp:home-reads-resumed', resume)
  mounted = false; generation++; pending.value = false; message.value = ''
})
</script>
<template>
  <div v-if="pending || message" class="home-redirect" :class="{ 'is-loading': pending }" role="status" aria-label="首页跳转设置">
    <span v-if="pending">正在读取首页跳转设置…</span>
    <template v-else>{{ message }} <button type="button" @click="check()">{{ offerRedirect ? '前往默认页面' : '重试跳转' }}</button> <RouterLink to="/settings/function">修改首页设置</RouterLink></template>
  </div>
  <slot v-if="stayingHome || message" />
</template>
<style scoped lang="scss">
.home-redirect { margin: 0 0 10px; font-size: 12px; &.is-loading { display: none !important; } overflow-wrap: anywhere; color: var(--fp-muted); a { display: inline-block; white-space: nowrap; } button { margin: 0 8px; border: 1px solid var(--fp-border); border-radius: 6px; padding: 3px 8px; background: transparent; color: var(--fp-text); cursor: pointer; } }
</style>
