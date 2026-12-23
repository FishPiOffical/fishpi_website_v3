import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setImmediate as tick } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import ts from 'typescript'

// Drive the actual guard chain. Only time of arrival and authenticated reader are controlled.
const { window } = new JSDOM('<main id="app"></main>', { url: 'https://website.invalid/recent' })
for (const key of ['document', 'history', 'location', 'Element', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, inject, reactive } = await import('vue')
const { createMemoryHistory, createRouter, isNavigationFailure } = await import('vue-router')
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
const calls = globalThis.__articleCalls = []
const js = ts.transpileModule(await readFile('src/router/articleNavigation.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { useArticleNavigation } = await import(url(js
  .replace('import.meta.env.SSR', 'false')
  .replace("'vue'", "'" + import.meta.resolve('vue') + "'")
  .replace('@/api/http', url('export class ApiError extends Error {}; export const getAuthContextVersion = () => 1'))
  .replace('@/api/v3-content', url([
    'export const v3ArticleBody = (id, signed, signal) => {',
    '  const call = { id, signed, signal, ...Promise.withResolvers() }',
    '  globalThis.__articleCalls.push(call); return call.promise',
    '}',
    'export const v3ArticleComments = (id, page, threads, signal) => {',
    '  const call = globalThis.__articleCalls.at(-1)',
    '  call.comments = { id, page, threads, signal, ...Promise.withResolvers() }',
    '  return call.comments.promise',
    '}',
  ].join('\n')))))
const component = { render() { return null } }
const router = createRouter({ history: createMemoryHistory(), routes: [
  { component, path: '/recent', name: 'recent', meta: { list: 'recent' } },
  { component, path: '/article/:id', name: 'article' },
  { component, path: '/search', name: 'search', meta: { list: 'search' } },
] })
let mayLeave = true
router.beforeEach(() => mayLeave)
await router.push('/recent')
const restored = Promise.withResolvers()
const auth = reactive({ initialized: true, accessToken: null, account: null, restore: () => restored.promise })
let take, controls
const link = document.createElement('a')
document.body.append(link)
const app = createApp({
  setup() {
    controls = useArticleNavigation(router, auth, () => !auth.initialized)
    return () => h({ setup() { take = inject('takeArticleRead'); return () => null } })
  },
})
app.mount('#app')
function click(path, options = {}) {
  link.href = path
  const event = { target: link, button: 0, preventDefault() { this.defaultPrevented = true }, ...options }
  controls.capture(event)
  if (!event.defaultPrevented) return router.push(path)
}

try {
  mayLeave = false
  assert.ok(isNavigationFailure(await click('/article/12')))
  mayLeave = true
  for (const [path, options] of [['/article/12#comment1'], ['/article/12?p=2'], ['/article/12', { ctrlKey: true }]]) {
    await click(path, options)
    await router.push('/recent')
  }
  await router.push('/search')
  await click('/article/12')
  await router.push('/recent')
  assert.equal(calls.length, 0)
  console.log('PASS article navigation 1 cancelled guard, comment anchor, query, modified click and search skip handoff')

  const first = click('/article/12')
  await tick()
  assert.equal(router.currentRoute.value.path, '/recent')
  assert.ok(link.hasAttribute('data-opening-article'))
  assert.equal(click('/article/12'), undefined)
  assert.equal(calls.length, 1)
  const second = click('/article/13')
  await tick()
  assert.equal(calls[0].signal.aborted, true)
  assert.ok(isNavigationFailure(await first))
  calls[0].resolve({ id: '12' })
  const latest = calls[1]
  assert.equal(latest.comments.signal, latest.signal)
  latest.resolve({ id: '13' })
  await second
  assert.equal(router.currentRoute.value.path, '/article/13')
  assert.equal(take('12', '1:false:'), undefined)
  assert.equal(take('13', '1:true:7'), undefined)
  const read = take('13', '1:false:')
  assert.equal(read.body, latest.promise)
  assert.equal(read.comments, latest.comments.promise)
  assert.equal(take('13', '1:false:'), undefined)
  assert.equal(latest.signal.aborted, false)
  assert.equal(link.hasAttribute('data-opening-article'), false)
  console.log('PASS article navigation 2 rapid repeat shares work, changed target aborts, matching body handed off once before comments')

  await router.push('/recent')
  const cancelled = click('/article/14')
  await tick()
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }))
  assert.ok(isNavigationFailure(await cancelled))
  assert.ok(calls.at(-1).signal.aborted)
  assert.equal(document.activeElement, link)
  assert.equal(router.currentRoute.value.path, '/recent')
  assert.equal(controls.phase.value, 'idle')
  console.log('PASS article navigation 3 escape cancels both reads, restores focus and stays on the list')

  auth.initialized = false
  const opening = click('/article/15')
  await tick()
  assert.equal(calls.length, 3)
  auth.accessToken = 'fixture'
  auth.account = { oId: '7' }
  auth.initialized = true
  restored.resolve()
  await tick()
  assert.equal(calls.length, 4)
  assert.equal(calls.at(-1).signed, true)
  auth.accessToken = 'rotation'
  assert.equal(calls.at(-1).signal.aborted, false)
  auth.account = { oId: '8' }
  assert.ok(isNavigationFailure(await opening))
  assert.equal(calls.at(-1).signal.aborted, true)
  assert.equal(router.currentRoute.value.path, '/recent')
  console.log('PASS article navigation 4 initial login waits for one reader, ordinary rotation keeps the read, switching users cancels it')
} finally {
  app.unmount()
  window.close()
}
