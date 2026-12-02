import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setImmediate as settle } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import ts from 'typescript'
import { compileScript, parse } from '@vue/compiler-sfc'

const dom = new JSDOM('<body></body>', { url: 'https://site.test/' })
const { window } = dom
for (const key of ['window', 'document', 'history', 'navigator', 'Element', 'SVGElement']) {
  Object.defineProperty(globalThis, key, { value: window[key], configurable: true })
}
globalThis.getComputedStyle = window.getComputedStyle.bind(window)
window.scrollTo = () => {}
let navigationType
window.performance.getEntriesByType = type => type === 'navigation' ? [{ type: navigationType }] : []

const { createApp, h, nextTick } = await import('vue')
const { createMemoryHistory, RouterView } = await import('vue-router')
const moduleURL = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const emptyView = moduleURL('export default {render: () => null}')
const probes = []
globalThis.__offlineProbe = (_timeout, signal) => {
  const result = Promise.withResolvers()
  probes.push({ signal, ...result })
  return result.promise
}

// Load the production navigation guard and page together. Only the network probe,
// unrelated route components, and services outside the public route are replaced.
const aliases = {
  vue: import.meta.resolve('vue'),
  'vue-router': import.meta.resolve('vue-router'),
  '@/api/http': moduleURL('export const pingApi = globalThis.__offlineProbe'),
  '@/utils/offlineNav': new URL('../src/utils/offlineNav.ts', import.meta.url).href,
  '@/composables/usePageSeo': moduleURL('export const usePageSeo = () => {}'),
  '@/stores/clientStartup': moduleURL('export const useClientStartupStore = () => ({ navigationStarted() {} })'),
  '@/stores/auth': moduleURL('export const useAuthStore = () => ({ initialized: true, isLoggedIn: true })'),
}
async function loadFile(file) {
  let source = await readFile(new URL('../' + file, import.meta.url), 'utf8')
  if (file.endsWith('.vue')) {
    const { descriptor } = parse(source, { filename: file })
    source = compileScript(descriptor, { id: 'offline-navigation', inlineTemplate: true }).content
  }
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/import\.meta\.env\.(SSR|DEV)/g, 'false')
  return moduleURL(js.replace(/(from\s+|import\()(['"])([^'"]+)\2/g, (_, start, quote, path) => {
    const resolved = aliases[path] ?? (path.endsWith('.vue') ? emptyView : import.meta.resolve(path))
    return start + quote + resolved + quote
  }))
}
aliases['@/views/OfflineView.vue'] = await loadFile('src/views/OfflineView.vue')
const { createAppRouter } = await import(await loadFile('src/router/index.ts'))

const destination = '/article/123?q=%E9%B1%BC&p=2#comment456'
const offline = { path: '/offline', query: { from: destination } }
async function mount(initial, type = 'reload') {
  navigationType = type
  probes.length = 0
  const router = createAppRouter(createMemoryHistory())
  await router.push(initial)
  await router.isReady()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({ render: () => h(RouterView) })
  app.use(router).mount(host)
  await nextTick()
  return { router, host, close() { app.unmount(); host.remove() } }
}
async function resolveProbe(probe, result) {
  probe.resolve(result)
  await settle()
  await nextTick()
}

try {
  const refreshed = await mount(offline)
  assert.equal(probes.length, 1)
  await resolveProbe(probes[0], true)
  assert.equal(refreshed.router.currentRoute.value.fullPath, destination)
  await refreshed.router.replace(offline)
  await nextTick()
  assert.equal(probes.length, 1, '同一个已刷新文档再次进入离线页不能重复探测')
  refreshed.close()
  console.log('PASS initial offline reload checks once and restores the original query and anchor')

  for (const [initial, type] of [
    ['/offline', 'reload'], [offline, 'navigate'], [offline, 'back_forward'],
    [{ path: '/offline', query: { from: '//outside.test/path' } }, 'reload'],
    [{ path: '/offline', query: { from: '/error/offline' } }, 'reload'],
  ]) {
    const view = await mount(initial, type)
    assert.equal(probes.length, 0)
    assert.equal(view.router.currentRoute.value.path, '/offline')
    view.close()
  }
  console.log('PASS bare offline, ordinary document navigation, history restore and invalid return paths stay put')

  const unavailable = await mount(offline)
  await resolveProbe(probes[0], false)
  assert.equal(unavailable.router.currentRoute.value.path, '/offline')
  assert.equal(probes.length, 1)
  assert.match(unavailable.host.textContent, /暂时连不上/)
  unavailable.host.querySelector('button.primary').click()
  await resolveProbe(probes[1], true)
  assert.equal(unavailable.router.currentRoute.value.fullPath, destination)
  unavailable.close()
  console.log('PASS failed automatic check stays offline and manual reconnection still works')

  const spa = await mount('/recent')
  await spa.router.replace(offline)
  await nextTick()
  assert.equal(probes.length, 0, '首页或文章被刷新不代表随后 SPA 打开的离线页也被刷新')
  spa.host.querySelector('button.primary').click()
  assert.equal(probes.length, 1)
  await spa.router.push('/hot')
  assert.equal(probes[0].signal.aborted, true)
  await resolveProbe(probes[0], true)
  assert.equal(spa.router.currentRoute.value.path, '/hot')
  spa.close()
  console.log('PASS SPA entry waits for manual retry and a late check cannot navigate after leaving the page')

  const updated = await mount(offline)
  await updated.router.replace({ path: '/offline', query: { from: '/recent?p=3#new' } })
  assert.equal(probes[0].signal.aborted, true)
  await resolveProbe(probes[0], true)
  assert.equal(updated.router.currentRoute.value.path, '/offline')
  assert.equal(probes.length, 1)
  updated.host.querySelector('button.primary').click()
  await resolveProbe(probes[1], true)
  assert.equal(updated.router.currentRoute.value.fullPath, '/recent?p=3#new')
  updated.close()
  console.log('PASS changing the return target cancels the old check and the next retry uses the new target')
} finally {
  dom.window.close()
  delete globalThis.__offlineProbe
}
