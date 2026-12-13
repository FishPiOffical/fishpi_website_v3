const START_INTERVAL_MS = 500
const HOME_INTERVAL_MS = 100
const HOME_QUEUE_LIMIT = 11 // 十个首页资源和一次共享的昵称快照读取
const HOME_QUEUE_TIMEOUT_MS = 8_000
const MAX_IN_FLIGHT = 2
const INITIAL_COOLDOWN_MS = 30_000
const MAX_BACKOFF_MS = 300_000

function retryAfterMs(value: string | undefined, now: number) {
  if (!value) return 0
  return /^\d+$/.test(value) ? Number(value) * 1000 : Math.max(0, Date.parse(value) - now) || 0
}

export function createSsrUpstreamGate() {
  let nextStart = 0
  let nextHomeStart = 0
  const queue: { priority: number; expires: number; start: () => void; reject: (e: Error) => void }[] = []
  let scheduled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let opening = true
  let inFlight = 0
  let retryAt = 0
  let backoff = INITIAL_COOLDOWN_MS
  let transportFailures = 0
  let probing = false
  let generation = 0
  let captchaBlocked = false

  const deferred = () => Object.assign(new Error('SSR 上游请求暂缓'), {
    code: captchaBlocked ? 'ssr_upstream_captcha' : 'ssr_deferred',
  })

  async function launch<T>(load: () => Promise<T>): Promise<T> {
    const probe = retryAt !== 0
    if (probe) probing = true
    const startedIn = generation
    nextStart = Date.now() + START_INTERVAL_MS
    nextHomeStart = Date.now() + HOME_INTERVAL_MS
    inFlight++
    try {
      const result = await load()
      if (startedIn === generation) {
        transportFailures = 0
        if (probe) {
          retryAt = 0
          backoff = INITIAL_COOLDOWN_MS
          captchaBlocked = false
        }
      }
      return result
    } catch (error) {
      const failure = error as { status?: number; code?: string; retryAfter?: string }
      const captcha = failure?.code === 'captcha' || failure?.code === 'captcha_required'
      const rateLimited = failure?.status === 429 || captcha
      const transportFailed = failure?.code === 'offline' || failure?.code === 'ssr_timeout'
      const failedAt = Date.now()
      const retryAfter = retryAfterMs(failure?.retryAfter, failedAt)
      if (startedIn === generation && (rateLimited || (transportFailed && ++transportFailures >= 2) || probe)) {
        captchaBlocked = captcha
        retryAt = failedAt + Math.max(backoff, retryAfter)
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
        generation++
      } else if (rateLimited && retryAfter) {
        retryAt = Math.max(retryAt, failedAt + retryAfter)
      } else if (startedIn === generation && !transportFailed) {
        transportFailures = 0
      }
      throw error
    } finally {
      inFlight--
      if (probe) probing = false
      if (!queue.length && !inFlight) opening = true
      schedule()
    }
  }

  function schedule() {
    // Gather the synchronous fan-out before choosing the first two requests.
    if (!queue.length || scheduled) return
    scheduled = true
    queueMicrotask(drain)
  }

  function drain() {
    scheduled = false
    clearTimeout(timer)
    const now = Date.now()
    if (now < retryAt) {
      for (const job of queue.splice(0)) job.reject(deferred())
      return
    }
    if (probing || (retryAt && inFlight) || inFlight >= MAX_IN_FLIGHT) return
    if (now < nextHomeStart) {
      timer = setTimeout(schedule, nextHomeStart - now)
      return
    }
    let slots = opening && !retryAt ? MAX_IN_FLIGHT - inFlight : 1
    queue.sort((a, b) => a.priority - b.priority)
    while (queue.length && slots > 0) {
      const job = queue.shift()!
      if (now >= job.expires) {
        job.reject(deferred())
        continue
      }
      opening = false
      job.start()
      slots--
    }
    if (queue.length && !probing && inFlight < MAX_IN_FLIGHT) timer = setTimeout(schedule, HOME_INTERVAL_MS)
  }

  return async function run<T>(load: () => Promise<T>, homePriority?: number): Promise<T> {
    const now = Date.now()
    if (now < retryAt || probing || (retryAt && inFlight)) throw deferred()
    if (homePriority === undefined) {
      if (now < nextStart || inFlight >= MAX_IN_FLIGHT) throw deferred()
      return launch(load)
    }
    if (queue.length >= HOME_QUEUE_LIMIT) throw deferred()
    return new Promise<T>((resolve, reject) => {
      queue.push({ priority: homePriority, expires: now + HOME_QUEUE_TIMEOUT_MS, start: () => resolve(launch(load)), reject })
      schedule()
    })
  }
}
