import type { IncomingMessage, ServerResponse } from 'node:http'

// 管理操作只在经典站执行。手动替换域名的链接保留活动定位，不携带凭据或任意回跳地址。
export function contestAdminRedirect(origin: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !/^\/admin\/vote\/?(?:\?|$)/.test(req.url ?? '')) return next()
    const source = new URL(req.url!, 'http://localhost').searchParams
    const target = new URL('/admin/vote', origin)
    if (target.host === req.headers.host) return next()
    const allow = (name: string, rule: RegExp) => {
      const values = source.getAll(name)
      if (values.length !== 1 || !rule.test(values[0]!)) return false
      target.searchParams.set(name, values[0]!)
      return true
    }
    if (allow('id', /^[1-9]\d{0,18}$/)) {
      allow('section', /^(entries|ballots|audit)$/)
    } else if (!source.has('id') && !allow('new', /^1$/)) {
      allow('phase', /^(ALL|SUBMIT|REVIEW|VOTING|VERIFY|PUBLISHED)$/)
    }
    allow('p', /^[1-9]\d{0,7}$/)
    res.writeHead(302, { Location: target.href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    res.end()
  }
}
