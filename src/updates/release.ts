export interface Release {
  id: string
  version: string
  changes: string[]
}

const releaseId = /^[a-f0-9]{16}$/
const CHECK_INTERVAL = 15 * 60_000
const FOCUS_INTERVAL = 60_000

export function parseRelease(value: unknown): Release {
  const { id, version, changes } = (value ?? {}) as Partial<Release>
  if (typeof id !== 'string' || !releaseId.test(id)
    || typeof version !== 'string' || !/^\d{4}\.\d{2}\.\d{2}\.[1-9]\d{0,3}$/.test(version)
    || !Array.isArray(changes) || !changes.length || changes.length > 6
    || changes.some(line => typeof line !== 'string' || !line.trim() || line.length > 80 || /[<>\p{Cc}\u2028\u2029]/u.test(line))) {
    throw new Error('版本说明格式错误')
  }
  return { id, version, changes }
}

async function readRelease(signal: AbortSignal) {
  const response = await fetch('/__fp/version.json', {
    credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal,
    headers: { Accept: 'application/json' },
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) {
    throw new Error('无法读取版本说明')
  }
  return parseRelease(await response.json())
}

/** 页面版本随 HTML 一起下发，不能拿上一位登录用户或其他标签页的版本作为比较基准。 */
export function watchReleases(onChange: (release: Release | null) => void) {
  const current = document.head.querySelector<HTMLMetaElement>('meta[name="fp-release"]')?.content
  if (!current || !releaseId.test(current)) return
  let registration: ServiceWorkerRegistration | undefined
  let checkedAt = 0
  let reading: AbortController | undefined
  let announced = ''
  const lifetime = new AbortController()
  const { signal } = lifetime

  // 自动检查只在前台运行。点击更新时独立复核，连续发布或回滚不能沿用过期的确认。
  async function check(): Promise<Release | null> {
    if (signal.aborted || !navigator.onLine) throw new Error('网络暂不可用')
    reading?.abort()
    const task = reading = new AbortController()
    const timer = setTimeout(() => task.abort(), 8000)
    checkedAt = Date.now()
    try {
      const latest = await readRelease(task.signal)
      task.signal.throwIfAborted()
      const next = latest.id === current ? null : latest
      if (latest.id !== announced) {
        announced = latest.id
        onChange(next)
        // 普通的首次安装不会触发弹窗。即使浏览器禁止注册，也能从同源清单发现更新。
        if (next && registration && !registration.installing) void registration.update().catch(() => {})
      }
      return next
    } finally {
      clearTimeout(timer)
      if (reading === task) reading = undefined
    }
  }

  function inspect() {
    if (document.hidden) {
      // 后台收到新版 Worker 通知时先不联网，回到前台立即补查。
      checkedAt = 0
      return
    }
    if (reading || !navigator.onLine || signal.aborted) return
    void check().catch(() => { /* 发布切换或短暂离线时保留当前页面，下一次再查。 */ })
  }
  function resume() {
    if (Date.now() - checkedAt >= FOCUS_INTERVAL) inspect()
  }
  async function start() {
    inspect()
    try {
      registration = await navigator.serviceWorker?.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      if (!registration || signal.aborted) return
      registration.addEventListener('updatefound', inspect, { signal })
      navigator.serviceWorker.addEventListener('controllerchange', inspect, { signal })
    } catch {
      // 隐私模式、受限 WebView 等环境仍可按版本清单手动更新。
    }
  }
  if (document.readyState === 'complete') void start()
  else window.addEventListener('load', start, { signal, once: true })
  document.addEventListener('visibilitychange', resume, { signal })
  window.addEventListener('focus', resume, { signal })
  window.addEventListener('pageshow', resume, { signal })
  window.addEventListener('online', inspect, { signal })
  window.addEventListener('vite:preloadError', inspect, { signal })
  const interval = window.setInterval(inspect, CHECK_INTERVAL)

  return {
    verify: check,
    activate(id: string) {
      // 新脚本并不拦截网络请求，页面可以直接向服务器请求最新 HTML。
      const worker = registration?.waiting ?? registration?.installing
      worker?.postMessage({ type: 'fp:activate-release', id })
    },
    stop() {
      lifetime.abort()
      reading?.abort()
      clearInterval(interval)
    },
  }
}
