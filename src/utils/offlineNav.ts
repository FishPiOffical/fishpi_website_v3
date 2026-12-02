/** Vue Router has already decoded the outer from parameter; its query and fragment still belong to the target. */
export function offlineReturnPath(value: unknown, origin: string): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') ||
    /[\u0000-\u001f\u007f]/.test(value) || value.split(/[?#]/, 1)[0]?.includes('\\')) return
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || url.pathname.startsWith('//') || /^\/(?:offline|error)(?:\/|$)/i.test(url.pathname)) return
    return url.pathname + url.search + url.hash
  } catch { return }
}

/** 跳转到独立「连不上后端」页，并带上当前路径便于恢复。 */
export function goOfflinePage(from?: string) {
  if (import.meta.env.SSR || typeof window === 'undefined') return
  const { pathname, search, hash, origin } = window.location
  if (/^\/(?:error\/)?offline\/?$/i.test(pathname)) return
  const q = new URLSearchParams()
  q.set('from', offlineReturnPath(from || pathname + search + hash, origin) ?? '/')
  window.location.assign(`/offline?${q.toString()}`)
}
