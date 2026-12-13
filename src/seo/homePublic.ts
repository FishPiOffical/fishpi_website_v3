import { inject, type InjectionKey } from 'vue'
import type { SsrPayload } from './payload'
import type { HomeBootstrap } from '@/api/v3-home-reads'

type PublicPayload = SsrPayload & { homeReads?: HomeBootstrap | null }

// 每个浏览器应用共用一次读取。仅限首页，其他页面继续使用各自的数据源。
export interface HomePublic {
  active: () => boolean
  read: (key?: string) => Promise<PublicPayload>
  names: () => Promise<SsrPayload['nicknamePage']>
}
export const HOME_PUBLIC: InjectionKey<HomePublic> = Symbol('home-public')
export function useHomePublic() {
  return inject(HOME_PUBLIC, null)
}

export function createHomePublic(active: () => boolean): HomePublic {
  let pending: Promise<PublicPayload> | undefined
  let names: SsrPayload['nicknamePage']
  let namesUntil = 0
  async function load(): Promise<PublicPayload> {
    try {
      const started = Date.now()
      const response = await fetch('/__fp/home', {
        credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
      })
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        const payload: PublicPayload = await response.json()
        if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
          // 榜单渲染后才挂载昵称。只保留这次返回的子集，不延长样式有效期。
          names = Number.isSafeInteger(payload.nicknamePage?.maxAgeMs) ? payload.nicknamePage : undefined
          namesUntil = started + (names?.maxAgeMs ?? 0)
          return payload
        }
      }
    } catch { /* 包括响应正文断流，交给各模块独立展示重试。 */ }
    throw new Error('首页公开数据暂不可用，请稍后重试')
  }
  async function read(key?: string) {
    const payload = await (pending ??= load().finally(() => { pending = undefined }))
    const failure = key && payload.homeFailures?.[key]
    if (failure) {
      const message = failure === 'gone' ? '该首页内容已不可用' : '暂时无法获取此项内容，请稍后重试'
      throw Object.assign(new Error(message), { code: failure })
    }
    return payload
  }
  async function readNames() {
    if (namesUntil <= Date.now()) await read()
    const maxAgeMs = namesUntil - Date.now()
    return names && maxAgeMs > 0 ? { ...names, maxAgeMs } : undefined
  }
  return { active, read, names: readNames }
}
