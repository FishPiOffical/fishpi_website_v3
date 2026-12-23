import { createHmac, randomBytes } from 'node:crypto'
import { isIP } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import type { Request, RequestHandler, Response as Client } from 'express'
import { BFF_PREFIX, businessPath, type BffMode } from './bff-routes.ts'
import { pagePlan, type ReadPart } from './bff-pages.ts'
import type { createBffTraffic } from './bff-traffic.ts'

type Options = {
  production: boolean
  transport?: typeof fetch
  timeoutMs?: number
  traffic?: ReturnType<typeof createBffTraffic>
} & ({ mode: 'direct' } | { mode: Exclude<BffMode, 'direct'>; target: string; origin: string })

const MiB = 1024 * 1024
const error = (code: string, msg: string) => ({ code, msg })
const unavailable = error('bff_unavailable', '服务暂不可用，请稍后重试')
const invalid = error('invalid_response', '接口返回异常，请稍后重试')
const tooMany = error('too_many_requests', '操作过于频繁，请稍后重试')
const testChallenge = error('captcha_required', '请完成人机验证后重试')

function originOf(raw: string, production: boolean) {
  const url = new URL(raw)
  if (url.origin + '/' !== url.href || (url.protocol !== 'https:' &&
      (production || url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('BFF 只允许固定 HTTPS 源或本地测试源')
  }
  return url.origin
}

// 仅保存短时计数。聚合按实际最多可能发出的读取数收费，不跨请求合并个人数据。
function createBudget() {
  const secret = randomBytes(32)
  const counts = new Map<string, number>()
  let resetAt = 0, active = 0
  return (ip: string, bearer: string | undefined, cost: number) => {
    if (Date.now() >= resetAt) {
      resetAt = Date.now() + 10000
      counts.clear()
    }
    const keys: [string, number][] = [[ip, 900]]
    if (bearer) keys.push([createHmac('sha256', secret).update(bearer).digest('base64'), 300])
    if (active + cost > 96 || counts.size >= 16384 ||
        keys.some(([key, limit]) => (counts.get(key) ?? 0) + cost > limit)) return
    for (const [key] of keys) counts.set(key, (counts.get(key) ?? 0) + cost)
    active += cost
    return () => { active -= cost }
  }
}

function clientAddress(req: Request, production: boolean) {
  const peer = req.socket.remoteAddress
  // 生产 Node 只监听回环。专用头必须由本机反代覆盖，绝不采用浏览器提交的转发链。
  if (!production) return peer
  if (peer !== '127.0.0.1' && peer !== '::1' && peer !== '::ffff:127.0.0.1') return
  const ip = req.get('x-fp-client-ip')
  return ip && isIP(ip) ? ip : undefined
}

function reply(res: Client, status: number, data: unknown) {
  if (res.destroyed || res.writableEnded) return
  res.status(status).type('application/json').end(JSON.stringify(data))
}

function retryAfter(response: Response) {
  const value = response.headers.get('retry-after')
  return value && value.length <= 128 && /^[\w ,:+-]+$/.test(value) ? value : undefined
}

async function boundedBytes(response: Response, limit: number) {
  if (Number(response.headers.get('content-length')) > limit || !response.body) {
    await response.body?.cancel()
    throw new Error('invalid_length')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) {
        await reader.cancel()
        throw new Error('invalid_length')
      }
      chunks.push(value)
    }
    return Buffer.concat(chunks, length)
  } finally { reader.releaseLock() }
}

async function requestBytes(req: Request, limit: number) {
  if (Number(req.headers['content-length']) > limit) return null
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > limit) return null
    chunks.push(chunk)
  }
  if (!req.complete) throw new Error('incomplete_body')
  return length ? new Uint8Array(Buffer.concat(chunks, length)) : undefined
}

function jsonResponse(status: number, data: unknown) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}

export function createBff(options: Options): RequestHandler {
  const { production, mode } = options
  const enabled = mode === 'aggregate' || mode === 'gateway'
  const origin = options.mode === 'direct' ? '' : originOf(options.origin, production)
  const target = options.mode === 'direct' ? '' : originOf(options.target, production)
  const host = origin && new URL(origin).host
  const transport = options.transport ?? fetch
  const acquire = createBudget()

  return async (req, res) => {
    const began = performance.now()
    const markFirstPart = () => {
      if (!res.headersSent) res.set('Server-Timing', 'fp_bff;dur=' + (performance.now() - began).toFixed(1))
    }
    res.set({
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-FP-BFF-Mode': enabled ? mode : 'direct',
    })
    if (!enabled) return reply(res, 503, error('bff_disabled', '已切回直连，请刷新页面'))
    const ip = clientAddress(req, production)
    const site = req.get('sec-fetch-site'), source = req.get('origin')
    const method = req.method
    if (!ip || req.get('x-fp-bff') !== '1' || (site && site !== 'same-origin') ||
        (source && source !== origin) || (method !== 'GET' && source !== origin) || req.get('host') !== host) {
      return reply(res, 403, error('forbidden', '请从本站发起请求'))
    }
    const path = req.url
    if (req.originalUrl !== BFF_PREFIX + path || req.get('content-encoding') ||
        !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ||
        (method === 'GET' && (req.get('transfer-encoding') || Number(req.get('content-length')) > 0))) {
      return reply(res, 400, error('invalid_request', '请求不受支持'))
    }
    const auth = req.get('authorization')
    if (auth !== undefined && !/^Bearer [A-Za-z0-9._~+/-]{1,4096}={0,2}$/.test(auth)) {
      return reply(res, 401, error('unauthorized', '访问凭据格式不正确'))
    }
    const plan = method === 'GET' ? pagePlan(path, !!auth) : undefined
    if (plan && mode !== 'aggregate') return reply(res, 503, error('bff_disabled', '页面聚合已停用'))
    if (!plan && !businessPath(path, method)) return reply(res, 404, error('not_found', '接口不存在'))
    if (plan?.login && !auth) return reply(res, 401, error('unauthorized', '请登录后重试'))
    const release = acquire(ip, auth, plan?.cost ?? 1)
    if (!release) {
      res.set('Retry-After', '10')
      return reply(res, 429, tooMany)
    }

    const controller = new AbortController()
    let failedStatus = 502
    const abort = () => controller.abort()
    req.once('aborted', abort)
    res.once('close', abort)
    try {
      // 必须完成来源、权限、路由和本地额度检查，且整次请求尚未派发。
      // 只有明确支持直连的页面加速客户端才能收到此信号，不采用上游同名响应头。
      if (mode === 'aggregate' && method === 'GET' && req.get('x-fp-bff-can-direct') === '1' &&
          options.traffic?.wouldQueueBehindOthers(ip)) {
        markFirstPart()
        res.status(204).set('X-FP-BFF-Dispatch', 'direct').end()
        return
      }
      const headers = new Headers({ Accept: 'application/json' })
      // 开发机回环地址只用于本机限流，绝不能把它当作用户的真实来源发往主站。
      if (production) {
        headers.set('X-Forwarded-For', ip)
        headers.set('X-Real-IP', ip)
      }
      if (auth) headers.set('Authorization', auth)
      if (source) headers.set('Origin', source)
      const agent = req.get('user-agent')
      if (agent) headers.set('User-Agent', agent.slice(0, 1024))

      async function upstream(api: string, body?: Uint8Array<ArrayBuffer>) {
        const timeout = AbortSignal.timeout(options.timeoutMs ?? (plan ? 12000 : 30000))
        options.traffic?.dispatched(ip)
        const response = await transport(target + api, {
          method, headers, body, signal: AbortSignal.any([controller.signal, timeout]),
          credentials: 'omit', redirect: 'manual', cache: 'no-store',
        })
        if (response.status >= 300 && response.status < 400) {
          await response.body?.cancel()
          const location = new URL(response.headers.get('location') || '/', target)
          return location.origin === target && /^\/test\/?$/.test(location.pathname)
            ? jsonResponse(403, testChallenge) : jsonResponse(502, invalid)
        }
        return response
      }

      if (plan) {
        res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' })
        const read: ReadPart = async (key, api, limit, project) => {
          // 让正文先争取入口名额，不等它返回。取消时连评论请求也不发。
          if (key === 'comments' && options.traffic?.articleLeadMs) await delay(options.traffic.articleLeadMs)
          if (controller.signal.aborted) return
          let status = 503, data: Record<string, unknown> | undefined, failure = unavailable
          let retry: string | undefined
          try {
            const response = await upstream(api)
            status = response.status
            retry = retryAfter(response)
            const raw = await boundedBytes(response, response.ok ? limit : 64 * 1024)
            const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))
            if (response.ok && parsed?.code === 0) data = project(parsed.data)
            else {
              if (response.ok) status = 400
              const code = typeof parsed?.code === 'string' && /^[\w.-]{1,80}$/.test(parsed.code) ? parsed.code : 'read_failed'
              failure = error(code, '读取失败，请稍后重试')
            }
          } catch {
            // HTTP 拒绝和限流即使返回坏正文也必须保留，不能让旧授权内容继续可见。
            if (status >= 200 && status < 400) status = 503
            failure = status === 429 ? tooMany : unavailable
          }
          if (controller.signal.aborted || res.destroyed) return
          const envelope = data ? { code: 0, data } : failure
          markFirstPart()
          res.write(JSON.stringify({ key, status, retry, envelope }) + '\n')
          if ('flush' in res && typeof res.flush === 'function') res.flush()
          return data
        }
        await plan.run(read)
        if (!res.destroyed) res.end()
        return
      }

      // 单个业务请求保持原方法、请求体字节及幂等键。包括写入、二进制在内均只发一次。
      let body: Uint8Array<ArrayBuffer> | undefined
      if (method !== 'GET') {
        const contentType = req.get('content-type'), idempotency = req.get('idempotency-key')
        if (contentType) headers.set('Content-Type', contentType)
        if (idempotency) headers.set('Idempotency-Key', idempotency)
        const bytes = await requestBytes(req, 22 * MiB)
        if (bytes === null) return reply(res, 413, error('body_too_large', '请求体过大'))
        body = bytes
      }
      const response = await upstream(path, body)
      if ([401, 403, 404, 410, 429].includes(response.status)) failedStatus = response.status
      const retry = retryAfter(response)
      if (retry) res.set('Retry-After', retry)
      const type = response.headers.get('content-type')?.split(';')[0]?.toLowerCase().trim()
      const binary = response.ok && (type === 'application/zip' || type === 'image/svg+xml')
      if (response.status === 204) { res.status(204).end(); return }
      if (!binary && type !== 'application/json') {
        await response.body?.cancel()
        return reply(res, response.ok ? 502 : response.status, invalid)
      }
      const bytes = await boundedBytes(response, binary ? (type === 'application/zip' ? 32 * MiB : 512 * 1024) : 22 * MiB)
      if (binary) res.set('Content-Disposition', 'attachment')
      markFirstPart()
      res.status(response.status).set('Content-Type', binary ? type : 'application/json; charset=utf-8').end(bytes)
    } catch {
      // 连接中断后的写入结果未知。禁止在这里切换目标重放，也不输出上游异常或请求内容。
      if (!res.headersSent) reply(res, failedStatus, unavailable)
      else res.destroy()
    } finally {
      req.off('aborted', abort)
      res.off('close', abort)
      release()
    }
  }
}
