import { v3Only } from './server/v3-only.ts'
import { createBff } from './server/bff.ts'
import { createBffTraffic } from './server/bff-traffic.ts'
import { BFF_PREFIX } from './server/bff-routes.ts'
import { contestAdminRedirect } from './server/contest-admin.ts'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { loadEnv } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const isProd = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT || 5173)
const root = __dirname

const env = loadEnv(isProd ? 'production' : 'development', root, '')
const apiTarget = process.env.VITE_API_TARGET || env.VITE_API_TARGET || 'https://fishpi.cn'
process.env.VITE_API_TARGET = apiTarget
const configuredMode = process.env.FP_BFF_MODE || env.FP_BFF_MODE || (isProd ? 'direct' : 'aggregate')
const bffMode = ['gateway', 'aggregate'].includes(configuredMode) ? configuredMode : 'direct'
const bffOptIn = (process.env.FP_BFF_OPT_IN || env.FP_BFF_OPT_IN) === 'true'
const sharedInterval = process.env.FP_BFF_SHARED_INTERVAL_MS ?? env.FP_BFF_SHARED_INTERVAL_MS
const bffOrigins = process.env.FP_BFF_ORIGINS || env.FP_BFF_ORIGINS ||
  (isProd ? process.env.VITE_SITE_ORIGIN || env.VITE_SITE_ORIGIN : 'http://127.0.0.1:' + port)

const FISHPI_UA =
  'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Safari/537.36'

/**
 * Vite middlewareMode 没有 httpServer，server.proxy 的 ws: true 不生效；
 * 开发时由这里把 v3 realtime 的 WebSocket 升级请求隧道到 Rhythm（生产由 nginx 处理）。
 */
function proxyWsUpgrade(req, socket, head) {
  const target = new URL(req.url, apiTarget)
  const secure = target.protocol === 'https:'
  const upstream = (secure ? https : http).request({
    hostname: target.hostname.startsWith('[') ? target.hostname.slice(1, -1) : target.hostname,
    port: target.port || (secure ? 443 : 80),
    path: target.pathname + target.search,
    method: 'GET',
    headers: {
      ...req.headers,
      host: target.host,
      origin: apiTarget,
      'user-agent': FISHPI_UA,
    },
  })
  upstream.on('upgrade', (res, upstreamSocket, upstreamHead) => {
    const lines = [`HTTP/1.1 ${res.statusCode} ${res.statusMessage}`]
    for (let i = 0; i < res.rawHeaders.length; i += 2) lines.push(`${res.rawHeaders[i]}: ${res.rawHeaders[i + 1]}`)
    socket.write(`${lines.join('\r\n')}\r\n\r\n`)
    if (upstreamHead?.length) socket.write(upstreamHead)
    if (head?.length) upstreamSocket.write(head)
    upstreamSocket.on('error', () => socket.destroy())
    upstreamSocket.pipe(socket).pipe(upstreamSocket)
  })
  upstream.on('response', (res) => {
    socket.end(`HTTP/1.1 ${res.statusCode} ${res.statusMessage}\r\n\r\n`)
  })
  upstream.on('error', () => socket.destroy())
  socket.on('error', () => upstream.destroy())
  upstream.end()
}

function injectHtml(template, { appHtml, headPayload, payload, cssLinks, mode }) {
  const capability = mode === 'gateway' || mode === 'aggregate'
    ? `<meta name="fp-bff" content="${mode}"${bffOptIn ? ' data-default="direct"' : ''}>` : ''
  const head = [capability, cssLinks || '', headPayload.headTags || '', headPayload.bodyTagsOpen || '']
    .filter(Boolean)
    .join('\n')
  let html = template.replace('<!--app-head-->', head)
  html = html.replace('<div id="app"></div>', `<div id="app">${appHtml}</div>`)
  html = html.replace(
    '<script id="__INITIAL_STATE__" type="application/json">{}</script>',
    `<script id="__INITIAL_STATE__" type="application/json">${JSON.stringify(payload || {}).replace(/</g, '\\u003c')}</script>`,
  )
  if (headPayload.bodyTags) {
    html = html.replace('</body>', `${headPayload.bodyTags}\n</body>`)
  }
  return html
}

/** @param {import('vite').ViteDevServer} vite */
function collectDevCssLinks(vite, modules) {
  const urls = new Set()
  const seen = new Set()

  function visit(mod) {
    if (!mod || seen.has(mod.id)) return
    seen.add(mod.id)
    const id = mod.id || ''
    const isCss =
      id.includes('.css') ||
      id.includes('type=style') ||
      id.includes('.scss') ||
      id.includes('.sass') ||
      id.includes('.less')
    if (isCss) {
      const url = mod.url || id.split('?')[0]
      if (url && !url.includes('\0')) {
        const href = url.startsWith('/') ? url : `/${url}`
        // Prefer the full virtual id for Vue SFC styles so Vite can resolve them.
        const linkHref = id.includes('type=style') ? (mod.url || id) : href
        const normalized = linkHref.startsWith('/') ? linkHref : `/${linkHref}`
        urls.add(normalized)
      }
    }
    for (const child of mod.importedModules || []) visit(child)
    for (const child of mod.ssrImportedModules || []) visit(child)
  }

  for (const id of modules || []) {
    const mod = vite.moduleGraph.getModuleById(id)
    if (mod) visit(mod)
  }

  // Walk entry graph so global CSS is covered even if ctx.modules is sparse.
  for (const [id, mod] of vite.moduleGraph.idToModuleMap) {
    if (id.includes('entry-server') || id.includes('/src/app.ts') || id.endsWith('/src/app.ts')) {
      visit(mod)
    }
  }

  // Skip URLs already present as blocking links in index.html.
  const skip = new Set([
    '/src/styles/base.css',
    '/src/packs/themes/classic-dark/style.css',
    '/src/packs/themes/classic-light/style.css',
    '/src/packs/bubbles/classic/style.css',
    '/src/packs/bubbles/candy/style.css',
    '/src/packs/frames/none/style.css',
    '/src/packs/frames/gold/style.css',
  ])
  return [...urls]
    .filter((href) => !skip.has(href.split('?')[0]))
    .map((href) => `<link rel="stylesheet" href="${href}">`)
    .join('\n')
}

function renderProdLinks(modules, manifest) {
  if (!manifest || !modules?.size) return ''
  const seen = new Set()
  let links = ''
  for (const id of modules) {
    const files = manifest[id]
    if (!files) continue
    for (const file of files) {
      if (seen.has(file)) continue
      seen.add(file)
      if (file.endsWith('.css')) {
        links += `<link rel="stylesheet" href="/${file.replace(/^\//, '')}">\n`
      } else if (file.endsWith('.js') && id.startsWith('src/views/')) {
        // Only preload the rendered route. Its JS would otherwise wait for the router to start.
        links += `<link rel="modulepreload" crossorigin href="/${file.replace(/^\//, '')}">\n`
      }
    }
  }
  return links
}

async function createServer() {
  const app = express()
  app.set('trust proxy', 'loopback')
  app.use(v3Only)
  const gateways = new Map()
  const traffic = bffMode === 'aggregate' && sharedInterval && sharedInterval !== '0'
    ? createBffTraffic(Number(sharedInterval)) : undefined
  if (bffMode !== 'direct') {
    if (!bffOrigins) throw new Error('请为 BFF 设置 FP_BFF_ORIGINS 或 VITE_SITE_ORIGIN')
    for (const raw of bffOrigins.split(',')) {
      const origin = raw.trim()
      gateways.set(new URL(origin).host, createBff({ mode: bffMode, origin, target: apiTarget, production: isProd, traffic }))
    }
  }
  const direct = createBff({ mode: 'direct', production: isProd })
  if (isProd) {
    const compression = (await import('compression')).default
    app.use(BFF_PREFIX, compression({
      filter: (req, res) => String(res.getHeader('Content-Type')).startsWith('application/x-ndjson') || compression.filter(req, res),
    }))
  }
  app.use(BFF_PREFIX, (req, res, next) => (gateways.get(req.headers.host) ?? direct)(req, res, next))
  app.use(contestAdminRedirect(process.env.VITE_BROWSER_API_ORIGIN || env.VITE_BROWSER_API_ORIGIN || apiTarget))
  // Forward Rhythm credentials only for the dedicated feedback moderation endpoints.
  app.use((req, res, next) => {
    if (!/^\/feedback-api(?:\/|$)/.test(req.url || '')) return next()
    res.setHeader('Cache-Control', 'no-store')
    if ((process.env.VITE_FEEDBACK_ENABLED || env.VITE_FEEDBACK_ENABLED) !== 'true') {
      res.status(503).json({ error: '需求反馈未启用' }); return
    }
    const target = new URL(process.env.FEEDBACK_TARGET || env.FEEDBACK_TARGET || 'http://127.0.0.1:5174')
    const headers = { host: req.headers.host, accept: 'application/json', 'x-forwarded-for': req.ip }
    for (const name of ['content-type', 'content-length', 'idempotency-key', 'origin']) {
      if (req.headers[name]) headers[name] = req.headers[name]
    }
    if (/^\/feedback-api\/v1\/moderation\/(?:access|requests(?:\/[a-f0-9-]{36})?)(?:\?|$)/.test(req.url) && req.headers.authorization) {
      headers.authorization = req.headers.authorization
    }
    const visitor = (req.headers.cookie || '').split(';').map(value => value.trim()).filter(value => value.startsWith('fp_feedback_visitor='))
    if (visitor.length === 1 && /^fp_feedback_visitor=[A-Za-z0-9_-]{43}$/.test(visitor[0])) headers.cookie = visitor[0]
    const upstream = (target.protocol === 'https:' ? https : http).request({
      hostname: target.hostname, port: target.port, path: req.url, method: req.method, headers,
    }, response => {
      res.statusCode = response.statusCode || 502
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      const cookies = response.headers['set-cookie']?.filter(value => value.startsWith('fp_feedback_visitor='))
      if (cookies?.length) res.setHeader('Set-Cookie', cookies)
      response.on('error', () => res.destroy())
      response.pipe(res)
    })
    upstream.setTimeout(20000, () => upstream.destroy())
    upstream.on('error', () => { if (!res.headersSent) res.status(503).json({ error: '反馈服务暂不可用' }); else res.destroy() })
    req.on('aborted', () => upstream.destroy())
    req.pipe(upstream)
  })
  let vite
  let template
  let ssr
  /** @type {Record<string, string[]> | null} */
  let ssrManifest = null

  // Keep request bodies untouched for Vite proxies; authentication uses existing v3 endpoints.

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite')
    vite = await createViteServer({
      root,
      server: { middlewareMode: true },
      appType: 'custom',
    })
    app.use(vite.middlewares)
    template = fs.readFileSync(path.resolve(root, 'index.html'), 'utf-8')
  } else {
    const compression = (await import('compression')).default
    const sirv = (await import('sirv')).default
    app.use(compression())
    app.use(sirv(path.resolve(root, 'dist/client'), {
      extensions: [],
      setHeaders(res, pathname) {
        if (pathname === '/sw.js' || pathname === '/__fp/version.json' || pathname === '/index.html') {
          res.setHeader('Cache-Control', 'no-store')
        }
      },
    }))
    template = fs.readFileSync(path.resolve(root, 'dist/client/index.html'), 'utf-8')
    ssr = await import('./dist/server/entry-server.js')
    if (traffic) ssr.observeUpstreamReads(traffic.dispatched)
    const manifestPath = path.resolve(root, 'dist/client/.vite/ssr-manifest.json')
    if (fs.existsSync(manifestPath)) {
      ssrManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
    }
  }

  const serverEntry = () => isProd ? ssr : vite.ssrLoadModule('/src/entry-server.ts')
  app.get('/__fp/home', async (req, res) => {
    res.set('Cache-Control', 'no-store').vary('Accept')
    try {
      const { readHomePayload } = await serverEntry()
      if (req.query.only === 'recent') return res.json(await readHomePayload(undefined, 'recent'))
      if (req.get('accept') !== 'application/x-ndjson') return res.json(await readHomePayload())
      res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' })
      await readHomePayload((key, part) => {
        if (res.destroyed || res.writableEnded) return
        res.write(JSON.stringify({ key, part }) + '\n')
        res.flush?.()
      })
      res.end()
    } catch {
      if (res.headersSent) return res.destroy()
      res.status(503).json({ error: '首页公开数据暂不可用' })
    }
  })

  app.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const url = req.originalUrl
    // Let Vite / static handle assets and API proxies (dev proxies are on vite.middlewares).
    if (
      url.startsWith('/__fp/') ||
      url.startsWith('/src/') ||
      url.startsWith('/@') ||
      url.startsWith('/node_modules/') ||
      url.startsWith('/assets/') ||
      url.split('?', 1)[0].includes('.')
    ) {
      return next()
    }

    // SSR 文档携带当前发布标识，刷新后必须取得新入口和匹配的资源。
    if (isProd) res.set('Cache-Control', 'no-store')
    async function renderPage(pageUrl) {
      let tpl = template
      if (!isProd) tpl = await vite.transformIndexHtml(pageUrl, template)
      const { render } = await serverEntry()
      const result = await render(pageUrl)
      let cssLinks = ''
      if (!isProd && vite) {
        cssLinks = collectDevCssLinks(vite, result.modules)
      } else if (ssrManifest && result.modules) {
        cssLinks = renderProdLinks(result.modules, ssrManifest)
      }
      const mode = gateways.has(req.headers.host) ? bffMode : 'direct'
      return { html: injectHtml(tpl, { ...result, cssLinks, mode }), status: result.status || 200 }
    }

    try {
      const { html, status } = await renderPage(url)
      res.status(status).set({ 'Content-Type': 'text/html' }).end(html)
    } catch (e) {
      if (!isProd && vite) vite.ssrFixStacktrace(e)
      console.error(e)
      if (!isProd) {
        res.status(500).end(String(e?.stack || e))
        return
      }
      try {
        const { html } = await renderPage('/error/500')
        res.status(500).set({ 'Content-Type': 'text/html' }).end(html)
      } catch {
        res.status(500).end('500 Internal Server Error')
      }
    }
  })

  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`FishPi SSR http://127.0.0.1:${server.address().port} (api → ${apiTarget})`)
  })
  if (!isProd) {
    server.on('upgrade', (req, socket, head) => {
      if (/^\/api\/v3\/realtime(?:\?|$)/.test(req.url || '')) proxyWsUpgrade(req, socket, head)
    })
  }
}

createServer()
