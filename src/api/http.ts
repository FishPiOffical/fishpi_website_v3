import { ensureRiskCaptcha } from '@/utils/riskCaptcha'
import { captchaDiagnostic, captchaDiagnosticError, captchaDiagnosticId, captchaDiagnosticOrigin, captchaDiagnosticPath } from '@/utils/captchaDiagnostics'

export const FISHPI_UA =
  'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Safari/537.36'

export class ApiError extends Error {
  status: number
  /** captcha_required：V3 明确挑战；captcha：旧 /test 重定向。 */
  code?: string
  retryAfter?: string
  readonly diagnosticMessage?: string
  constructor(message: string, status = 0, code?: string) {
    const invalidResponse = code === 'invalid_response' || status === 502 && !code
    super(invalidResponse ? '服务暂不可用，请稍后重试' : message)
    if (invalidResponse) this.diagnosticMessage = message
    this.status = status
    this.code = code
  }
}

/** Retry-After is either whole seconds or an HTTP date. Leave time for a new attempt even if it has just expired. */
export function retryAfterAt(value: string | undefined, now: number): number {
  const header = value?.trim() ?? ''
  let deadline = NaN
  if (/^\d+$/.test(header)) deadline = now + Number(header) * 1000
  else if (/^[a-z]{3,9}, .+ GMT$/i.test(header)) deadline = Date.parse(header)
  else if (/^[a-z]{3} [a-z]{3} +\d{1,2} [\d:]{8} \d{4}$/i.test(header)) deadline = Date.parse(header + ' GMT')
  return Number.isSafeInteger(deadline) && deadline <= 8.64e15
    ? Math.max(now + 1000, deadline) : now + 60_000
}

type SsrReadGate = <T>(load: () => Promise<T>) => Promise<T>
let ssrReadGate: SsrReadGate | undefined
export function setSsrReadGate(gate: SsrReadGate) {
  if (import.meta.env.SSR) ssrReadGate = gate
}

// Browser-only transport state. SSR requests never read or mutate a shared identity.
let accessToken: string | null = null
let authVersion = 0
let refreshRejected = false
let refreshFlight: { version: number; promise: Promise<boolean> } | null = null
let credentialQueue: Promise<unknown> = Promise.resolve()
const tokenListeners = new Set<(token: string | null) => void>()
type WriteListener = (method: string, path: string) => void
const writeListeners = new Set<WriteListener>()

/** 仅通知当前账号已确认写入的路径，用于使相关读缓存失效。不传请求、凭据或回执内容。 */
export function onConfirmedWrite(listener: WriteListener) {
  if (!import.meta.env.SSR) writeListeners.add(listener)
  return () => { writeListeners.delete(listener) }
}
// These Rhythm GET endpoints each report their own quota using the same business error code.
const limitedReadResources = new Map<string, number>()

function publishToken(token: string | null) {
  if (import.meta.env.SSR) return
  if (Boolean(accessToken) !== Boolean(token)) lastHomeNetworkFailure = 0
  accessToken = token
  captchaDiagnostic('auth.changed', { authVersion, hasAccessToken: Boolean(token) })
  publicListFlights.clear()
  for (const listener of tokenListeners) listener(token)
}

/** Start a new identity boundary before login/logout, invalidating older refreshes. */
export function setAccessToken(token: string | null) {
  if (import.meta.env.SSR) return
  authVersion++
  lastHomeNetworkFailure = 0
  refreshRejected = false
  limitedReadResources.clear()
  publishToken(token)
}

/** Stable identity boundary: ordinary access-token refresh does not change this revision. */
export function getAuthContextVersion() { return import.meta.env.SSR ? 0 : authVersion }

export function getAccessToken() {
  return import.meta.env.SSR ? null : accessToken
}

export function wasRefreshRejected() {
  return !import.meta.env.SSR && refreshRejected
}

export function onAccessTokenChange(listener: (token: string | null) => void) {
  if (import.meta.env.SSR) return () => {}
  tokenListeners.add(listener)
  listener(accessToken)
  return () => { tokenListeners.delete(listener) }
}

function isV3Path(path: string) {
  return /^\/api\/v3(?:\/|$)/.test(path)
}

let homeReadsActive = false
let homeReadGeneration = 0
const HOME_READ_ORDER = ['session', 'article', 'nickname', 'redirect', 'unread', 'normal'] as const
type HomeReadKind = typeof HOME_READ_ORDER[number]
// 队列只服务首页。几个独立慢读可以重叠，启动仍错峰，认证更新单独串行。
const HOME_MAX_READS = 3
const HOME_READ_INTERVAL_MS = 75
type HomeJob = { kind: HomeReadKind; valid: () => boolean; start: () => void }
const homeReadQueue: HomeJob[] = []
let nextHomeReadAt = 0
let homeReadCount = 0
let homeSessionPending = false
let scheduled = false
let homeReadTimer: ReturnType<typeof setTimeout> | undefined
let homeSessionRestore: Promise<unknown> | null = null
let homeReadPause: ReturnType<typeof homePause> | null = null
const HOME_READ_PAUSE_KEY = 'fp.home-read-pause-until'
const HOME_NETWORK_WAIT = 15_000
let lastHomeNetworkFailure = 0

function homePause(until: number, rateLimited: boolean) {
  return {
    until, rateLimited,
    message: rateLimited ? '请求过于频繁（429），首页已暂停更新。' : '连接暂时中断，首页已暂停更新。',
  }
}

export function setHomeReadsActive(active: boolean) {
  if (homeReadsActive === active) return
  homeReadsActive = active
  homeReadGeneration++
  lastHomeNetworkFailure = 0
  // 离开首页期间冷却已结束，先释放旧状态，再让新页面的组件排队。
  if (active && homeReadPause && Date.now() >= homeReadPause.until) resumeHomeReads()
  if (active && !homeReadPause) {
    try {
      const saved = window.sessionStorage.getItem(HOME_READ_PAUSE_KEY) ?? ''
      const [deadline, reason] = saved.split(':')
      const until = Number(deadline)
      if (Number.isSafeInteger(until) && until > Date.now() && until <= 8.64e15) {
        homeReadPause = homePause(until, reason === '429')
      } else if (saved) window.sessionStorage.removeItem(HOME_READ_PAUSE_KEY)
    } catch { /* Storage may be disabled. */ }
  }
}

export function getHomeReadPause() { return homeReadPause }

/** Keep the homepage queue behind the cookie refresh and account read as one operation. */
export function withHomeSessionPriority<T>(restore: () => Promise<T>): Promise<T> {
  if (!homeReadsActive) return restore()
  const flight = Promise.resolve().then(restore)
  const barrier = flight.catch(() => {}).finally(() => {
    if (homeSessionRestore === barrier) { homeSessionRestore = null; scheduleHomeReads() }
  })
  homeSessionRestore = barrier
  return flight
}

export function resumeHomeReads(reconnected = false) {
  if (!homeReadPause || (Date.now() < homeReadPause.until && (!reconnected || homeReadPause.rateLimited))) return false
  homeReadPause = null
  lastHomeNetworkFailure = 0
  homeReadGeneration++
  try { window.sessionStorage.removeItem(HOME_READ_PAUSE_KEY) } catch { /* Storage may be disabled. */ }
  window.dispatchEvent(new Event('fp:home-reads-paused'))
  window.dispatchEvent(new Event('fp:home-reads-resumed'))
  return true
}

function isRealtimeTicket(path: string, method: string) {
  return method === 'POST' && /\/(?:realtime-ticket|realtime\/tickets)$/.test(path)
}

function homeReadKind(path: string, method: string): HomeReadKind {
  if (path === '/api/v3/auth/refresh' || path === '/api/v3/me') return 'session'
  if (method === 'GET') {
    if (/^\/api\/v3\/articles\/\d{1,32}(?:\/comments)?(?:\?|$)/.test(path)) return 'article'
    if (/^\/api\/v3\/membership\/nickname-styles(?:\?|$)/.test(path)) return 'nickname'
    if (path === '/api/v3/me/settings/functions') return 'redirect'
    if (path === '/api/v3/me/notifications/unread-count' || path === '/api/v3/me/messages/unread-count') return 'unread'
  }
  // 未读数在订阅就绪后才查，两个频道的票据也需要提前。
  if (method === 'POST' && (path === '/api/v3/realtime/tickets' || path === '/api/v3/me/messages/realtime-ticket')) return 'unread'
  return 'normal'
}

function scheduleHomeReads() {
  if (!homeReadQueue.length || scheduled) return
  scheduled = true
  queueMicrotask(drainHomeReads)
}

function drainHomeReads() {
  scheduled = false
  clearTimeout(homeReadTimer)
  // 先移除离页、换号、取消及进入冷却的任务，不让它们继续占据排队位置。
  for (let i = homeReadQueue.length - 1; i >= 0; i--) {
    if (!homeReadQueue[i]!.valid()) homeReadQueue.splice(i, 1)
  }
  if (!homeReadQueue.length || homeSessionPending || homeReadCount >= HOME_MAX_READS) return
  homeReadQueue.sort((a, b) => HOME_READ_ORDER.indexOf(a.kind) - HOME_READ_ORDER.indexOf(b.kind))
  const first = homeReadQueue[0]!
  if (first.kind !== 'session') {
    if (homeSessionRestore) return
    const wait = nextHomeReadAt - Date.now()
    if (wait > 0) {
      homeReadTimer = setTimeout(scheduleHomeReads, wait)
      return
    }
    nextHomeReadAt = Date.now() + HOME_READ_INTERVAL_MS
  }
  homeReadQueue.shift()
  first.start()
  scheduleHomeReads()
}

function queueHomeRead<T>(
  path: string, init: RequestInitExtra, run: () => Promise<T>, kind: HomeReadKind, pageGeneration?: number,
): Promise<T> {
  const generation = homeReadGeneration, version = authVersion
  const session = kind === 'session'
  const retryableTicket = isRealtimeTicket(path, (init.method || 'GET').toUpperCase())
  const pauseError = (pause: NonNullable<typeof homeReadPause>) => {
    const error = new ApiError(pause.message, 0, 'home_reads_paused')
    if (retryableTicket && pause.rateLimited) error.retryAfter = String(Math.ceil((pause.until - Date.now()) / 1_000))
    return error
  }
  const check = () => {
    if ((pageGeneration !== undefined && pageGeneration !== homeReadGeneration) || (init.credentials !== 'omit' && version !== authVersion) || init.signal?.aborted) {
      throw new ApiError('请求已取消', 0, 'aborted')
    }
    // 登录恢复优先执行；限流结束后实时订阅也能单独重新申请票据。
    if (!session && homeReadPause && !(retryableTicket && homeReadPause.rateLimited && Date.now() >= homeReadPause.until)) {
      throw pauseError(homeReadPause)
    }
  }
  const execute = async () => {
    homeReadCount++
    if (session) homeSessionPending = true
    const authenticated = !!accessToken
    const current = () => generation === homeReadGeneration && version === authVersion &&
      authenticated === !!accessToken && !init.signal?.aborted
    try {
      const result = await run()
      if (current()) lastHomeNetworkFailure = 0
      return result
    } catch (error) {
      if (!session && current() && error instanceof ApiError &&
        (error.code === 'offline' || error.status === 429 && !isResourceLimit(path, init, error.code))) {
        const now = Date.now()
        if (error.status === 429) {
          // 只持久化服务端限流，同批较短的等待时间不能覆盖较长的 Retry-After。
          const until = Math.max(homeReadPause?.until ?? 0, retryAfterAt(error.retryAfter, now))
          homeReadPause = homePause(until, true)
          try { window.sessionStorage.setItem(HOME_READ_PAUSE_KEY, until + ':429') } catch { /* Storage may be disabled. */ }
        } else if (!homeReadPause) {
          // 单个模块连接失败由它自己处理。浏览器明确离线或连续失败才暂停队列。
          const repeated = lastHomeNetworkFailure > 0 && now - lastHomeNetworkFailure < HOME_NETWORK_WAIT
          lastHomeNetworkFailure = now
          if (!repeated && window.navigator?.onLine !== false) throw error
          homeReadPause = homePause(now + HOME_NETWORK_WAIT, false)
        }
        const paused = pauseError(homeReadPause)
        window.dispatchEvent(new Event('fp:home-reads-paused'))
        throw paused
      }
      if (current() && error instanceof ApiError && error.status > 0) lastHomeNetworkFailure = 0
      throw error
    } finally {
      homeReadCount--
      if (session) homeSessionPending = false
      scheduleHomeReads()
    }
  }
  return new Promise<T>((resolve, reject) => {
    homeReadQueue.push({
      kind,
      valid() {
        try { check(); return true }
        catch (error) { reject(error); return false }
      },
      start: () => resolve(execute()),
    })
    scheduleHomeReads()
  })
}

function isCredentialPath(path: string) {
  return /^\/api\/v3\/auth\/(?:login|refresh|logout|session)(?:\?|$)/.test(path)
}

// Cookie rotations must complete in order, including logout followed immediately by login.
function queueCredentialRequest<T>(run: () => Promise<T>, signal?: AbortSignal | null): Promise<T> {
  const next = credentialQueue.then(async () => {
    // 同源标签页共用刷新 Cookie。等前一页的响应完成后，再让浏览器携带最新 Cookie。
    let started = false
    try {
      const locks = globalThis.window?.navigator?.locks
      if (locks) {
        return await locks.request('fishpi.website.credentials', { signal: signal ?? undefined }, () => {
          started = true
          return run()
        })
      }
    } catch (error) {
      if (!started && signal?.aborted) throw new ApiError('请求已取消', 0, 'aborted')
      // 浏览器禁止取锁时保留页内队列；已经发出的请求绝不在这里重发。
      if (started || !(error instanceof DOMException && error.name === 'SecurityError')) throw error
    }
    return run()
  })
  credentialQueue = next.catch(() => {})
  return next
}

// The startup probe only needs a boolean. A request refreshing its own expired token
// also needs to distinguish a terminal 401 from a temporary failure of /refresh.
async function refreshCredentials(): Promise<boolean> {
  if (import.meta.env.SSR) return false
  const version = authVersion
  if (refreshFlight?.version === version) return refreshFlight.promise
  const promise = request<{ code: number; data?: { accessToken?: string } }>('/api/v3/auth/refresh', {
    method: 'POST', __authVersion: version,
  }).then((body) => {
    if (version !== authVersion) return false
    const token = body.code === 0 && typeof body.data?.accessToken === 'string' ? body.data.accessToken : null
    if (!token) throw new ApiError('刷新响应缺少访问凭据', 502, 'invalid_response')
    publishToken(token)
    return true
  }).catch((error: unknown) => {
    // A temporary transport or captcha failure must not erase a usable identity.
    if (version !== authVersion) return false
    if (error instanceof ApiError && error.status === 401 && !isCaptchaRequired(error)) {
      refreshRejected = true
      publishToken(null)
      return false
    }
    throw error
  }).finally(() => {
    if (refreshFlight?.promise === promise) refreshFlight = null
  })
  refreshFlight = { version, promise }
  return promise
}

export async function refreshAccessToken(): Promise<boolean> {
  try { return await refreshCredentials() } catch { return false }
}

export function isCaptchaRequired(e: unknown) {
  return e instanceof ApiError && (e.code === 'captcha' || e.code === 'captcha_required')
}

let captchaRecovery: Promise<void> | null = null
let captchaRevision = 0
let captchaFailureRevision = 0
let captchaFailure: ApiError | null = null
let captchaFlowId: string | null = null

/** 同一页面共用验证屏障；队列内原请求原地重试，不重新排队造成互等。 */
function recoverCaptcha(trace: DiagnosticRequest): Promise<void> {
  const { requestId } = trace
  if (captchaRecovery) {
    trace.flowId = captchaFlowId
    captchaDiagnostic('recovery.join', { requestId, flowId: captchaFlowId })
    return captchaRecovery
  }
  const flowId = captchaDiagnosticId('flow')
  trace.flowId = flowId
  captchaFlowId = flowId
  const started = performance.now()
  captchaDiagnostic('recovery.start', { requestId, flowId, captchaRevision, failureRevision: captchaFailureRevision, authVersion, hasAccessToken: Boolean(accessToken) })
  const flight = Promise.resolve().then(() => ensureRiskCaptcha({ flowId, requestId })).then(() => {
    captchaRevision++
    captchaDiagnostic('recovery.success', { requestId, flowId, captchaRevision, durationMs: Math.round(performance.now() - started) })
    window.dispatchEvent(new Event('fp:captcha-passed'))
  }).catch((error: unknown) => {
    captchaFailureRevision++
    captchaDiagnostic('recovery.failure', { requestId, flowId, failureRevision: captchaFailureRevision, ...captchaDiagnosticError(error) })
    captchaFailure = new ApiError(error instanceof Error ? error.message : '人机验证未完成', 403, 'captcha_required')
    throw captchaFailure
  }).finally(() => {
    captchaDiagnostic('recovery.end', { flowId, durationMs: Math.round(performance.now() - started) })
    if (captchaRecovery === flight) { captchaRecovery = null; captchaFlowId = null }
  })
  captchaRecovery = flight
  return flight
}

export function isOfflineError(e: unknown) {
  return e instanceof ApiError && (e.code === 'offline' || (e.status === 0 && e.code !== 'aborted'))
}

type RequestIdentity = { version: number; authenticated: boolean; homeGeneration?: number; backgroundReport?: boolean }
function requestIdentity(): RequestIdentity {
  return { version: getAuthContextVersion(), authenticated: Boolean(getAccessToken()) }
}
function notifyOffline(identity: RequestIdentity) {
  if (identity.backgroundReport || import.meta.env.SSR || typeof window === 'undefined' || identity.version !== authVersion ||
    identity.authenticated !== Boolean(accessToken)) return
  if (identity.homeGeneration !== undefined && identity.homeGeneration !== homeReadGeneration) return
  window.dispatchEvent(new CustomEvent('fp:api-offline', { detail: { homeRead: identity.homeGeneration !== undefined } }))
}

function cancelledHomeRead(error: unknown, identity: RequestIdentity) {
  return identity.homeGeneration !== undefined && (error as { name?: string } | null)?.name === 'AbortError'
}

function asNetworkError(e: unknown, identity: RequestIdentity): never {
  if (cancelledHomeRead(e, identity)) throw new ApiError('请求已取消', 0, 'aborted')
  const msg = e instanceof Error ? e.message : String(e)
  if (/Failed to fetch|NetworkError|Load failed|network|ECONNREFUSED|ETIMEDOUT|fetch|aborted/i.test(msg)) {
    notifyOffline(identity)
    throw new ApiError('无法连接摸鱼派，请检查网络或稍后重试', 0, 'offline')
  }
  throw e instanceof Error ? e : new Error(msg)
}

async function probeCaptchaOptions(timeoutMs: number, signal?: AbortSignal): Promise<'ready' | 'captcha' | 'unavailable'> {
  if (signal?.aborted) return 'unavailable'
  const ctrl = new AbortController()
  const abort = () => ctrl.abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = window.setTimeout(abort, timeoutMs)
  try {
    const res = await fetch(resolveUrl('/api/v3/auth/captcha-options'), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
      signal: ctrl.signal,
    })
    if (res.redirected || (!res.ok && res.status !== 403) || !isJsonContentType(res.headers.get('content-type'))) {
      void res.body?.cancel().catch(() => {})
      return 'unavailable'
    }
    const body = await res.json()
    if (res.status === 403 && body?.code === 'captcha_required') return 'captcha'
    const ready = res.ok && body?.code === 0 && body?.data?.provider === 'geetest4' &&
      typeof body.data.captchaId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(body.data.captchaId)
    return ready ? 'ready' : 'unavailable'
  } catch {
    return 'unavailable'
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

/** Require a fresh, complete v3 response, including after any server-required verification. */
export async function pingApi(timeoutMs = 8000, signal?: AbortSignal): Promise<boolean> {
  if (import.meta.env.SSR) return true
  const version = authVersion
  if (captchaRecovery) await captchaRecovery
  const revision = captchaRevision, failureRevision = captchaFailureRevision
  const current = () => !signal?.aborted && version === authVersion
  if (!current()) return false
  const result = await probeCaptchaOptions(timeoutMs, signal)
  if (!current()) return false
  if (result !== 'captcha') return result === 'ready'
  if (failureRevision !== captchaFailureRevision && captchaFailure) throw captchaFailure
  if (revision === captchaRevision) {
    await recoverCaptcha({ requestId: captchaDiagnosticId('request'), attempt: 1, flowId: null })
  }
  if (!current()) return false
  const confirmed = await probeCaptchaOptions(timeoutMs, signal)
  if (!current()) return false
  if (confirmed === 'captcha') throw new ApiError('服务仍要求人机验证，请重新连接', 403, 'captcha_required')
  return confirmed === 'ready'
}

type RequestInitExtra = RequestInit & {
  /** 同一 /me 接口可用于恢复账号、只读余额或重新核对资料，不能互相替换。 */
  __bffRead?: 'startup' | 'point-balance'
  /** 非关键的后台上报或公开列表预取失败时不导航离线页、不弹窗、不重发。 */
  __backgroundReport?: boolean
  /** 内部：人机验证通过后已重试过，避免死循环 */
  __captchaRetried?: boolean
  /** Internal: an expired v3 access token has already been refreshed once. */
  __v3Retried?: boolean
  __authVersion?: number
  __svg?: boolean
  __zip?: boolean
}

function apiBase() {
  if (!import.meta.env.SSR) return String(import.meta.env?.VITE_BROWSER_API_ORIGIN || '').replace(/\/$/, '')
  const fromProcess =
    typeof globalThis !== 'undefined' &&
    'process' in globalThis &&
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  const fromEnv =
    (fromProcess && (fromProcess.VITE_API_TARGET || fromProcess.API_TARGET)) ||
    import.meta.env.VITE_API_TARGET ||
    'https://fishpi.cn'
  return String(fromEnv).replace(/\/$/, '')
}

function resolveUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path
  const base = apiBase()
  return base ? `${base}${path.startsWith('/') ? path : `/${path}`}` : path
}

export type BrowserTransport = (path: string, init: RequestInit, read?: RequestInitExtra['__bffRead']) => Promise<Response> | undefined
let browserTransport: BrowserTransport | undefined

/** 仅浏览器入口安装。身份、风控、错误和重试始终以原始 v3 路径为准。 */
export function installBrowserTransport(transport: BrowserTransport) {
  if (!import.meta.env.SSR) browserTransport = transport
  return () => { if (browserTransport === transport) browserTransport = undefined }
}

// 只有构建时已指定 HTTPS 主站的页面可以认领未派发的读取。目的地址不来自响应头。
export function hasDirectApiOrigin() {
  return !import.meta.env.SSR && apiBase().startsWith('https://')
}

export function fetchDirectApiResponse(path: string, init: RequestInit) {
  return fetch(resolveUrl(path), init)
}

export function fetchApiResponse(path: string, init: RequestInit, read?: RequestInitExtra['__bffRead']) {
  if (!import.meta.env.SSR && browserTransport && isV3Path(path) && !isCredentialPath(path)) {
    const result = browserTransport(path, init, read)
    if (result) return result
  }
  return fetchDirectApiResponse(path, init)
}

/** Headers may arrive before the connection fails; never accept a partial response body. */
async function readNetworkBody<T>(read: () => Promise<T>, signal: AbortSignal | null | undefined, identity: RequestIdentity): Promise<T> {
  try {
    return await read()
  } catch (error) {
    if (signal?.aborted || cancelledHomeRead(error, identity)) throw new ApiError('请求已取消', 0, 'aborted')
    notifyOffline(identity)
    throw new ApiError('连接中断，请检查网络或稍后重试', 0, 'offline')
  }
}

function isJsonContentType(value: string | null) {
  return Boolean(value && value.includes('application/json'))
}

function checkGateway(res: Response, identity: RequestIdentity) {
  // JSON 503 may be a resource-specific budget/business failure; retain that error locally.
  if (res.status === 502 || res.status === 504 ||
    (res.status === 503 && !isJsonContentType(res.headers.get('content-type')))) {
    notifyOffline(identity)
    throw new ApiError('摸鱼派服务暂不可用，请稍后重新连接', res.status, 'offline')
  }
}

function isRiskCaptchaPath(path: string) {
  return path.includes('/validateCaptcha') || /(^|\/)test(\?|$)/.test(path)
}

type DiagnosticRequest = { requestId: string; attempt: number; flowId: string | null }

function diagnosticRequestFields(path: string, init: RequestInitExtra, trace: DiagnosticRequest) {
  return {
    ...trace, flowId: trace.flowId ?? captchaFlowId, path: captchaDiagnosticPath(path), method: (init.method || 'GET').toUpperCase(),
    origin: captchaDiagnosticOrigin(resolveUrl(path)),
    authVersion, hasAccessToken: Boolean(accessToken), credentials: init.credentials ?? 'include',
    captchaRevision, failureRevision: captchaFailureRevision, homeReadsActive, homeReadGeneration,
    homePaused: Boolean(homeReadPause), aborted: Boolean(init.signal?.aborted),
  }
}

async function requestOnce<T = unknown>(path: string, init: RequestInitExtra, identity: RequestIdentity, trace: DiagnosticRequest): Promise<T> {
  trace.attempt++
  const started = performance.now()
  const details = diagnosticRequestFields(path, init, trace)
  captchaDiagnostic('http.start', details)
  try {
    const result = await requestOnceTransport<T>(path, init, identity, trace)
    captchaDiagnostic('http.complete', { ...details, durationMs: Math.round(performance.now() - started) })
    return result
  } catch (error) {
    captchaDiagnostic('http.error', { ...details, ...captchaDiagnosticError(error), durationMs: Math.round(performance.now() - started) })
    throw error
  }
}

function diagnosticResponse(res: Response, trace: DiagnosticRequest, authorizationAttached: boolean) {
  const serverRequestId = res.headers.get('x-request-id') || res.headers.get('request-id')
  captchaDiagnostic('http.response', {
    ...trace, status: res.status, redirected: res.redirected, authorizationAttached,
    serverRequestId: serverRequestId && /^[A-Za-z0-9._:-]{1,128}$/.test(serverRequestId) ? serverRequestId : null,
    responseType: isJsonContentType(res.headers.get('content-type')) ? 'json' : 'other',
    origin: captchaDiagnosticOrigin(res.url), path: captchaDiagnosticPath(res.url),
  })
}

function limitedReadResource(path: string, init: RequestInit) {
  if ((init.method ?? 'GET').toUpperCase() !== 'GET') return undefined
  return /^\/api\/v3\/(?:suggestions\/(?:users|tags)|chat\/mutes)(?=\?|$)/.exec(path)?.[0]
}

function isResourceLimit(path: string, init: RequestInit, code?: string) {
  if (code === 'too_many_requests') return Boolean(limitedReadResource(path, init))
  return /^\/api\/v3\/me\/pet(?:\/|\?|$)/.test(path) && (code === 'pet_rate_limited' || code === 'pet_transport_limited')
}

async function requestOnceTransport<T = unknown>(path: string, init: RequestInitExtra, identity: RequestIdentity, trace: DiagnosticRequest): Promise<T> {
  const readResource = !import.meta.env.SSR && limitedReadResource(path, init)
  if (readResource && limitedReadResources.has(readResource)) {
    const remaining = limitedReadResources.get(readResource)! - Date.now()
    if (remaining > 0) {
      const error = new ApiError('操作过于频繁，请稍后重试', 429, 'too_many_requests')
      error.retryAfter = String(Math.ceil(remaining / 1000))
      throw error
    }
    limitedReadResources.delete(readResource)
  }
  const headers = new Headers(init.headers)
  if (import.meta.env.SSR && !headers.has('User-Agent')) headers.set('User-Agent', FISHPI_UA)
  if (init.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (!import.meta.env.SSR && isV3Path(path) && !isCredentialPath(path) && init.credentials !== 'omit' && accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }

  const { __captchaRetried: _, __v3Retried: __, __authVersion: ___, __zip: ____, __svg: _____, __backgroundReport: ______,
    __bffRead, ...fetchInit } = init
  const ssrRead = import.meta.env.SSR && ssrReadGate && (init.method || 'GET').toUpperCase() === 'GET'
  let res: Response
  captchaDiagnostic('http.dispatch', { ...diagnosticRequestFields(path, init, trace), authorizationAttached: headers.has('Authorization') })
  try {
    res = await fetchApiResponse(path, {
      ...fetchInit,
      ...(ssrRead ? { redirect: 'manual' as const } : {}),
      credentials: ssrRead ? 'omit' : init.credentials ?? 'include',
      headers,
    }, init.__captchaRetried ? undefined : __bffRead)
  } catch (e) {
    if (init.signal?.aborted) throw new ApiError('请求已取消', 0, 'aborted')
    asNetworkError(e, identity)
  }

  diagnosticResponse(res, trace, headers.has('Authorization'))
  if (res.status === 429) {
    // 只在对应的接口识别业务限流码，网关或其他接口的 429 继续按普通限流处理。
    const petRequest = /^\/api\/v3\/me\/pet(?:\/|\?|$)/.test(path)
    const parkingPurchase = path === '/api/v3/me/parking/buy' && init.method?.toUpperCase() === 'POST'
    let code: string | undefined
    if ((petRequest || parkingPurchase || readResource) && isJsonContentType(res.headers.get('content-type'))) {
      const text = await readNetworkBody(() => res.text(), init.signal, identity)
      try {
        const candidate = JSON.parse(text)?.code
        if (petRequest && (candidate === 'pet_rate_limited' || candidate === 'pet_transport_limited')) code = candidate
        if (parkingPurchase && candidate === 'parking_rate_limited') code = candidate
        if (readResource && candidate === 'too_many_requests') code = candidate
      } catch { /* 无法确认来源时仍按普通限流保护。 */ }
    } else {
      void res.body?.cancel().catch(() => {})
    }
    const error = new ApiError('操作过于频繁，请稍后重试', 429, code)
    error.retryAfter = res.headers.get('Retry-After') ?? undefined
    if (readResource && code === 'too_many_requests' && identity.version === authVersion) {
      const until = retryAfterAt(error.retryAfter, Date.now())
      limitedReadResources.set(readResource, Math.max(until, limitedReadResources.get(readResource) ?? 0))
    }
    throw error
  }

  checkGateway(res, identity)

  // Rhythm BeforeRequestHandler：IP 进入验证码黑名单时 302 → /test
  try {
    const redirect = ssrRead && res.status >= 300 && res.status < 400 ? res.headers.get('Location') : null
    const pathname = (redirect ? new URL(redirect, resolveUrl(path)) : new URL(res.url)).pathname
    if (/^\/test\/?$/.test(pathname)) {
      if (ssrRead) void res.body?.cancel().catch(() => {})
      throw new ApiError('请完成人机验证后重试', 302, 'captcha')
    }
  } catch (e) {
    if (e instanceof ApiError) throw e
  }

  const binaryType = init.__svg ? 'image/svg+xml' : 'application/zip'
  const binaryLimit = init.__svg ? 512 * 1024 : MAX_PRIVATE_ZIP_BYTES
  if ((init.__zip || init.__svg) && res.ok && res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() === binaryType) {
    const declared = res.headers.get('content-length')
    if (declared && (!/^[0-9]+$/.test(declared) || Number(declared) > binaryLimit)) { await res.body?.cancel(); throw new ApiError('文件大小异常', 502, 'invalid_response') }
    const reader = res.body?.getReader()
    if (!reader) throw new ApiError('文件为空', 502, 'invalid_response')
    const parts: ArrayBuffer[] = []; let bytes = 0
    try { while (true) { const { done, value } = await readNetworkBody(() => reader.read(), init.signal, identity); if (done) break; bytes += value.byteLength; if (bytes > binaryLimit) { await reader.cancel(); throw new ApiError('文件大小异常', 502, 'invalid_response') } parts.push(new Uint8Array(value).buffer) } }
    finally { reader.releaseLock() }
    if (!bytes) throw new ApiError('文件为空', 502, 'invalid_response')
    return new Blob(parts, { type: binaryType }) as T
  }

  const text = await readNetworkBody(() => res.text(), init.signal, identity)
  const looksJson = isJsonContentType(res.headers.get('content-type')) || text.startsWith('{') || text.startsWith('[')
  if (!looksJson) {
    if (res.status === 401) throw new ApiError('请登录后重试', res.status)
    throw new ApiError('接口返回了非 JSON', res.status, 'invalid_response')
  }

  let data: T
  try {
    data = JSON.parse(text) as T
  } catch {
    throw new ApiError('无法解析接口响应', res.status, 'invalid_response')
  }

  if (path === '/validateCaptcha') {
    const code = typeof data === 'object' && data && 'code' in data ? (data as { code: unknown }).code : undefined
    captchaDiagnostic('proof.result', { ...trace, status: res.status,
      code: typeof code === 'number' ? code : 'other', reason: code === 0 ? 'accepted' : 'rejected' })
  }

  if (!res.ok) {
    const msg = typeof data === 'object' && data && 'msg' in data ? String((data as { msg?: string }).msg) : res.statusText
    const code = typeof data === 'object' && data && 'code' in data ? String((data as { code?: string | number }).code) : undefined
    throw new ApiError(msg || '请求失败', res.status, code)
  }

  if (init.__zip || init.__svg) throw new ApiError('接口未返回预期文件', 502, 'invalid_response')

  if (writeListeners.size && identity.authenticated && accessToken && identity.version === authVersion &&
    headers.has('Idempotency-Key') && headers.has('Authorization') && isV3Path(path) && !isCredentialPath(path) &&
    data && typeof data === 'object' && 'code' in data && data.code === 0) {
    const method = init.method?.toUpperCase()
    if (method && method !== 'GET') {
      for (const listener of writeListeners) {
        try { listener(method, path.split('?')[0]!) } catch { /* 刷新失败不能改变已确认的写入结果。 */ }
      }
    }
  }
  return data
}

/** Bound to the current private export service's ZIP budget. */
export const MAX_PRIVATE_ZIP_BYTES = 32 * 1024 * 1024
export function requestSvg(path: string, init: RequestInit = {}): Promise<Blob> { return request<Blob>(path, { ...init, __svg: true, cache: 'no-store' }) }
export function requestZip(path: string, init: RequestInit = {}): Promise<Blob> { return request<Blob>(path, { ...init, __zip: true }) }

// Browser-only, concurrent public-list GETs. No response cache, private reads, signals or writes.
const publicListFlights = new Map<string, Promise<unknown>>()
export async function request<T = unknown>(path: string, init: RequestInitExtra = {}): Promise<T> {
  const share = !import.meta.env.SSR && (init.method || 'GET').toUpperCase() === 'GET' &&
    Object.keys(init).every(key=>['method','cache','credentials','signal','headers','body'].includes(key)) &&
    !init.signal && !init.headers && !init.body && !init.__v3Retried && !init.__captchaRetried && !init.__zip && !init.__svg &&
    /^\/api\/v3\/(?:articles|columns(?:\/hot)?|tags|domains|breezemoons|repeater\/items)(?:\?|$)/.test(path)
  if (!share) return requestWithRetry<T>(path, init)
  const key = JSON.stringify([getAuthContextVersion(), init.credentials === 'omit' ? null : getAccessToken(), homeReadsActive ? homeReadGeneration : null, path, init.credentials || 'include', init.cache || 'default'])
  let flight = publicListFlights.get(key)
  if (!flight) { flight = requestWithRetry(path, init); publicListFlights.set(key, flight) }
  try { return structuredClone(await flight) as T }
  finally { if (publicListFlights.get(key) === flight) publicListFlights.delete(key) }
}
async function requestWithRetry<T = unknown>(path: string, init: RequestInitExtra = {}): Promise<T> {
  // Bound SSR reads, including body consumption; a slow upstream must not hang HTML forever.
  const timeout = import.meta.env.SSR && (init.method || 'GET').toUpperCase() === 'GET'
    ? AbortSignal.timeout(8000)
    : undefined
  if (timeout) init = { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout }
  const identity = requestIdentity()
  if (init.__backgroundReport) identity.backgroundReport = true
  const version = identity.version
  let sentToken: string | null = null
  const failureRevision = captchaFailureRevision
  let queuedHomeGeneration: number | undefined
  const trace: DiagnosticRequest = { requestId: captchaDiagnosticId('request'), attempt: 0, flowId: captchaFlowId }
  captchaDiagnostic('http.queued', diagnosticRequestFields(path, init, trace))
  const explicitAuthorization = new Headers(init.headers).has('Authorization')
  const valid = () => {
    if (!isRiskCaptchaPath(path) && failureRevision !== captchaFailureRevision && captchaFailure) {
      captchaDiagnostic('request.invalidated', { ...trace, reason: 'captcha-failed' })
      throw captchaFailure
    }
    if (version !== authVersion || init.signal?.aborted ||
      (queuedHomeGeneration !== undefined && queuedHomeGeneration !== homeReadGeneration)) {
      captchaDiagnostic('request.invalidated', { ...trace, reason: version !== authVersion ? 'identity-changed' : 'aborted' })
      throw new ApiError('请求已取消', 0, 'aborted')
    }
    if (init.__authVersion !== undefined && init.__authVersion !== authVersion) {
      throw new ApiError('登录状态已变更', 401, 'stale_session')
    }
  }
  const dispatch = () => {
    sentToken = getAccessToken()
    return requestOnce<T>(path, init, identity, trace)
  }
  const transport = () => !import.meta.env.SSR && isCredentialPath(path)
    ? queueCredentialRequest(() => {
      // Waiting behind another Cookie operation can cross logout/account boundaries.
      valid()
      return dispatch()
    }, init.signal) : dispatch()
  const run = async () => {
    if (!import.meta.env.SSR && !isRiskCaptchaPath(path) && captchaRecovery) {
      trace.flowId = captchaFlowId
      captchaDiagnostic('recovery.wait', { ...trace, flowId: captchaFlowId })
      await captchaRecovery
    }
    if (!import.meta.env.SSR) valid()
    const revision = captchaRevision
    try { return await transport() }
    catch (error) {
      if (import.meta.env.SSR || init.__backgroundReport || !isCaptchaRequired(error) || init.__captchaRetried || isRiskCaptchaPath(path)) throw error
      captchaDiagnostic('challenge.received', { ...diagnosticRequestFields(path, init, trace), ...captchaDiagnosticError(error), flowId: captchaFlowId })
      valid()
      // 验证前发出的迟到响应只重试，不再次打开已经完成的验证。
      if (revision === captchaRevision) await recoverCaptcha(trace)
      else captchaDiagnostic('challenge.late', { ...trace, captchaRevision, reason: 'already-passed' })
      valid()
      captchaDiagnostic('request.retry', { ...trace, captchaRevision })
      try {
        const result = await transport()
        captchaDiagnostic('request.retry-result', { ...trace, reason: 'success' })
        return result
      } catch (retryError) {
        captchaDiagnostic('request.retry-result', { ...trace, reason: 'failure', ...captchaDiagnosticError(retryError) })
        throw retryError
      }
    }
  }
  try {
    if (!import.meta.env.SSR && homeReadsActive && isV3Path(path)) {
      const method = (init.method || 'GET').toUpperCase()
      const refresh = path === '/api/v3/auth/refresh'
      if (method === 'GET' || refresh || isRealtimeTicket(path, method)) {
        const kind = homeReadKind(path, method)
        if (kind !== 'session') identity.homeGeneration = homeReadGeneration
        // 点帖时已经开始的评论由详情页接管，离开首页后仍有效，改点/离开详情由 signal 取消。
        if (kind !== 'session' && kind !== 'nickname' && !(kind === 'article' && init.signal) &&
            path !== '/api/v3/me/membership') queuedHomeGeneration = homeReadGeneration
        // Leave the homepage queue before refreshing an expired token. Refresh itself needs the queue.
        return await queueHomeRead(path, init, run, kind, queuedHomeGeneration)
      }
    }
    if (timeout && ssrReadGate) {
      return await ssrReadGate(async () => {
        try { return await run() }
        catch (error) {
          if (timeout.aborted) throw new ApiError('SSR 上游请求超时', 0, 'ssr_timeout')
          throw error
        }
      })
    }
    return await run()
  } catch (e) {
    if (init.__backgroundReport || isCaptchaRequired(e)) throw e
    // A guest 401 can come from the anonymous shield. Session restore owns refresh-cookie probing.
    if (!import.meta.env.SSR && isV3Path(path) && !isCredentialPath(path) && init.credentials !== 'omit' && !explicitAuthorization &&
      (sentToken || getAccessToken()) && e instanceof ApiError && e.status === 401 && !init.__v3Retried && version === authVersion) {
      // A late 401 may belong to the token that another request has already rotated.
      valid()
      const refreshed = getAccessToken() !== sentToken && Boolean(getAccessToken()) || await refreshCredentials()
      valid()
      if (refreshed) {
        return request<T>(path, { ...init, __v3Retried: true })
      }
    }
    if (!import.meta.env.SSR && isV3Path(path) && !isCredentialPath(path) && init.credentials !== 'omit' && !explicitAuthorization &&
      init.__v3Retried && version === authVersion && sentToken === getAccessToken() &&
      e instanceof ApiError && e.status === 401) publishToken(null)
    throw e
  }
}

export async function requestText(path: string, init: RequestInitExtra = {}): Promise<string> {
  const version = authVersion
  const trace: DiagnosticRequest = { requestId: captchaDiagnosticId('request'), attempt: 0, flowId: captchaFlowId }
  captchaDiagnostic('http.queued', diagnosticRequestFields(path, init, trace))
  if (!import.meta.env.SSR && !isRiskCaptchaPath(path) && captchaRecovery) {
    trace.flowId = captchaFlowId
    captchaDiagnostic('recovery.wait', { ...trace, flowId: captchaFlowId })
    await captchaRecovery
  }
  if (!import.meta.env.SSR && (version !== authVersion || init.signal?.aborted)) {
    throw new ApiError('请求已取消', 0, 'aborted')
  }
  const revision = captchaRevision
  try {
    return await requestTextOnce(path, init, trace)
  } catch (e) {
    if (
      !import.meta.env.SSR &&
      isCaptchaRequired(e) &&
      !init.__captchaRetried &&
      !isRiskCaptchaPath(path) && version === authVersion && !init.signal?.aborted
    ) {
      captchaDiagnostic('challenge.received', { ...diagnosticRequestFields(path, init, trace), ...captchaDiagnosticError(e) })
      if (revision === captchaRevision) await recoverCaptcha(trace)
      else captchaDiagnostic('challenge.late', { ...trace, captchaRevision, reason: 'already-passed' })
      if (version !== authVersion || init.signal?.aborted) throw e
      captchaDiagnostic('request.retry', trace)
      return requestTextOnce(path, { ...init, __captchaRetried: true }, trace)
    }
    throw e
  }
}

async function requestTextOnce(path: string, init: RequestInitExtra, trace: DiagnosticRequest) {
  trace.attempt++
  const started = performance.now()
  captchaDiagnostic('http.start', diagnosticRequestFields(path, init, trace))
  try {
    const result = await requestTextTransport(path, init, trace)
    captchaDiagnostic('http.complete', { ...trace, durationMs: Math.round(performance.now() - started) })
    return result
  } catch (error) {
    captchaDiagnostic('http.error', { ...trace, ...captchaDiagnosticError(error), durationMs: Math.round(performance.now() - started) })
    throw error
  }
}

async function requestTextTransport(path: string, init: RequestInitExtra, trace: DiagnosticRequest) {
  const identity = requestIdentity()
  const headers = new Headers(init.headers)
  if (import.meta.env.SSR && !headers.has('User-Agent')) headers.set('User-Agent', FISHPI_UA)
  const { __captchaRetried: _, ...fetchInit } = init
  let res: Response
  captchaDiagnostic('http.dispatch', { ...diagnosticRequestFields(path, init, trace), authorizationAttached: headers.has('Authorization') })
  try {
    res = await fetch(resolveUrl(path), {
      ...fetchInit,
      credentials: init.credentials ?? 'include',
      headers,
    })
  } catch (e) {
    asNetworkError(e, identity)
  }
  diagnosticResponse(res, trace, headers.has('Authorization'))
  try {
    const pathname = new URL(res.url).pathname
    if (/^\/test\/?$/.test(pathname)) {
      throw new ApiError('请完成人机验证后重试', 302, 'captcha')
    }
  } catch (e) {
    if (e instanceof ApiError) throw e
  }
  checkGateway(res, identity)
  const text = await readNetworkBody(() => res.text(), init.signal, identity)
  if (!res.ok && isJsonContentType(res.headers.get('content-type'))) {
    let code: unknown
    try { code = JSON.parse(text)?.code } catch { /* 非 JSON 错误保留原状态。 */ }
    if (code === 'captcha_required') throw new ApiError('请完成人机验证后重试', res.status, code)
  }
  if (!res.ok) throw new ApiError('读取失败，请稍后重试', res.status)
  return text
}
