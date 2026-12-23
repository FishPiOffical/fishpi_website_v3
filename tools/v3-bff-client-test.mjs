import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import { reactive } from 'vue'
import { BFF_PREFIX as base } from '../server/bff-routes.ts'
import { readBffPage } from '../src/api/bff-stream.ts'

const source = async path => ts.transpileModule(await readFile(path, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
function replace(code, imports) {
  for (const [key, path] of Object.entries(imports)) code = code.replace("from '" + key + "'", "from '" + path + "'")
  return url(code)
}

const direct = 'https://api.invalid'
const apiUrl = replace((await source('src/api/http.ts'))
  .replaceAll('import.meta.env?.VITE_BROWSER_API_ORIGIN', JSON.stringify(direct))
  .replaceAll('import.meta.env.SSR', 'false'), {
  '@/utils/captchaDiagnostics': url(`
    export const captchaDiagnostic = () => {}, captchaDiagnosticError = () => ({})
    export const captchaDiagnosticId = () => '', captchaDiagnosticOrigin = () => '', captchaDiagnosticPath = () => ''
  `),
  '@/utils/riskCaptcha': url('export async function ensureRiskCaptcha(){throw Error("unexpected challenge")}'),
})
const clientUrl = replace(await source('src/api/bff-client.ts'), {
  vue: import.meta.resolve('vue'),
  '../../server/bff-routes': new URL('../server/bff-routes.ts', import.meta.url).href,
  './bff-stream': new URL('../src/api/bff-stream.ts', import.meta.url).href,
  './http': apiUrl,
  '@/stores/auth': url('export const useAuthStore=()=>globalThis.__bffAccount'),
})

let advertised = 'aggregate', initial, control, navigate, handler
const memory = new Map()
globalThis.sessionStorage = { getItem: k => memory.get(k), setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k) }
globalThis.document = { head: { querySelector: () => advertised ? { content: advertised, dataset: { default: initial } } : null } }
globalThis.window = { location: { host: 'site.invalid', protocol: 'https:' }, dispatchEvent() {}, setTimeout, clearTimeout }
const app = { provide(key, value) { assert.equal(key, 'bffControl'); control = value } }
const router = { currentRoute: { value: { meta: { watchTab: 'tags' } } }, beforeEach(fn) { navigate = fn; return () => { navigate = undefined } } }
const account = { id: '123', userName: 'Reader', userPoint: 6 }
const auth = globalThis.__bffAccount = reactive({ account: { ...account, oId: account.id } })
const api = await import(apiUrl), { installBff } = await import(clientUrl)
const off = api.onAccessTokenChange(value => { auth.accessToken = value })
api.setAccessToken(randomUUID())
const me = '/api/v3/me', feed = '/api/v3/users/Reader/watching?p=1&size=20&source=tags'
const calls = []
globalThis.fetch = async (path, init) => {
  calls.push({ path, init })
  return handler(path, init)
}
const envelope = data => ({ code: 0, data })
const json = data => Response.json(envelope(data))
const line = (key, data) => JSON.stringify({ key, status: 200, envelope: envelope(data) }) + '\n'
const stream = text => new Response(text, { headers: { 'Content-Type': 'application/x-ndjson' } })
const start = () => api.request(me, { __v3Retried: true, __bffRead: 'startup' })
const membership = () => api.request(me + '/membership', { __bffRead: 'startup' })
const balance = () => api.request(me, { __bffRead: 'point-balance' })
const startup = line('account', account) + line('membership', { active: false })
handler = path => path.includes('/pages/startup/tags') ? stream(startup + line('feed', { marker: 'first' })) : json({ marker: 'fresh' })
const uninstall = installBff(app, router, {})
try {
  assert.deepEqual(await start(), envelope(account))
  assert.deepEqual(await membership(), envelope({ active: false }))
  assert.deepEqual(await api.request(feed), envelope({ marker: 'first' }))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, base + '/pages/startup/tags')
  assert.equal(calls[0].init.mode, 'same-origin')
  assert.equal(calls[0].init.redirect, 'error')
  assert.equal(calls[0].init.credentials, 'omit')
  assert.equal(calls[0].init.headers.get('Authorization'), 'Bearer ' + auth.accessToken)
  assert.equal(calls[0].init.headers.get('X-FP-BFF'), '1')
  assert.deepEqual(await api.request(feed), envelope({ marker: 'fresh' }))
  assert.equal(calls.at(-1).path, base + feed)

  await start()
  navigate()
  assert.deepEqual(await api.request(feed), envelope({ marker: 'fresh' }))
  await start()
  api.setAccessToken(randomUUID())
  assert.deepEqual(await api.request(feed), envelope({ marker: 'fresh' }))
  await start()
  auth.account.oId = '456'
  assert.deepEqual(await api.request(feed), envelope({ marker: 'fresh' }))
  auth.account.oId = account.id
  assert.deepEqual(await api.request(feed), envelope({ marker: 'fresh' }))
  await start()
  auth.account.userName = 'Renamed'
  auth.account.userName = account.userName
  assert.deepEqual(await api.request(feed), envelope({ marker: 'fresh' }))
  await start()
  await api.request(feed, { credentials: 'omit' })
  assert.equal(calls.at(-1).path, base + feed)
  assert.equal(calls.at(-1).init.headers.has('Authorization'), false)
  navigate()
  console.log('PASS BFF client 1 startup consumed once and isolated from public reads, account changes and later navigations')

  router.currentRoute.value = { name: 'points', meta: {} }
  handler = () => stream(startup + line('records', { list: [] }))
  const records = me + '/points?p=1&size=20'
  const count = calls.length
  await start()
  const both = await Promise.all([api.request(records), balance()])
  assert.deepEqual(both, [envelope({ list: [] }), envelope({ userPoint: 6 })])
  assert.deepEqual(await membership(), envelope({ active: false }))
  assert.equal(calls.length, count + 1)
  handler = () => stream(line('records', { list: [] }) + line('balance', { userPoint: 7 }))
  const latest = await Promise.all([balance(), api.request(records)])
  assert.deepEqual(latest[0], envelope({ userPoint: 7 }))
  assert.equal(calls.at(-1).path, base + '/pages/points/1')
  handler = () => json({})
  await api.request(records)
  assert.equal(calls.at(-1).path, base + records)
  handler = path => json(path === base + me ? account : { list: [] })
  const [profile] = await Promise.all([api.request(me), api.request(records)])
  assert.deepEqual(profile, envelope(account))
  assert.deepEqual(calls.slice(-2).map(c => c.path), [base + me, base + records])
  console.log('PASS BFF client 2 point balance and records share exactly one early page, refresh uses a new pair, single retry stays single')

  const article = '/api/v3/articles/88'
  const body = article + '?includeInteractions=true', comments = article + '/comments?p=1&size=20&sort=oldest&view=threads'
  handler = () => stream(line('comments', { page: 1 }) + line('body', { id: '88' }))
  const userRead = await Promise.all([api.request(body), api.request(comments)])
  assert.deepEqual(userRead, [envelope({ id: '88' }), envelope({ page: 1 })])
  assert.equal(calls.at(-1).path, base + '/pages/article/88/1')
  handler = () => json({})
  await Promise.all([api.request(body, { signal: new AbortController().signal }), api.request(comments)])
  assert.deepEqual(calls.slice(-2).map(c => c.path), [base + body, base + comments])
  await api.request(comments)
  assert.equal(calls.at(-1).path, base + comments)
  handler = () => stream(line('body', { id: '88' }) + '{"key":"comments","partial":')
  const partial = await Promise.allSettled([api.request(body), api.request(comments)])
  assert.deepEqual(partial[0].value, envelope({ id: '88' }))
  assert.equal(partial[1].reason.code, 'invalid_response')
  const bytes = new TextEncoder().encode(line('body', { contentHtml: '中文🐟' }))
  const split = new ReadableStream({ start(c) { for (const byte of bytes) c.enqueue(Uint8Array.of(byte)); c.close() } })
  const take = readBffPage(Promise.resolve(stream(split)), ['body'])
  assert.deepEqual(await (await take('body')).json(), envelope({ contentHtml: '中文🐟' }))
  console.log('PASS BFF client 3 paired article GETs accept either arrival order and preserve partial stream and separate abort semantics')

  const renew = '/api/v3/auth/refresh'
  handler = path => path.endsWith(renew) ? json({ accessToken: randomUUID() }) : json({})
  assert.equal(await api.refreshAccessToken(), true)
  assert.equal(calls.at(-1).path, direct + renew)
  assert.equal(calls.at(-1).init.credentials, 'include')
  assert.equal(calls.at(-1).init.headers.has('Authorization'), false)
  control.select('gateway')
  await Promise.all([api.request(body), api.request(comments)])
  assert.deepEqual(calls.slice(-2).map(c => c.path), [base + body, base + comments])
  assert.deepEqual([...memory.values()], ['gateway'])
  control.select('direct')
  assert.deepEqual([...memory.values()], ['direct'])
  await api.request(me)
  assert.equal(calls.at(-1).path, direct + me)
  control.select('aggregate')
  assert.equal(memory.size, 0)
  const disabled = () => Response.json({ code: 'bff_disabled' }, { status: 503, headers: { 'X-FP-BFF-Mode': 'direct' } })
  handler = path => path.startsWith(base) ? disabled() : json({ fresh: true })
  assert.deepEqual(await api.request(me), envelope({ fresh: true }))
  assert.deepEqual(calls.slice(-2).map(c => c.path), [base + me, direct + me])
  assert.equal(control.mode.value, 'direct')
  console.log('PASS BFF client 4 unchanged credential endpoint, live opt-out and explicit server-side read rollback')
} finally { uninstall() }

const switchMode = installBff(app, router, {})
try {
  const path = '/api/v3/articles/12?includeInteractions=true'
  const comments = '/api/v3/articles/12/comments?p=1&size=20&sort=oldest&view=threads'
  const unavailable = mode => Response.json({ code: 'bff_unavailable' }, { status: 503, headers: { 'X-FP-BFF-Mode': mode } })
  const before = calls.length
  handler = () => unavailable('aggregate')
  const failed = await Promise.allSettled([api.request(path), api.request(comments)])
  assert.ok(failed.every(part => part.status === 'rejected' && part.reason.status === 503))
  assert.equal(calls.length, before + 1)
  assert.equal(control.mode.value, 'aggregate')
  handler = url => url.includes('/pages/') ? unavailable('gateway') : json({ url })
  const [body, thread] = await Promise.all([api.request(path), api.request(comments)])
  assert.equal(body.data.url, base + path)
  assert.equal(thread.data.url, base + comments)
  assert.equal(calls.length, before + 4)
  assert.equal(control.mode.value, 'gateway')
  control.select('aggregate')
  assert.equal(control.mode.value, 'gateway')
  console.log('PASS BFF client 5 service errors do not replay, explicit gateway downgrade delivers each original GET once')
} finally { switchMode() }

handler = path => path.startsWith(base) ? Response.json({ code: 'bff_disabled' },
  { status: 503, headers: { 'X-FP-BFF-Mode': 'direct' } }) : json({ fresh: true })
const remove = installBff(app, router, {})
try {
  const before = calls.length
  const path = me + '/point-transfers'
  await assert.rejects(api.request(path, { method: 'POST', body: '{}', headers: { 'Idempotency-Key': randomUUID() } }), e => e.status === 503)
  assert.equal(calls.length, before + 1)
  assert.equal(calls.at(-1).path, base + path)
  assert.equal(control.mode.value, 'direct')
} finally { remove() }
const adaptive = installBff(app, router, {})
try {
  const body = '/api/v3/articles/12?includeInteractions=true'
  const comments = '/api/v3/articles/12/comments?p=1&size=20&sort=oldest&view=threads'
  const redirect = () => new Response(null, { status: 204, headers: {
    'X-FP-BFF-Mode': 'aggregate', 'X-FP-BFF-Dispatch': 'direct',
  } })
  handler = path => path.startsWith(base) ? redirect() : json({ path })
  let before = calls.length
  const pair = await Promise.all([api.request(body), api.request(comments)])
  assert.deepEqual(pair.map(x => x.data.path), [direct + body, direct + comments])
  assert.equal(calls.length, before + 3)
  assert.equal(calls[before].path, base + '/pages/article/12/1')
  assert.equal(calls[before].init.headers.get('X-FP-BFF-Can-Direct'), '1')
  for (const { init } of calls.slice(-2)) {
    assert.equal(init.headers.has('X-FP-BFF-Can-Direct'), false)
    assert.equal(init.headers.has('X-FP-BFF'), false)
    assert.equal(init.headers.has('Authorization'), true)
  }
  assert.equal(control.mode.value, 'aggregate')
  await api.request('/api/v3/articles/12', { credentials: 'omit' })
  assert.equal(calls.at(-1).init.headers.has('Authorization'), false)
  assert.equal(calls.at(-1).init.credentials, 'omit')
  before = calls.length
  await start()
  assert.equal(calls.at(-1).path, direct + me)
  assert.equal(calls.length, before + 2)
  handler = path => json({ path })
  assert.equal((await membership()).data.path, base + me + '/membership')
  assert.equal((await api.request(me)).data.path, base + me)
  console.log('PASS BFF client 7 one-shot direct routing keeps credentials, startup and next requests isolated')

  for (const change of ['abort', 'identity']) {
    const controller = new AbortController()
    const sent = Promise.withResolvers(), hold = Promise.withResolvers()
    handler = () => { sent.resolve(); return hold.promise }
    before = calls.length
    const waiting = api.fetchApiResponse(me, { signal: controller.signal })
    await sent.promise
    if (change === 'abort') controller.abort()
    else api.setAccessToken(randomUUID())
    hold.resolve(redirect())
    await assert.rejects(waiting, { name: 'AbortError' })
    assert.equal(calls.length, before + 1)
  }
  handler = () => redirect()
  before = calls.length
  await api.fetchApiResponse(me + '/point-transfers', { method: 'POST' })
  assert.equal(calls.at(-1).init.headers.has('X-FP-BFF-Can-Direct'), false)
  control.select('gateway')
  await api.fetchApiResponse(me, {})
  assert.equal(calls.at(-1).init.headers.has('X-FP-BFF-Can-Direct'), false)
  assert.equal(calls.length, before + 2)
  control.select('aggregate')
  for (const status of [401, 403, 429, 500, 503]) {
    handler = () => new Response(null, { status, headers: redirect().headers })
    before = calls.length
    assert.equal((await api.fetchApiResponse(me, {})).status, status)
    assert.equal(calls.length, before + 1)
  }
  console.log('PASS BFF client 8 no direct rerun on cancellation, identity switch, gateway, mutation or rejection')
} finally { adaptive() }
initial = 'direct'
handler = path => json({ path })
let optIn = installBff(app, router, {})
try {
  assert.equal(control.available.value, 'aggregate')
  assert.equal(control.mode.value, 'direct')
  await start()
  assert.equal(calls.at(-1).path, direct + me)
  control.select('aggregate')
  assert.deepEqual([...memory.values()], ['aggregate'])
  optIn()
  optIn = installBff(app, router, {})
  assert.equal(control.mode.value, 'aggregate')
  await api.request(me)
  assert.equal(calls.at(-1).path, base + me)
  optIn()
  advertised = 'gateway'
  optIn = installBff(app, router, {})
  assert.equal(control.mode.value, 'direct')
  control.select('aggregate')
  assert.equal(control.mode.value, 'direct')
  control.select('gateway')
  assert.equal(control.mode.value, 'gateway')
  control.select('direct')
  assert.equal(memory.size, 0)
  console.log('PASS BFF client opt-in defaults to direct, restores the tab choice and respects reduced capability')
} finally { optIn() }
advertised = undefined
installBff(app, router, {})()
await api.request(me)
assert.equal(calls.at(-1).path, direct + me)
off()
console.log('PASS BFF client 6 disabled endpoint never replays a write, and old documents without a capability stay direct')
