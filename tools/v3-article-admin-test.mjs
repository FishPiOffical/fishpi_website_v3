import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import { createPinia } from 'pinia'
import { reactive } from 'vue'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const transport = moduleUrl(`
  export const calls = []
  let version = 1
  export function getAuthContextVersion() { return version }
  export function switchIdentity() { version++ }
  let response
  export function reply(value) { response = value }
  export class ApiError extends Error {
    constructor(message, status, code) { super(message); this.status = status; this.code = code }
  }
  export async function request(path, init) {
    calls.push({ path, init })
    if (response instanceof Error) throw response
    return response
  }
`)
const { ApiError, calls, reply, switchIdentity } = await import(transport)
const source = await readFile(new URL('../src/api/v3-article-admin.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
})
const apiUrl = moduleUrl(outputText.replace(`from './http'`, `from '${transport}'`))
const { readArticleAdminPermissions: read, writeArticleAdmin: write } = await import(apiUrl)

const actor = '123'
const id = '9223372036854775807'
const key = 'admin.42:op_1-A'
const command = { id, key, action: 'feature' }
const envelope = data => ({ code: 0, data })
const capabilities = {
  userId: actor, canAccessAdmin: true, permissions: { menuAdminArticles: true },
  actions: { articleEdit: true, articleStick: false, articleCancelStick: true },
}
const signal = new AbortController().signal
reply(envelope(capabilities))
assert.deepEqual(await read(actor, signal), { edit: true, pin: false, unpin: true })
assert.equal(calls[0].path, '/api/v3/admin/capabilities')
assert.equal(calls[0].init.signal, signal)
assert.equal(calls[0].init.cache, 'no-store')
assert.equal(calls[0].init.method ?? 'GET', 'GET')
reply(envelope({ ...capabilities, actions: { articleEdit: false, articleStick: true, articleCancelStick: false } }))
assert.deepEqual(await read(actor), { edit: false, pin: true, unpin: false })
for (const denied of [{ canAccessAdmin: false }, { permissions: { menuAdminArticles: false } }]) {
  reply(envelope({ ...capabilities, ...denied, isAdmin: true }))
  await assert.rejects(read(actor), { status: 403 })
}
console.log('PASS 文章管理权限按后台、文章菜单和三个动作分别判断')

const invalid = { status: 502, code: 'invalid_response' }
for (const patch of [
  { userId: '456' }, { userId: 123 }, { canAccessAdmin: 1 }, { permissions: {} },
  { permissions: { menuAdminArticles: 'true' } }, { actions: null },
  { actions: { ...capabilities.actions, articleEdit: 'false' } },
  { actions: { ...capabilities.actions, articleStick: 1 } },
  { actions: { ...capabilities.actions, articleCancelStick: undefined } },
]) {
  reply(envelope({ ...capabilities, ...patch }))
  await assert.rejects(read(actor), invalid)
}
console.log('PASS 身份不同、权限缺失或类型错误均拒绝')

const receipt = { articleId: id, updatedAt: 1700000000000, replayed: false }
for (const [action, method, suffix, body] of [
  ['feature', 'PUT', '', { articlePerfect: 1 }],
  ['unfeature', 'PUT', '', { articlePerfect: 0 }],
  ['pin', 'POST', '/stick', {}],
  ['unpin', 'POST', '/cancel-stick', {}],
]) {
  const start = calls.length
  reply(envelope({ ...receipt, detail: { articleRewardContent: 'fixture' } }))
  assert.equal(await write({ ...command, action, articleTitle: 'ignored' }), undefined)
  assert.equal(calls.length, start + 1)
  const { path, init } = calls.at(-1)
  assert.equal(path, `/api/v3/admin/articles/${id}${suffix}`)
  assert.equal(init.method, method)
  assert.deepEqual(init.headers, { 'Idempotency-Key': key })
  assert.deepEqual(JSON.parse(init.body), body)
}
console.log('PASS 优选、置顶及取消操作仅使用后台接口和指定字段，不返回后台详情')

const before = calls.length
for (const bad of [0, '', '01', '-1', '1/2', '1'.repeat(20)]) {
  await assert.rejects(read(bad), { status: 422 })
  await assert.rejects(write({ ...command, id: bad }), { status: 422 })
}
for (const bad of [null, 1, '', 'bad key', 'key\nvalue', 'k'.repeat(129)]) {
  await assert.rejects(write({ ...command, key: bad }), { status: 422 })
}
for (const action of ['stick', 'delete', null, 'constructor']) {
  await assert.rejects(write({ ...command, action }), { status: 422 })
}
assert.equal(calls.length, before)
console.log('PASS 非法用户、文章、操作及幂等键均不发请求')

for (const bad of [
  null, { code: 1, data: receipt }, envelope([]), envelope({ ...receipt, articleId: '7' }),
  envelope({ ...receipt, updatedAt: 0 }), envelope({ ...receipt, updatedAt: '42' }),
  envelope({ ...receipt, updatedAt: Number.MAX_SAFE_INTEGER + 1 }), envelope({ ...receipt, replayed: 1 }),
]) {
  reply(bad)
  await assert.rejects(write(command), invalid)
}
const lost = new ApiError('请求中断', 0)
reply(lost)
const start = calls.length
await assert.rejects(write(command), error => error === lost)
assert.equal(calls.length, start + 1)
reply(envelope({ ...receipt, replayed: true }))
assert.equal(await write(command), undefined)
assert.deepEqual(calls[start], calls[start + 1])
console.log('PASS 错误回执不确认，请求中断不自动重发，显式原键恢复可接受重放回执')

// 使用真实 Pinia 和命令适配器，只替换会话、随机键和 HTTP 传输。
const auth = reactive({ accessToken: null, account: null })
globalThis.__articleAdminAuth = auth
const bindings = {
  vue: import.meta.resolve('vue'),
  pinia: import.meta.resolve('pinia'),
  '@/api/http': transport,
  '@/api/v3-article-admin': apiUrl,
  '@/stores/auth': moduleUrl('export const useAuthStore = () => globalThis.__articleAdminAuth'),
  '@/api/v3-profile': moduleUrl('let i=0; export const profileOperationKey = () => "admin-" + ++i'),
}
const storeSource = await readFile(new URL('../src/stores/v3ArticleAdmin.ts', import.meta.url), 'utf8')
const storeJS = ts.transpileModule(storeSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace(/from '([^']+)'/g, (_, name) => `from '${bindings[name]}'`)
const { useV3ArticleAdminStore } = await import(moduleUrl(storeJS))
const pinia = createPinia()
const store = useV3ArticleAdminStore(pinia)
const baseline = calls.length
await store.submit(id, 'pin')
auth.accessToken = 'first'
auth.account = { oId: actor, isAdmin: true, capabilities: { canAccessAdmin: false } }
await store.submit(id, 'pin')
assert.equal(calls.length, baseline)
auth.account.capabilities.canAccessAdmin = true
let finish
reply(new Promise(resolve => { finish = resolve }))
const first = store.submit(id, 'pin')
assert.ok(store.busy.has(id))
await store.submit(id, 'pin')
await store.submit(id, 'unpin', true)
assert.equal(calls.length, baseline + 1)
auth.accessToken = 'rotated'
assert.ok(store.busy.has(id))
finish(envelope({ ...receipt, detail: { articleContent: 'private-admin-data' } }))
await first
assert.deepEqual(store.completed, { id, action: 'pin' })
assert.equal(store.pending.size + store.busy.size, 0)
console.log('PASS 游客及普通账号无写入，同篇在途互斥，正常令牌轮换后不留后台正文')

reply(lost)
await assert.rejects(store.submit(id, 'feature'))
const original = calls.at(-1)
auth.accessToken = 'renewed'
const sameStore = useV3ArticleAdminStore(pinia)
const uncertain = calls.length
await sameStore.submit(id, 'unpin')
await sameStore.submit(id, 'unfeature', true)
assert.equal(calls.length, uncertain)
reply(new ApiError('权限变更', 403))
await assert.rejects(sameStore.submit(id, 'feature', true))
assert.deepEqual(calls.at(-1), original)
assert.ok(store.pending.has(id))
reply(envelope({ ...receipt, replayed: true }))
await sameStore.submit(id, 'feature', true)
assert.deepEqual(calls.at(-1), original)
assert.equal(store.pending.size, 0)
reply(new ApiError('无权限', 403))
await assert.rejects(store.submit(id, 'pin'))
assert.equal(store.pending.size, 0)
console.log('PASS 中断跨组件恢复原指令，恢复被拒仍保留原键，首次明确拒绝不挂起')

reply(new Promise(resolve => { finish = resolve }))
const stale = store.submit(id, 'pin')
switchIdentity()
auth.accessToken = null
assert.equal(store.pending.size + store.busy.size, 0)
assert.equal(store.completed, undefined)
auth.accessToken = 'new-session'
let current
reply(new Promise(resolve => { current = resolve }))
const latest = store.submit(id, 'unfeature')
finish(envelope(receipt))
await stale
assert.equal(store.completed, undefined)
assert.equal(store.pending.get(id).action, 'unfeature')
assert.ok(store.busy.has(id))
current(envelope(receipt))
await latest
assert.deepEqual(store.completed, { id, action: 'unfeature' })
auth.account.oId = '456'
assert.equal(store.completed, undefined)
store.$dispose()
delete globalThis.__articleAdminAuth
console.log('PASS 退出与换号清空，迟到写入不影响同文章新命令')
