import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { JSDOM } from 'jsdom'

// Real browser DOM semantics: a detached node must never pass merely because its ID exists.
const dom = new JSDOM('<!doctype html><div id="app"></div>', { url: 'http://127.0.0.1:5173/' })
for (const key of ['window', 'document', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'MutationObserver', 'localStorage', 'history']) globalThis[key] = dom.window[key]
const vue = await import('vue')
const { createPinia, setActivePinia } = await import('pinia')
const { createRouter, createMemoryHistory, RouterView } = await import('vue-router')
const { renderToString } = await import('@vue/server-renderer')
const { compile: compileTemplate } = await import('@vue/compiler-dom')
const { createSSRApp, h, ref, nextTick } = vue
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
function compile(source, imports = {}) {
  let js = ts.transpileModule(source.replaceAll('import.meta.env.SSR', 'false'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  for (const [key, value] of Object.entries({ vue: import.meta.resolve('vue'), pinia: import.meta.resolve('pinia'), ...imports })) js = js.replaceAll(`from '${key}'`, `from '${value}'`).replaceAll(`from "${key}"`, `from '${value}'`)
  return moduleUrl(js)
}
const { useRouteDomBoundary } = await import(compile(await fs.readFile('src/composables/useRouteDomBoundary.ts', 'utf8')))
const meta = compile(await fs.readFile('src/chat/sidebar/meta.ts', 'utf8'))
const modulesUrl = compile(await fs.readFile('src/home/modules.ts', 'utf8'), { '@/chat/sidebar/meta': meta })
const { defaultHomeLayout, HOME_LAYOUT_STORAGE, HOME_LAYOUT_STORAGE_V1, HOME_VARIANTS_STORAGE } = await import(modulesUrl)
const { useHomeLayoutStore } = await import(compile(await fs.readFile('src/stores/homeLayout.ts', 'utf8'), { '@/home/modules': modulesUrl }))

const { isPreviousDefaultLayout, normalizeRows, HOME_MODULES } = await import(modulesUrl)
const previousRows = [[['recentA'], ['recentB'], ['side:profile','side:breezemoons','side:income','side:appearance','side:ad','rank']], [['long']], [['chat'],['hotQna'],['community']]]
const previousHidden = Object.fromEntries(HOME_MODULES.filter(m => m.sidebarId && m.id !== 'side:income').map(m => [m.id,true]))
assert.equal(isPreviousDefaultLayout(previousRows, previousHidden), true)
localStorage.setItem(HOME_LAYOUT_STORAGE, JSON.stringify({rows:previousRows,hidden:previousHidden}))
setActivePinia(createPinia());const migrated=useHomeLayoutStore();migrated.restore()
assert.deepEqual(JSON.parse(JSON.stringify(migrated.state.rows)),defaultHomeLayout().rows)
assert.equal(migrated.state.hidden['side:profile'],true)
assert.equal(migrated.isHidden('contests'),false)
assert.equal(migrated.mode,'classic');assert.equal(migrated.state.hidden['side:income'],undefined)
const altered=structuredClone(previousRows);altered[0][0].push(altered[0][1].pop());altered[0].splice(1,1)
assert.equal(isPreviousDefaultLayout(normalizeRows(altered), previousHidden),false)
assert.equal(isPreviousDefaultLayout(previousRows, {...previousHidden,chat:true}),false)
assert.equal(new Set(defaultHomeLayout().rows.flat(2)).size, HOME_MODULES.length)
console.log('PASS home defaults upgrade only unmodified previous defaults; preserve custom rows/visibility and retain every draggable module')

{
  await nextTick()
  localStorage.removeItem(HOME_VARIANTS_STORAGE)
  localStorage.removeItem(HOME_LAYOUT_STORAGE)
  localStorage.setItem(HOME_LAYOUT_STORAGE_V1, JSON.stringify({ hidden: { rank: true } }))
  setActivePinia(createPinia())
  const v1 = useHomeLayoutStore()
  v1.restore()
  assert.ok(v1.isHidden('contests') && v1.isHidden('rank'))
  await nextTick()
  localStorage.removeItem(HOME_LAYOUT_STORAGE_V1)
  localStorage.removeItem(HOME_VARIANTS_STORAGE)
  const old = defaultHomeLayout()
  old.rows[0][2].shift()
  old.rows[0].reverse()
  localStorage.setItem(HOME_LAYOUT_STORAGE, JSON.stringify(old))
  setActivePinia(createPinia())
  const v2 = useHomeLayoutStore()
  v2.restore()
  assert.equal(v2.isHidden('contests'), true)
  assert.ok(v2.orderedModules.some(m => m.id === 'contests'))
  assert.deepEqual(v2.visibleRows[0].cells[0].modules.map(m => m.id), old.rows[0][0])
  v2.toggle('contests')
  v2.moveTo('contests', { kind: 'stack', anchor: 'recentB', after: true })
  v2.setMode('compact')
  v2.toggle('contests')
  await nextTick()
  setActivePinia(createPinia())
  const restored = useHomeLayoutStore()
  restored.restore()
  assert.ok(restored.mode === 'compact' && restored.isHidden('contests'))
  restored.reset()
  assert.equal(restored.isHidden('contests'), false)
  restored.setMode('classic')
  assert.equal(restored.isHidden('contests'), false)
  assert.deepEqual([...restored.state.rows[0][1]], ['recentB', 'contests'])
  await nextTick()
  localStorage.removeItem(HOME_VARIANTS_STORAGE)
  console.log('PASS 评选模块保留旧布局偏好，可手动开启、移动、刷新恢复，两种模式独立')
}
const saved = defaultHomeLayout()
saved.hidden.recentA = true
saved.rows.reverse()
localStorage.setItem(HOME_LAYOUT_STORAGE, JSON.stringify(saved))
setActivePinia(createPinia())
let layout = useHomeLayoutStore()
assert.deepEqual(JSON.parse(JSON.stringify(layout.state)), defaultHomeLayout())
assert.deepEqual(JSON.parse(localStorage.getItem(HOME_LAYOUT_STORAGE)), saved)
layout.restore()
assert.deepEqual(JSON.parse(JSON.stringify(layout.state)), saved)
layout.toggle('recentB'); await nextTick()
assert.equal(JSON.parse(localStorage.getItem(HOME_LAYOUT_STORAGE)).hidden.recentB, true)
layout.restore()
assert.equal(layout.state.hidden.recentB, true)
const savedClassic=JSON.parse(JSON.stringify(layout.state))
layout.setMode('compact');await nextTick()
const compactSnapshot = JSON.parse(JSON.stringify(layout.state))
layout.setMode('classic'); await nextTick()
assert.equal(layout.mode,'classic')
assert.deepEqual(JSON.parse(JSON.stringify(layout.state)),savedClassic)
assert.equal(layout.state.hidden['side:income'],undefined)
layout.toggle('chat'); layout.moveTo('long',{kind:'stack',anchor:'recentA',after:true}); await nextTick()
const classicSnapshot = JSON.parse(JSON.stringify(layout.state))
layout.setMode('compact'); await nextTick();assert.deepEqual(JSON.parse(JSON.stringify(layout.state)),compactSnapshot)
layout.setMode('classic'); await nextTick();assert.deepEqual(JSON.parse(JSON.stringify(layout.state)),classicSnapshot)
setActivePinia(createPinia());const reopened=useHomeLayoutStore()
assert.equal(reopened.mode,'classic');assert.deepEqual(JSON.parse(JSON.stringify(reopened.state)),defaultHomeLayout())
reopened.restore();assert.equal(reopened.mode,'classic');assert.deepEqual(JSON.parse(JSON.stringify(reopened.state)),classicSnapshot)
reopened.reset();await nextTick();assert.deepEqual(JSON.parse(JSON.stringify(reopened.state)),defaultHomeLayout('classic'))
reopened.setMode('compact');await nextTick();assert.deepEqual(JSON.parse(JSON.stringify(reopened.state)),compactSnapshot)
assert.deepEqual(reopened.collapsed, [])
reopened.toggleCollapsed('side:income')
reopened.editing = true
reopened.toggleCollapsed('side:income')
assert.deepEqual(reopened.collapsed, ['side:income'])
assert.deepEqual(JSON.parse(JSON.stringify(reopened.state)), compactSnapshot)
setActivePinia(createPinia())
const collapsedLayout = useHomeLayoutStore()
assert.deepEqual(collapsedLayout.collapsed, [])
collapsedLayout.restore()
assert.deepEqual(collapsedLayout.collapsed, ['side:income'])
assert.deepEqual(JSON.parse(JSON.stringify(collapsedLayout.state)), compactSnapshot)
collapsedLayout.reset()
assert.deepEqual(collapsedLayout.collapsed, [])
localStorage.removeItem('fishpi.home.collapsed.v1')
localStorage.removeItem(HOME_VARIANTS_STORAGE)
console.log('PASS home variants: independent positions/visibility, switch round trips, refresh restoration and mode-specific reset')
console.log('PASS home DOM 1 first client layout matches SSR; mounted restore preserves saved rows/visibility and subsequent edits persist')
const storage = globalThis.localStorage
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Storage denied') } })
setActivePinia(createPinia()); layout = useHomeLayoutStore(); layout.restore(); layout.toggle('recentA'); await nextTick()
assert.equal(layout.state.hidden.recentA, true)
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
console.log('PASS home DOM 2 blocked storage cannot interrupt mounting or layout changes')

// Compile the actual AppShell route container, including its keyed recovery boundary.
let mutations = 0
globalThis.MutationObserver = class extends dom.window.MutationObserver {
  constructor(callback) { super((records, observer) => { mutations++; callback(records, observer) }) }
}
const shell = await fs.readFile('src/layouts/AppShell.vue', 'utf8')
const template = shell.slice(shell.indexOf('<main :key="pageRevision"'), shell.indexOf('</main>', shell.indexOf('<main :key="pageRevision"')) + 7)
assert.ok(template.includes('ref="routeView"'))
const render = new Function('Vue', compileTemplate(template, { mode: 'function', prefixIdentifiers: true }).code)(vue)
let mounts = 0, unmounts = 0
const Home = { name: 'HomeView', setup() { mounts++; vue.onUnmounted(() => unmounts++); return () => h('div', { 'data-home-module': 'recentA' }, '首页') } }
const Listing = { props: ['listingRoute'], setup: props => () => h('section', { 'data-listing': props.listingRoute.path }) }
const SideBar = { render: () => h('aside', { 'data-list-sidebar': '' }) }
const routes = [
  { path: '/', component: Home },
  { path: '/top', component: { render: () => h('section', '总榜') } },
  { path: '/offline', component: { render: () => h('section', '离线') } },
  { path: '/recent', component: Listing, meta: { list: 'recent' } },
  { path: '/recent/hot', component: Listing, meta: { list: 'hot' } },
]
const router = () => createRouter({ history: createMemoryHistory(), routes })
let currentRouter
function root() {
  return { components: { RouterView, SideBar, MemberLayout: { render: () => null } }, setup() {
    const pageHost = ref(null), routeView = ref(null)
    return { pageHost, routeView, pageRevision: useRouteDomBoundary(pageHost, routeView,
      () => currentRouter.currentRoute.value.fullPath, () => currentRouter.currentRoute.value.path === '/'), route: currentRouter.currentRoute,
      listingCacheIdentity: 'guest', ssrAuthShell: false, isChatroom: false, isModernChat: false, immersive: false }
  }, render }
}
currentRouter = router(); await currentRouter.push('/')
const ssr = createSSRApp(root()); ssr.use(currentRouter)
document.querySelector('#app').innerHTML = await renderToString(ssr)
const warnings = []
const originalError = console.error
console.error = (...args) => warnings.push(args.join(' '))
currentRouter = router(); await currentRouter.push('/')
const app = createSSRApp(root()); app.use(currentRouter); app.mount('#app')
const tick = async () => { for (let i = 0; i < 6; i++) { await nextTick(); await new Promise(resolve => setImmediate(resolve)) } }
await tick()
console.error = originalError
assert.equal(warnings.length, 0)
assert.equal(document.querySelectorAll('main [data-home-module]').length, 1)
const initialMounts = mounts
await tick(); assert.equal(mounts, initialMounts)
console.log('PASS home DOM 3 real SSR hydration retains connected home DOM without an unnecessary remount')
const main = document.querySelector('main'), detached = main.querySelector('[data-home-module]')
const beforeMessages = mutations
for (let i = 0; i < 30; ++i) detached.append(document.createElement('p'))
await tick()
assert.equal(mutations, beforeMessages, '模块内部的消息更新不唤醒路由观察器')
main.replaceChildren()
assert.equal(detached.isConnected, false)
await tick()
assert.equal(main.isConnected, false)
assert.equal(document.querySelectorAll('main [data-home-module]').length, 1)
assert.equal(mounts, initialMounts + 1)
assert.equal(unmounts, 1)
console.log('PASS home DOM 4 observed failure reproduced: live route with empty main and detached home is rebuilt once into the connected document')
await currentRouter.push('/top'); await tick(); assert.equal(document.querySelector('main').textContent, '总榜')
const beforeOtherPage = mutations
const transient = document.createElement('aside')
document.querySelector('main').append(transient)
transient.remove()
await tick()
assert.equal(mutations, beforeOtherPage, '离开首页后不再观察页面')
await currentRouter.push('/offline'); await tick(); assert.equal(document.querySelector('main').textContent, '离线')
await currentRouter.push('/'); await tick(); assert.equal(document.querySelectorAll('main [data-home-module]').length, 1)
const beforeReturn = mounts
document.querySelector('main').replaceChildren()
await tick()
assert.equal(mounts, beforeReturn + 1, '返回首页后恢复观察')
assert.equal(document.querySelectorAll('main [data-home-module]').length, 1)
await currentRouter.push('/recent'); await tick()
const listing = document.querySelector('[data-listing="/recent"]')
const sidebar = document.querySelector('[data-list-sidebar]')
assert.ok(listing && sidebar)
await currentRouter.push('/recent/hot'); await tick()
assert.equal(listing.isConnected, false)
assert.ok(document.querySelector('[data-listing="/recent/hot"]'))
assert.equal(document.querySelector('[data-list-sidebar]'), sidebar)
await currentRouter.push('/recent'); await tick()
assert.equal(document.querySelector('[data-listing="/recent"]'), listing)
assert.equal(document.querySelector('[data-list-sidebar]'), sidebar)
await currentRouter.push('/top'); await tick()
assert.equal(sidebar.isConnected, false)
await currentRouter.push('/recent'); await tick()
assert.equal(document.querySelector('[data-listing="/recent"]'), listing)
assert.ok(document.querySelector('[data-list-sidebar]'))
console.log('PASS article tabs share the mounted sidebar and keep each list cached across other routes')
const beforeDispose = mounts
app.unmount(); await tick(); assert.equal(document.querySelector('#app').childNodes.length, 0); assert.equal(mounts, beforeDispose)
console.log('PASS home DOM 5 switching routes/offline/back preserves connected content; unmount disconnects recovery observer')
const entry = await fs.readFile('src/entry-client.ts', 'utf8')
assert.ok(entry.indexOf("app.mount('#app', true)") < entry.indexOf('useHomeLayoutStore(pinia).restore()'))
console.log('PASS home DOM 6 actual entry restores optional local layout only after hydration')

// 混合模块、全侧栏及列内堆叠的三列行必须共享列宽，编辑模式不能改变比例。
setActivePinia(createPinia())
const aligned = useHomeLayoutStore()
for (const mode of ['classic', 'compact']) {
  aligned.setMode(mode)
  aligned.state.hidden = {}
  aligned.state.rows = [[['recentA'], ['recentB'], ['rank']], [['side:income'], ['side:appearance'], ['side:ad']], [['chat'], ['hotQna'], ['community']], [['long']]]
  const snapshot = JSON.stringify(aligned.state.rows)
  for (const editing of [false, true]) {
    aligned.editing = editing
    assert.deepEqual(aligned.visibleRows.slice(0, 3).map(row => row.columns), Array(3).fill('repeat(3, minmax(0, 1fr))'))
    assert.equal(aligned.visibleRows[3].columns, 'minmax(0, 1fr)')
  }
  assert.equal(JSON.stringify(aligned.state.rows), snapshot)
  aligned.state.rows = [[['recentA', 'recentB'], ['chat'], ['rank']]]
  assert.equal(aligned.visibleRows[0].columns, 'repeat(3, minmax(0, 1fr))')
  aligned.state.hidden.rank = true
  assert.equal(aligned.visibleRows[0].cells.length, 2)
  assert.equal(aligned.visibleRows[0].columns, mode === 'compact' ? 'minmax(0, 1.5fr) minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)')
}
console.log('PASS 首页三列跨行对齐：经典/紧凑、编辑/正常、堆叠/隐藏均通过')
