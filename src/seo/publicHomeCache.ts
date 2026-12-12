export const PUBLIC_HOME_CACHE_TTL_MS = 300_000

/** Only anonymous public DTOs belong here; never cache an app, HTML or private state. */
export function createPublicHomeCache(ttlMs = PUBLIC_HOME_CACHE_TTL_MS, capacity = 16, refreshAheadMs = 0) {
  type Entry = { expires: number; value: unknown; refreshAttempted?: boolean }
  const values = new Map<string, Entry>()
  const pending = new Map<string, Promise<Entry>>()
  return async function read<T>(key: string, load: () => Promise<T>, serveStale = false, onExpiry?: (expires: number) => void): Promise<T> {
    function deliver(entry: Entry) {
      onExpiry?.(entry.expires)
      return structuredClone(entry.value) as T
    }
    const cached = values.get(key)
    const now = Date.now()
    const fresh = cached && cached.expires > now
    if (fresh) {
      if (cached.refreshAttempted || cached.expires - now > refreshAheadMs) return deliver(cached)
      // One early attempt per snapshot. Failure leaves its real expiry and normal expiry behavior intact.
      cached.refreshAttempted = true
    }
    const immediate = fresh || serveStale ? cached : undefined
    let task = pending.get(key)
    if (!task) {
      task = Promise.resolve().then(load).then(value => {
        if (!values.has(key) && values.size >= capacity) values.delete(values.keys().next().value!)
        const entry = { expires: Date.now() + ttlMs, value: structuredClone(value) }
        values.set(key, entry)
        return entry
      }).catch(error => {
        if (([401, 403, 404, 410].includes(error?.status) || ['unauthorized', 'forbidden', 'not_found', 'gone'].includes(error?.code)) && values.get(key) === cached) values.delete(key)
        throw error
      }).finally(() => { pending.delete(key) })
      pending.set(key, task)
    }
    if (immediate) {
      void task.catch(() => {})
      return deliver(immediate)
    }
    return deliver(await task)
  }
}
