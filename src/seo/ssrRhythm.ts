import { createRequire } from 'node:module'
import { isIPv4 } from 'node:net'

const origin = 'https://fishpi.cn'

/** 只替换服务端公开预取的连接地址，保留请求域名、TLS SNI 和证书校验。 */
export function createSsrRhythmFetch(value?: string) {
  const ip = value?.trim()
  if (!ip) return
  if (!isIPv4(ip) || !/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip)) {
    throw new Error('SSR_RHYTHM_IP 必须是内网 IPv4 地址')
  }

  const { Pool, Dispatcher1Wrapper } = createRequire(import.meta.url)('undici') as typeof import('undici')
  const pool = new Pool(origin, {
    autoSelectFamily: false,
    connect: {
      lookup(_hostname, _options, callback) {
        callback(null, ip, 4)
      },
    },
  })
  // Node 24 内置 fetch 使用 Undici 7 的 dispatcher 接口。
  const dispatcher = Number(process.versions.undici?.split('.')[0]) >= 8 ? pool : new Dispatcher1Wrapper(pool)
  return (url: string, init: RequestInit) => {
    const target = new URL(url)
    if (target.origin !== origin || !target.pathname.startsWith('/api/v3/') || (init.method ?? 'GET').toUpperCase() !== 'GET') {
      return fetch(url, init)
    }
    const options = { ...init, dispatcher, redirect: 'manual' as const }
    return fetch(url, options)
  }
}
