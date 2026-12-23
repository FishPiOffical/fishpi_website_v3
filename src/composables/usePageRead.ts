import { nextTick, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue'

/** 仅保留当前视图最后确认的一页。请求目标与屏幕页码分开，拒绝访问时立即撤掉旧页。 */
export function usePageRead<T>(options: {
  identity: () => string | null
  fetch: (page: number) => Promise<T>
  describeError: (error: unknown) => string
  revalidateOn?: () => unknown
}) {
  const mounted = ref(false)
  const page = ref(1), requested = ref(1)
  const result = shallowRef<T | null>(null)
  const loading = ref(false), error = ref('')
  let revision = 0

  function clear() {
    revision++
    page.value = requested.value = 1
    loading.value = false
    error.value = ''
    result.value = null
  }

  async function load(next = requested.value) {
    const key = options.identity()
    if (!mounted.value || key === null || loading.value || !Number.isSafeInteger(next) || next < 1 || next > 42949672) return
    const run = ++revision
    const current = () => run === revision && mounted.value && key === options.identity()
    if (!result.value || requested.value !== next) error.value = ''
    requested.value = next
    loading.value = true
    try {
      const data = await options.fetch(next)
      if (current()) {
        error.value = ''
        result.value = data
        page.value = next
      }
    } catch (reason) {
      if (!current()) return
      const status = (reason as { status?: number } | null)?.status
      if (status && [401, 403, 404, 410].includes(status)) result.value = null
      error.value = options.describeError(reason)
    } finally {
      if (current()) loading.value = false
    }
  }

  // 同步清旧身份，在同一轮路由/账号字段全部更新后再派发，避免请求中间状态。
  watch([() => mounted.value ? options.identity() : null, options.revalidateOn ?? (() => null)], ([key], [previous]) => {
    if (key !== previous) clear()
    else { revision++; loading.value = false }
    const run = revision
    if (key !== null) void nextTick(() => { if (run === revision) void load() })
  }, { flush: 'sync' })
  onMounted(() => { mounted.value = true })
  onScopeDispose(() => { mounted.value = false; clear() })
  return { mounted, page, requested, loading, result, error, load }
}
