import { getCurrentInstance, reactive, ref, shallowRef, useSSRContext } from 'vue'
import { getAccessToken, onAccessTokenChange } from '@/api/http'
import type { HomePublic } from '@/seo/homePublic'
import {
  decodeNicknameStyle, fetchV3MembershipStyles, membershipUserId, NICKNAME_MAX_AGE_MS,
  resolveV3NicknameUser, type MembershipStyle,
} from '@/api/v3-membership-styles'

export const VIP_NAME_EFFECTS = [
  'rainbow',
  'neon',
  'fire',
  'ocean',
  'forest',
  'sunset',
  'metal',
  'galaxy',
] as const

export type VipNameEffect = (typeof VIP_NAME_EFFECTS)[number]

export interface VipNameConfig {
  isVip: boolean
  bold: boolean
  underline: boolean
  color: string
  effect: VipNameEffect | ''
}

const EMPTY_CONFIG: VipNameConfig = {
  isVip: false,
  bold: false,
  underline: false,
  color: '',
  effect: '',
}

// Legacy isVip only enables rendering; a missing/empty style is never membership-status evidence.
const ALIAS_TTL = 60_000, MAX_ALIASES = 2000, MAX_PENDING = 1000, FAILURE_COOLDOWN = 30_000
export interface NicknamePage {
  version: string
  maxAgeMs: number
  styles: Record<string, MembershipStyle | null>
}
interface Snapshot {
  version: string
  partial: boolean
  styles: Map<string, VipNameConfig | undefined>
}

const cache = shallowRef<Snapshot>()
const aliases = reactive(new Map<string, { id: string; at: number }>())
const freshUntil = ref(0)
export const vipNameRevision = ref(0)
let identity = getAccessToken(), generation = 0, disposed = false
let snapshot: Snapshot | undefined
let expiryTimer: ReturnType<typeof setTimeout> | undefined, retryTimer: ReturnType<typeof setTimeout> | undefined
let blockedUntil = 0, failures = 0
interface SnapshotJob { generation: number; promise: Promise<boolean>; resolve: (value: boolean) => void }
let flight: SnapshotJob | undefined
interface NameJob { generation: number; cancelled: boolean; promise: Promise<VipNameConfig> }
const names = new Map<string, NameJob>()
function nameKey(value?: string) { return value && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value.toLowerCase() : '' }
function valid(current: number) { return !import.meta.env.SSR && !disposed && current === generation }
function boundedAlias(key: string, id: string) {
  if (!aliases.has(key) && aliases.size >= MAX_ALIASES) aliases.delete(aliases.keys().next().value!)
  aliases.set(key, { id, at: Date.now() })
}
function expire() {
  if (expiryTimer !== undefined) clearTimeout(expiryTimer)
  expiryTimer = undefined
  if (!valid(generation)) return
  const clear = () => {
    expiryTimer = undefined
    freshUntil.value = 0
    cache.value = undefined
    for (const [name, alias] of aliases) if (Date.now() - alias.at >= ALIAS_TTL) aliases.delete(name)
    // 保留版本仅用于条件读取。过期样式立即移除，由可见昵称重新校验。
    vipNameRevision.value++
  }
  const remaining = freshUntil.value - Date.now()
  if (remaining <= 0) clear()
  else expiryTimer = setTimeout(clear, remaining)
}

function clearNames() {
  aliases.clear()
  for (const job of names.values()) job.cancelled = true
  names.clear()
}

function reset() {
  generation++
  flight?.resolve(false)
  flight = undefined
  freshUntil.value = 0
  cache.value = snapshot = undefined
  clearNames()
  if (expiryTimer !== undefined) clearTimeout(expiryTimer)
  if (retryTimer !== undefined) clearTimeout(retryTimer)
  expiryTimer = retryTimer = undefined
  blockedUntil = failures = 0
  vipNameRevision.value++
}

// 公开样式与登录无关。仅用户名解析可能带有账号身份，换号时取消旧解析。
const unsubscribe = onAccessTokenChange(token => {
  if (identity === token) return
  identity = token
  clearNames()
  vipNameRevision.value++
})
if (import.meta.hot) import.meta.hot.dispose(() => { unsubscribe(); disposed = true; reset() })

/** 挂载时使用和 SSR 相同的首帧。若传输中已过期，挂载完成就触发可见性校验。 */
export function hydrateVipNames(page?: NicknamePage) {
  if (!page || !valid(generation) || typeof page.version !== 'string' || !/^[0-9a-f]{64}$/.test(page.version) ||
      !Number.isSafeInteger(page.maxAgeMs) || page.maxAgeMs < 0 || page.maxAgeMs > NICKNAME_MAX_AGE_MS ||
      !page.styles || typeof page.styles !== 'object' || Array.isArray(page.styles)) return
  const rows = Object.entries(page.styles)
  if (!rows.length || rows.length > 10_000) return
  const styles: Snapshot['styles'] = new Map()
  try {
    for (const [id, style] of rows) {
      if (!membershipUserId(id)) return
      styles.set(id, style === null ? EMPTY_CONFIG : parseVipNameConfig(Object.keys(style).length > 0, decodeNicknameStyle(style)))
    }
  } catch { return }
  const seed = { version: page.version, partial: true, styles }
  snapshot = cache.value = seed
  freshUntil.value = Infinity
  return (elapsedMs: number) => {
    if (snapshot !== seed) return
    // 使用剩余时长并扣除页面启动耗时，避免浏览器和服务器的时钟差延长样式有效期。
    freshUntil.value = Date.now() + page.maxAgeMs - Math.ceil(elapsedMs)
    expire()
  }
}

function covers(id: string) {
  return snapshot && (!snapshot.partial || snapshot.styles.has(id))
}

function readSnapshot(id: string, home?: HomePublic | null): Promise<boolean> {
  if (!valid(generation)) return Promise.resolve(false)
  if (freshUntil.value > Date.now() && covers(id)) return Promise.resolve(true)
  if (flight) {
    // 首屏子集校验期间可能出现新的昵称。未变化的确认只覆盖原子集。
    const pending = flight
    return pending.promise.then(ok => ok && valid(pending.generation) && !covers(id) ? readSnapshot(id, home) : ok)
  }
  if (Date.now() < blockedUntil) return Promise.resolve(false)
  let resolve!: SnapshotJob['resolve']
  const job: SnapshotJob = { generation, promise: new Promise(done => { resolve = done }), resolve }
  flight = job
  const requestedVersion = covers(id) ? snapshot?.version : undefined
  void (async () => {
    try {
      if (!identity && home?.active()) {
        const page = await home.names()
        if (!valid(job.generation) || flight !== job) return
        // 刷新时榜单可能已经换人。仅应用新子集，未覆盖的旧 ID 保持未知。
        const finish = hydrateVipNames(page)
        if (!finish) throw new Error('首页昵称样式响应格式不正确')
        finish(0)
        failures = blockedUntil = 0
        job.resolve(true)
        return
      }
      let started = Date.now()
      let result = await fetchV3MembershipStyles(requestedVersion)
      if (valid(job.generation) && flight === job && started + result.maxAgeMs <= Date.now()) {
        started = Date.now()
        result = await fetchV3MembershipStyles(requestedVersion)
      }
      if (!valid(job.generation) || flight !== job) return
      const deadline = started + result.maxAgeMs
      if (deadline <= Date.now()) throw new Error('昵称快照在传输期间已过期')
      if (!result.unchanged) {
        const styles: Snapshot['styles'] = new Map()
        for (const { userId, style } of result.list) {
          styles.set(userId, style === null ? undefined : parseVipNameConfig(Object.keys(style).length > 0, style))
        }
        snapshot = { version: result.version, partial: false, styles }
      }
      if (!snapshot) throw new Error('缺少昵称快照')
      failures = blockedUntil = 0
      cache.value = snapshot
      freshUntil.value = deadline
      expire()
      job.resolve(true)
    } catch (error) {
      if (!valid(job.generation) || flight !== job) return
      // 补读失败时，首屏已确认的昵称仍然可以用到原到期时间。
      const aborted = (error as { code?: string })?.code === 'aborted'
      const delay = aborted ? 0 : Math.min(300_000, FAILURE_COOLDOWN * 2 ** Math.min(failures++, 4))
      blockedUntil = Date.now() + delay
      if (retryTimer !== undefined) clearTimeout(retryTimer)
      retryTimer = setTimeout(() => {
        retryTimer = undefined
        if (valid(job.generation)) vipNameRevision.value++
      }, delay)
    } finally {
      job.resolve(false)
      if (flight === job) flight = undefined
    }
  })()
  return job.promise
}

function normalizeColor(value: unknown) {
  if (typeof value !== 'string') return ''
  const color = value.trim()
  return /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color) ? color : ''
}

export function parseVipNameConfig(isVip: boolean, configJson?: string | Record<string, unknown>): VipNameConfig {
  if (!isVip) return { ...EMPTY_CONFIG }
  let raw: Record<string, unknown> = {}
  try {
    const parsed = typeof configJson === 'string' ? JSON.parse(configJson || '{}') : configJson
    raw = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    raw = {}
  }
  const selected = typeof raw.color === 'string' ? raw.color.trim() : ''
  const effect = VIP_NAME_EFFECTS.includes(selected as VipNameEffect) ? (selected as VipNameEffect) : ''
  return {
    isVip: true,
    bold: Boolean(raw.bold),
    underline: Boolean(raw.underline),
    color: effect ? '' : normalizeColor(selected),
    effect,
  }
}

export function cachedVipName(userId?: string | number, userName?: string) {
  const explicit = membershipUserId(userId)
  if (import.meta.env.SSR) {
    if (!explicit || !getCurrentInstance()) return undefined
    return useSSRContext<{ nickname?: (id: string) => VipNameConfig | undefined }>()?.nickname?.(explicit)
  }
  const live = cache.value
  if (!live || freshUntil.value <= Date.now() || !valid(generation)) return undefined
  const key = nameKey(userName), alias = !explicit && key ? aliases.get(key) : undefined
  const id = explicit || (alias && Date.now() - alias.at < ALIAS_TTL ? alias.id : '')
  if (!id) return undefined
  if (live.styles.has(id)) return live.styles.get(id)
  return live.partial ? undefined : EMPTY_CONFIG
}

export async function loadVipName(userId?: string | number, userName?: string, home?: HomePublic | null): Promise<VipNameConfig> {
  if (!valid(generation)) return { ...EMPTY_CONFIG }
  const cached = cachedVipName(userId, userName)
  if (cached) return cached
  const id = membershipUserId(userId), current = generation
  if (id) { await readSnapshot(id, home); return valid(current) ? cachedVipName(id) || { ...EMPTY_CONFIG } : { ...EMPTY_CONFIG } }
  const key = nameKey(userName)
  if (!identity || !key || Date.now() < blockedUntil) return { ...EMPTY_CONFIG }
  const alias = aliases.get(key)
  if (alias && Date.now() - alias.at < ALIAS_TTL) { await readSnapshot(alias.id); return valid(current) ? cachedVipName(alias.id) || { ...EMPTY_CONFIG } : { ...EMPTY_CONFIG } }
  const existing = names.get(key)
  if (existing) return existing.promise
  if (names.size >= MAX_PENDING) return { ...EMPTY_CONFIG }
  const job: NameJob = { generation, cancelled: false, promise: Promise.resolve({ ...EMPTY_CONFIG }) }
  job.promise = (async () => {
    try {
      const resolved = await resolveV3NicknameUser(userName!)
      if (!valid(job.generation) || job.cancelled || names.get(key) !== job) return { ...EMPTY_CONFIG }
      await readSnapshot(resolved.id)
      if (valid(job.generation) && !job.cancelled && names.get(key) === job && covers(resolved.id) && freshUntil.value > Date.now()) {
        boundedAlias(key, resolved.id)
        return cachedVipName(resolved.id) || { ...EMPTY_CONFIG }
      }
    } catch { /* No legacy profile or raw-config fallback. */ }
    finally { if (names.get(key) === job) names.delete(key) }
    return { ...EMPTY_CONFIG }
  })()
  names.set(key, job); return job.promise
}

export function invalidateVipName(_userId?: string | number, _userName?: string) {
  // A local update invalidates the complete snapshot and all older in-flight versions.
  reset()
}

export function vipNameClass(config: VipNameConfig | undefined) {
  return {
    'vip-nickname': Boolean(config?.isVip),
    'vip-nickname--effect': Boolean(config?.effect),
    [`vip-nickname--${config?.effect}`]: Boolean(config?.effect),
  }
}

export function vipNameStyle(config: VipNameConfig | undefined) {
  if (!config?.isVip) return undefined
  return {
    '--vip-color': config.color || undefined,
    '--vip-weight': config.bold ? '700' : undefined,
    '--vip-decoration-line': config.underline ? 'underline' : undefined,
  }
}
