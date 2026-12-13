import { inject, type InjectionKey } from 'vue'
import type { SsrPayload } from './payload'
import type { HomeBootstrap, HomeRead } from '@/api/v3-home-reads'

type PublicPayload = SsrPayload & { homeReads?: Partial<HomeBootstrap> }
type Receive = (key: string, part: PublicPayload) => void
const streamType = 'application/x-ndjson'
const unavailable = () => new Error('首页公开数据暂不可用，请稍后重试')

// 每行是一个完整、独立的公开模块。网络断流时已交付的行仍可用，残行绝不当作成功。
async function load(receive: Receive, recentOnly: boolean) {
  const response = await fetch(recentOnly ? '/__fp/home?only=recent' : '/__fp/home', {
    credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
    headers: { Accept: recentOnly ? 'application/json' : streamType },
  })
  const type = response.headers.get('content-type')?.split(';')[0]
  if (!response.ok) throw unavailable()
  if (type === 'application/json') {
    // 滚动发布时，旧节点仍返回一次性 JSON。
    const payload = await response.json()
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw unavailable()
    receive(recentOnly ? 'recent' : '*', payload)
    return
  }
  if (type !== streamType || !response.body) throw unavailable()
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      let newline: number
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const { key, part } = JSON.parse(buffer.slice(0, newline))
        if (typeof key !== 'string' || !part || typeof part !== 'object' || Array.isArray(part)) throw unavailable()
        receive(key, part)
        buffer = buffer.slice(newline + 1)
      }
      if (done) break
    }
    if (buffer) throw unavailable()
  } finally {
    reader.releaseLock()
  }
}

// 同一应用内共享在途读取，按模块结算。显式重试可以绕过已失败的一行。
function startBatch(receive: Receive, finish: () => void, recentOnly: boolean) {
  const parts = new Map<string, PublicPayload>()
  const waiting = new Map<string, (value?: PublicPayload) => void>()
  const requests = new Map<string, Promise<PublicPayload>>()
  void load((key, part) => {
    if (parts.has(key)) return
    parts.set(key, part)
    receive(key, part)
    if (key === '*') waiting.forEach(resolve => resolve(part))
    else waiting.get(key)?.(part)
  }, recentOnly).catch(() => { /* 只拒绝还没有收到完整行的模块。 */ }).finally(() => {
    finish()
    waiting.forEach(resolve => resolve())
  })
  return {
    failed: (key: string) => !!parts.get(key)?.homeFailures?.[key],
    get(key: string) {
      const part = parts.get(key) ?? parts.get('*')
      if (part) return Promise.resolve(part)
      if (!requests.has(key)) {
        requests.set(key, new Promise((resolve, reject) => {
          waiting.set(key, data => data ? resolve(data) : reject(unavailable()))
        }))
      }
      return requests.get(key)!
    },
  }
}

export interface HomePublic {
  active: () => boolean
  cached: (key: string) => PublicPayload | undefined
  read: (key: string, restore?: boolean) => Promise<PublicPayload>
  readRecent: (restore?: boolean) => Promise<PublicPayload>
  names: () => Promise<SsrPayload['nicknamePage']>
}
export const HOME_PUBLIC: InjectionKey<HomePublic> = Symbol('home-public')
export function useHomePublic() {
  return inject(HOME_PUBLIC, null)
}

export function createHomePublic(active: () => boolean, initial?: SsrPayload): HomePublic {
  const pending: Partial<Record<'all' | 'recent', ReturnType<typeof startBatch>>> = {}
  let names: SsrPayload['nicknamePage']
  let namesUntil = 0
  // 固定的公开首页资源按原到期时间复用，不引用整份 SSR 载荷或任何登录结果。
  const saved = new Map<string, { expires: number; part: PublicPayload }>()
  function remember(key: string, expires: number | undefined, part: PublicPayload) {
    if (expires && Number.isSafeInteger(expires) && expires > Date.now() && expires <= Date.now() + 300_000) {
      saved.set(key, { expires, part: structuredClone(part) })
    }
  }
  function accept(key: string, part: SsrPayload, started: number) {
    if (key === '*' || key === 'nickname-styles') {
      names = Number.isSafeInteger(part.nicknamePage?.maxAgeMs) ? part.nicknamePage : undefined
      namesUntil = started + (names?.maxAgeMs ?? 0)
    }
    for (const [id, failure] of Object.entries(part.homeFailures ?? {})) if (failure === 'gone') saved.delete(id)
    const data = part.homeReads as Partial<HomeBootstrap> | undefined
    for (const id of Object.keys(part.homeReadExpires ?? {}) as HomeRead[]) {
      const value = data?.[id], expires = part.homeReadExpires?.[id]
      if (Array.isArray(value)) remember(id, expires, { homeReads: { [id]: value }, homeReadExpires: { [id]: expires } })
    }
    if (part.homeCheckinRanking) remember('ranking:checkin:8', part.homeRankingExpires?.checkin, { homeCheckinRanking: part.homeCheckinRanking })
    if (part.homeOnlineRanking) remember('ranking:online:8', part.homeRankingExpires?.online, { homeOnlineRanking: part.homeOnlineRanking })
    if (part.recentMembers) remember('recent-members', part.recentMembersExpires, { recentMembers: part.recentMembers })
    if (part.repeater) remember('repeater:joke', part.repeaterExpires, { repeater: part.repeater })
  }
  if (initial?.homeReads) accept('*', initial, Date.now())
  function cached(key: string) {
    const entry = saved.get(key)
    if (entry && entry.expires > Date.now()) return structuredClone(entry.part)
    saved.delete(key)
  }
  async function read(key: string, restore = false, requested: 'all' | 'recent' = 'all') {
    const restored = restore && cached(key)
    if (restored) return restored
    const scope = key === 'recent' && pending.recent ? 'recent' : requested
    if (!pending[scope] || pending[scope].failed(key)) {
      const started = Date.now()
      const batch = startBatch((id, part) => {
        if (pending[scope] === batch) accept(id, part, started)
      }, () => { if (pending[scope] === batch) delete pending[scope] }, scope === 'recent')
      pending[scope] = batch
    }
    const payload = await pending[scope].get(key)
    const failure = payload.homeFailures?.[key]
    if (failure) {
      const message = failure === 'gone' ? '该首页内容已不可用' : '暂时无法获取此项内容，请稍后重试'
      throw Object.assign(new Error(message), { code: failure })
    }
    return payload
  }
  async function readRecent(restore = true) {
    // 先让同一轮挂载的其他缺项发起整批读取，只有最新内容单独到期才单独取。
    await Promise.resolve()
    const share = pending.all && !pending.all.failed('recent')
    return read('recent', restore, share ? 'all' : 'recent')
  }
  async function readNames() {
    if (namesUntil <= Date.now()) await read('nickname-styles')
    const maxAgeMs = namesUntil - Date.now()
    return names && maxAgeMs > 0 ? { ...names, maxAgeMs } : undefined
  }
  return { active, cached, read, readRecent, names: readNames }
}
