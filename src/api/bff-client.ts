import { ref, watch, type App, type Ref } from 'vue'
import type { Router } from 'vue-router'
import type { Pinia } from 'pinia'
import { BFF_PREFIX, businessPath, type BffMode } from '../../server/bff-routes'
import { useAuthStore } from '@/stores/auth'
import {
  fetchApiResponse, fetchDirectApiResponse, getAuthContextVersion, hasDirectApiOrigin,
  installBrowserTransport, onAccessTokenChange, type BrowserTransport,
} from './http'
import { readBffPage } from './bff-stream'

const preferenceKey = 'fp.bff.mode'
const mePath = '/api/v3/me'
const membershipPath = mePath + '/membership'
const disabled = Symbol('bff-disabled-before-dispatch')
const directRead = Symbol('bff-direct-before-dispatch')

export interface BffControl {
  available: Ref<BffMode>
  mode: Ref<BffMode>
  select: (value: BffMode) => void
}

type Call = {
  path: string
  init: RequestInit
  version: number
  resolve: (value: Promise<Response>) => void
}
type Pair = { url: string; left: string; right: string }

function matchPair(a: Call, b: Call): Pair | undefined {
  if (a.version !== b.version || a.init.signal !== b.init.signal || a.init.credentials !== b.init.credentials) return
  const bearer = new Headers(a.init.headers).get('Authorization')
  if (bearer !== new Headers(b.init.headers).get('Authorization')) return
  if (a.path === mePath && bearer) {
    const records = /^\/api\/v3\/me\/points\?p=([1-9]\d{0,7})&size=20$/.exec(b.path)
    if (records) return { url: '/pages/points/' + records[1], left: 'balance', right: 'records' }
  }
  const comments = /^\/api\/v3\/articles\/(\d{1,32})\/comments\?p=([1-9]\d{0,7})&size=20&sort=oldest&view=threads$/.exec(b.path)
  if (comments && a.path === '/api/v3/articles/' + comments[1] + (bearer ? '?includeInteractions=true' : '')) {
    return { url: '/pages/article/' + comments[1] + '/' + comments[2], left: 'body', right: 'comments' }
  }
}

export function installBff(app: App, router: Router, pinia: Pinia) {
  const capability = document.head.querySelector<HTMLMetaElement>('meta[name="fp-bff"]')
  const advertised = capability?.content
  if (advertised !== 'aggregate' && advertised !== 'gateway') return () => {}
  const auth = useAuthStore(pinia)
  // 小范围试用时保留完整入口。未选择加速的标签页不参与 BFF 请求。
  const initial = capability?.dataset.default === 'direct' ? 'direct' : advertised
  const available = ref<BffMode>(advertised), mode = ref<BffMode>(initial)
  const queue = new Set<Call>()
  let startup: {
    version: number
    route: typeof router.currentRoute.value
    timer: ReturnType<typeof setTimeout>
    id?: string
    name?: string
    feed?: string
    balance?: Response
    take: (key: string) => Promise<Response> | undefined
  } | undefined

  function clearStartup() {
    if (startup) clearTimeout(startup.timer)
    startup = undefined
  }

  function select(value: BffMode) {
    if (value !== 'direct' && (available.value === 'direct' || value !== 'gateway' && value !== available.value)) return
    clearStartup()
    mode.value = value
    try {
      if (value === initial) sessionStorage.removeItem(preferenceKey)
      else sessionStorage.setItem(preferenceKey, value)
    } catch { /* 当前页仍可切换。 */ }
  }
  try {
    const saved = sessionStorage.getItem(preferenceKey)
    if (saved === 'direct' || saved === 'gateway' || saved === advertised) mode.value = saved
  } catch { /* 存储不可用时采用服务端配置。 */ }
  app.provide<BffControl>('bffControl', { available, mode, select })

  async function send(path: string, init: RequestInit) {
    const headers = new Headers(init.headers)
    headers.set('X-FP-BFF', '1')
    const adaptive = mode.value === 'aggregate' && (init.method || 'GET').toUpperCase() === 'GET' && hasDirectApiOrigin()
    if (adaptive) headers.set('X-FP-BFF-Can-Direct', '1')
    else headers.delete('X-FP-BFF-Can-Direct')
    const response = await fetch(BFF_PREFIX + path, {
      ...init, headers, credentials: 'omit', redirect: 'error', mode: 'same-origin', cache: 'no-store',
    })
    const active = response.headers.get('X-FP-BFF-Mode')
    if (adaptive && response.status === 204 && active === 'aggregate' &&
        response.headers.get('X-FP-BFF-Dispatch') === 'direct') throw directRead
    if (response.status === 503 && (active === 'direct' || active === 'gateway' && path.startsWith('/pages/'))) {
      // 只接受节点在派发前明确返回的降级信号。网络异常、业务错误和写操作均不得自动重放。
      available.value = active
      mode.value = mode.value === 'direct' ? 'direct' : active
      clearStartup()
      if ((init.method || 'GET').toUpperCase() === 'GET') {
        void response.body?.cancel().catch(() => {})
        throw disabled
      }
    }
    return response
  }

  // 两个 GET 必须在同一轮已经被页面请求。单独重试、翻页、只缺评论时不额外发起另一项读取。
  function paired(path: string, init: RequestInit, batch: typeof startup) {
    return new Promise<Response>(resolve => {
      const call = { path, init, version: getAuthContextVersion(), resolve }
      for (const previous of queue) {
        const first = matchPair(previous, call)
        const pair = first ?? matchPair(call, previous)
        if (!pair) continue
        queue.delete(previous)
        if (pair.url === '/pages/points/1' && batch?.balance && batch === startup) {
          // 只在首屏余额和流水同时读取时使用刚完成的 /me。写后、刷新或单项重试都要重新查。
          const records = batch.take('records')
          if (records) {
            const balance = Promise.resolve(batch.balance)
            batch.balance = undefined
            previous.resolve(first ? balance : records)
            resolve(first ? records : balance)
            return
          }
        }
        const take = readBffPage(send(pair.url, init), [pair.left, pair.right])
        previous.resolve(take(first ? pair.left : pair.right)!)
        resolve(take(first ? pair.right : pair.left)!)
        return
      }
      queue.add(call)
      queueMicrotask(() => {
        if (!queue.delete(call)) return
        if (call.version !== getAuthContextVersion()) resolve(Promise.reject(new DOMException('已换号', 'AbortError')))
        else resolve(send(path, init))
      })
    })
  }

  async function start(init: RequestInit) {
    clearStartup()
    const route = router.currentRoute.value
    const tab = route.meta.watchTab
    const source = route.name === 'points' ? 'points' :
      tab === 'tags' || tab === 'users' || tab === 'breezemoons' ? tab : 'account'
    const keys = ['account', 'membership']
    if (source !== 'account') keys.push(source === 'points' ? 'records' : 'feed')
    const receive = readBffPage(send('/pages/startup/' + source, init), keys)
    // 账号赋值可能先挂载子页，也可能先触发会员读取。两种顺序都只领取各自的块一次。
    const remaining = new Set(keys)
    const take = (key: string) => {
      if (!remaining.delete(key)) return
      if (!remaining.size && startup === batch) clearStartup()
      return receive(key)
    }
    const batch: NonNullable<typeof startup> = {
      version: getAuthContextVersion(), route, take, timer: setTimeout(clearStartup, 15000),
    }
    startup = batch
    try {
      const response = await take('account')!
      if (batch === startup && response.ok) {
        const { data } = await response.clone().json()
        batch.id = data?.id
        batch.name = data?.userName
        if (source === 'points') batch.balance = Response.json({ code: 0, data: { userPoint: data?.userPoint } })
        else if (source === 'breezemoons') batch.feed = mePath + '/watching/breezemoons?p=1&size=20'
        else if (source !== 'account') batch.feed = '/api/v3/users/' + encodeURIComponent(data.userName) + '/watching?p=1&size=20&source=' + source
      }
      return response
    } finally {
      if (startup === batch && !batch.id) clearStartup()
    }
  }

  const dispatch: BrowserTransport = (path, init, read) => {
    const method = (init.method || 'GET').toUpperCase()
    if (mode.value === 'direct' || !businessPath(path, method)) return
    const get = method === 'GET'
    if (!get || mode.value === 'gateway') {
      if (startup?.balance && !get && !path.endsWith('realtime-ticket') && path !== '/api/v3/realtime/tickets' &&
          path !== '/api/v3/me/frontend-usage') clearStartup()
      return send(path, init)
    }
    if (read === 'startup' && path === mePath && router.currentRoute.value.name !== 'home') return start(init)
    const batch = startup
    const eligible = batch?.id && batch.version === getAuthContextVersion() && batch.route === router.currentRoute.value &&
        batch.id === auth.account?.oId && batch.name === auth.account?.userName && !!auth.accessToken &&
        init.credentials !== 'omit' && !init.signal && new Headers(init.headers).get('Authorization') === 'Bearer ' + auth.accessToken
    if (eligible) {
      const key = read === 'startup' && path === membershipPath ? 'membership' : batch.feed === path ? 'feed' : ''
      if (key) {
        const part = batch.take(key)
        if (part) return part
      }
    }
    if ((path === mePath && read === 'point-balance') || path.startsWith(mePath + '/points?') || /^\/api\/v3\/articles\/\d+(?:\?|\/comments\?|$)/.test(path)) {
      return paired(path, init, eligible ? batch : undefined)
    }
    return send(path, init)
  }

  const uninstall = installBrowserTransport((path, init, read) => {
    const version = getAuthContextVersion()
    return dispatch(path, init, read)?.catch(reason => {
      if (reason !== disabled && reason !== directRead) throw reason
      if (init.signal?.aborted || version !== getAuthContextVersion()) throw new DOMException('请求已取消', 'AbortError')
      // 仅对本次尚未回源的 GET 生效。复用原始请求，不携带 BFF 头，不影响标签页选择。
      return reason === directRead ? fetchDirectApiResponse(path, init) : fetchApiResponse(path, init)
    })
  })
  const offRoute = router.beforeEach(() => { clearStartup() })
  const offIdentity = onAccessTokenChange(token => {
    if (!token || startup?.version !== getAuthContextVersion()) clearStartup()
  })
  // 同一登录期间也可能改名。即便很快改回，也不能再领取旧名字下的在途结果。
  const offAccount = watch([() => auth.account?.oId, () => auth.account?.userName], ([id, name]) => {
    if (startup?.id && (startup.id !== id || startup.name !== name)) clearStartup()
  }, { flush: 'sync' })
  return () => { clearStartup(); uninstall(); offRoute(); offIdentity(); offAccount() }
}
