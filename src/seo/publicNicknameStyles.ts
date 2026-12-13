import { fetchV3MembershipStyles, membershipUserId, type MembershipStyle } from '@/api/v3-membership-styles'
import { parseVipNameConfig, type NicknamePage } from '@/composables/useVipNickname'

interface Snapshot {
  version: string
  expiresAt: number
  styles: ReadonlyMap<string, MembershipStyle | null>
}

/** 每个上游只保留一份公开数据。过期后保留版本用于条件请求，不再用旧颜色渲染。 */
export function createPublicNicknameCache() {
  let origin = ''
  let saved: Snapshot | undefined
  let pending: Promise<Snapshot | undefined> | undefined
  let retryAt = 0

  async function refresh(previous?: Snapshot): Promise<Snapshot | undefined> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = Date.now()
      const result = await fetchV3MembershipStyles(previous?.version)
      const expiresAt = started + result.maxAgeMs
      // 请求跨过最近一次会员到期时间时，只补读一次。
      if (expiresAt <= Date.now()) continue
      const styles = result.unchanged ? previous?.styles
        : new Map(result.list.map(row => [row.userId, row.style]))
      if (styles) return { version: result.version, expiresAt, styles }
    }
    return undefined
  }

  return function read(upstream: string): Promise<Snapshot | undefined> {
    if (upstream !== origin) {
      origin = upstream
      saved = pending = undefined
      retryAt = 0
    }
    if (saved && saved.expiresAt > Date.now()) return Promise.resolve(saved)
    if (pending) return pending
    if (Date.now() < retryAt) return Promise.resolve(undefined)

    const job = refresh(saved).catch(error => {
      if (pending === job) {
        if ([401, 403, 404, 410].includes(error?.status)) saved = undefined
        console.warn('[SSR nickname] 样式读取失败', error?.status || error?.code || 'network')
      }
      return undefined
    }).then(next => {
      if (pending !== job) return undefined
      pending = undefined
      if (next) saved = next
      else retryAt = Date.now() + 30_000
      return next
    })
    pending = job
    return job
  }
}

/** 只向此请求的 HTML 投影实际渲染的昵称。null 表示已查过但没有可展示样式。 */
export function createNicknamePage(snapshot: Snapshot) {
  const page: NicknamePage = {
    version: snapshot.version, maxAgeMs: Math.max(0, snapshot.expiresAt - Date.now()), styles: {},
  }
  function lookup(userId: string | number) {
    const id = membershipUserId(userId)
    if (!id) return
    const style = snapshot.styles.get(id) ?? null
    page.styles[id] = style
    return style && Object.keys(style).length ? parseVipNameConfig(true, style) : undefined
  }
  return { page, lookup }
}
