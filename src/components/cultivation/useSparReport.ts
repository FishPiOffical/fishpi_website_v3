import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'

export function useSparReport<T>(
  wardPercent: () => number,
  read: (signal: AbortSignal) => Promise<T>,
  failure: string,
) {
  const result = shallowRef<T | null>(null)
  const pending = ref(false)
  const error = ref('')
  const expired = ref('')
  let active: AbortController | undefined

  function discard() {
    active?.abort()
    active = undefined
    pending.value = false
    result.value = null
    error.value = ''
  }

  function clear() {
    discard()
    expired.value = ''
  }

  watch(wardPercent, () => {
    if (result.value || pending.value) expired.value = '金甲丹药效已变化，上次战报已过期，请重新试打。'
    discard()
  }, { flush: 'sync' })
  onBeforeUnmount(discard)

  async function run() {
    if (pending.value) return
    discard()
    const request = new AbortController()
    active = request
    pending.value = true
    try {
      const report = await read(request.signal)
      if (active === request) {
        result.value = report
        expired.value = ''
      }
    } catch (e) {
      if (active === request) error.value = e instanceof Error ? e.message : failure
    } finally {
      if (active === request) {
        active = undefined
        pending.value = false
      }
    }
  }
  return { result, pending, error, expired, clear, run }
}

// 有药时也保留实际为零的结果。旧服未记录药效时不补零。
export function showsWard(wardPercent: number | undefined, sides: readonly { wardBlocked?: number }[]) {
  return sides.some(side => side.wardBlocked !== undefined && (side.wardBlocked > 0 || !!wardPercent))
}
