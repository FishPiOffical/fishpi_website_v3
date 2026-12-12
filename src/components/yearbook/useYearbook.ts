import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { fetchYearbook, reserveYearbook, type Yearbook } from '@/api/v3-yearbook'
import { dismissInvitation } from '@/components/yearbook/invitation'

/** 预约只负责入队，页面每次以本人状态为准。换号或离开后不保留报告。 */
export function useYearbook(mode: 'page' | 'manual' = 'page') {
  const auth = useAuthStore()
  const mounted = ref(false)
  const signedIn = computed(() => mounted.value && !!auth.accessToken && !!auth.account?.oId)
  const status = shallowRef<Yearbook>()
  const busy = ref(false)
  const error = ref('')
  const unknown = ref(false)
  let key = ''
  let active: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let delay = 15000
  let overdue = false

  // 预约期间只在服务端给出的下一个时间点核对，排队时逐步降频，隐藏页面不轮询。
  function schedule(data: Yearbook) {
    if (data.state === 'ready') return
    const next = data.state === 'upcoming' ? data.bookingAt : data.opensAt
    let ms = next - data.serverTime
    if (data.state === 'queued') {
      ms = delay
      delay = Math.min(delay * 2, 120000)
    } else if (ms <= 0) return
    timer = setTimeout(
      () => {
        if (document.hidden) overdue = true
        else void load()
      },
      Math.min(2_147_000_000, ms + 250),
    )
  }
  function resume() {
    if (!document.hidden && overdue) void load()
  }
  async function load(write = false) {
    if (!signedIn.value || busy.value || (write && (status.value?.state !== 'available' || unknown.value))) return
    clearTimeout(timer)
    overdue = false
    const controller = new AbortController()
    active = controller
    const context = getAuthContextVersion(),
      owner = auth.account?.oId
    const current = () =>
      !controller.signal.aborted &&
      signedIn.value &&
      context === getAuthContextVersion() &&
      owner === auth.account?.oId
    busy.value = true
    error.value = ''
    try {
      if (write) {
        key ||= profileOperationKey()
        unknown.value = true
        await reserveYearbook(key, controller.signal)
        if (!current()) return
        status.value = undefined
        unknown.value = false
        key = ''
      }
      const data = await fetchYearbook(controller.signal)
      if (!current()) return
      unknown.value = false
      if (data.state !== 'available') key = ''
      status.value = data
      if (data.state === 'reserved' && owner) dismissInvitation(owner, true)
      if (mode === 'page') schedule(data)
    } catch (e) {
      if (current())
        error.value = unknown.value
          ? '申请结果还没确认，请先核对进度。'
          : e instanceof Error
            ? e.message
            : '暂时无法读取年报'
    } finally {
      if (current()) {
        busy.value = false
        active = undefined
      }
    }
  }
  function reset() {
    clearTimeout(timer)
    active?.abort()
    active = undefined
    status.value = undefined
    busy.value = false
    unknown.value = false
    error.value = ''
    key = ''
    overdue = false
    delay = 15000
  }
  watch(
    () => [signedIn.value, auth.account?.oId, getAuthContextVersion(), auth.accessToken] as const,
    ([ready, id, ctx], last) => {
      if (last && last[0] === ready && id === last[1] && ctx === last[2]) return
      reset()
      if (ready && mode === 'page') void load()
    },
    { flush: 'sync' },
  )
  onMounted(() => {
    document.addEventListener('visibilitychange', resume)
    mounted.value = true
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', resume)
    mounted.value = false
    reset()
  })
  return { status, busy, error, unknown, load, signedIn }
}
