import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { JSDOM } from 'jsdom'
import { parse, compileScript } from '@vue/compiler-sfc'

const dom = new JSDOM('<!doctype html><div id="app"></div>', { pretendToBeVisual: true, url: 'https://fixture.test/' })
for (const k of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'SVGElement', 'navigator']) {
  Object.defineProperty(globalThis, k, { configurable: true, value: dom.window[k] })
}
const { createApp, createSSRApp, h, nextTick, ref } = await import('vue')
const { renderToString } = await import('vue/server-renderer')
const { defineStore, createPinia } = await import('pinia')
const appRoot = document.getElementById('app')
const tick = async () => { await nextTick(); await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
const modules = new Map([['vue', import.meta.resolve('vue')], ['pinia', import.meta.resolve('pinia')]])
async function compile(file) {
  let code = await fs.readFile(file, 'utf8')
  if (file.endsWith('.vue')) code = compileScript(parse(code, { filename: file }).descriptor, { id: 'shell', inlineTemplate: true }).content
  code = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
  for (const [specifier, replacement] of modules) code = code.replaceAll(`from '${specifier}'`, `from '${replacement}'`).replaceAll(`from "${specifier}"`, `from '${replacement}'`)
  return url(code.replaceAll('import(', 'globalThis.__load('))
}

const requested = []
let load
globalThis.__load = name => { requested.push(name); return load(name) }
let idle, reduced = false, signal
const frames = []
window.matchMedia = () => ({ matches: reduced })
window.requestIdleCallback = fn => { idle = fn; return 7 }
window.cancelIdleCallback = id => { assert.equal(id, 7); idle = undefined }
globalThis.fetch = async (path, options) => { assert.equal(path, '/logo-data.json'); signal = options.signal; return { json: async () => ({}) } }
const animation = { default: { loadAnimation: () => ({ goToAndPlay: frame => frames.push(frame), destroy: () => frames.push('destroy') }) } }
const Logo = (await import(await compile('src/components/LogoMark.vue'))).default
load = async () => animation
appRoot.innerHTML = await renderToString(createSSRApp(Logo))
const image = appRoot.querySelector('img')
assert.equal(image.getAttribute('src'), '/logo.png')
let app = createSSRApp(Logo)
app.mount(appRoot)
await tick()
assert.equal(image, appRoot.querySelector('img'))
assert.deepEqual(requested, [])
idle()
await tick()
assert.deepEqual(frames, [27])
assert.equal(image.style.display, 'none')
appRoot.querySelector('.wrap').dispatchEvent(new window.MouseEvent('mouseenter'))
assert.deepEqual(frames, [27, 10])
app.unmount()
let release
load = () => new Promise(resolve => { release = resolve })
app = createApp(Logo)
app.mount(appRoot)
appRoot.querySelector('.wrap').dispatchEvent(new window.MouseEvent('mouseenter'))
assert.equal(idle, undefined)
app.unmount()
assert(signal.aborted)
release(animation)
await tick()
assert.deepEqual(frames, [27, 10, 'destroy'])
reduced = true
app = createApp(Logo)
app.mount(appRoot)
appRoot.querySelector('.wrap').dispatchEvent(new window.MouseEvent('mouseenter'))
assert.equal(idle, undefined)
assert.deepEqual(requested, ['lottie-web', 'lottie-web'])
app.unmount()
console.log('PASS SSR 静图原位水合，空闲入场、提前悬停、卸载取消与减少动态')

modules.set('@/composables/useDialog', await compile('src/composables/useDialog.ts'))
modules.set('@/components/FpDialog.vue', await compile('src/components/FpDialog.vue'))
modules.set('@/composables/useDeferredPanel', await compile('src/composables/useDeferredPanel.ts'))
modules.set('@/stores/settingsDrawer', await compile('src/stores/settingsDrawer.ts'))
modules.set('@/feedback/panel', await compile('src/feedback/panel.ts'))
const inbox = defineStore('inbox', () => {
  const inboxOpen = ref(false), peer = ref([])
  return { error: ref(''), unreadTotal: ref(4), inboxOpen, peer, showInbox(name, id) { peer.value = [name, id]; inboxOpen.value = true } }
})
globalThis.__inbox = inbox
modules.set('@/stores/privateInbox', url('export const usePrivateInboxStore = globalThis.__inbox'))
modules.set('@/stores/auth', url(`import {defineStore} from '${import.meta.resolve('pinia')}'; export const useAuthStore=defineStore('auth', { state:()=>({isLoggedIn:true}) })`))
modules.set('@/stores/chatFilter', url('export const useChatFilterStore=()=>({enabled:true})'))
modules.set('@/feedback/api', url('export const feedbackEnabled=true'))
modules.set('vue-router', url("export const useRoute=()=>({path:'/', query:{peerId:'22',toUser:'bob'}})"))
const Launcher = (await import(await compile('src/components/settings/SettingsLauncher.vue'))).default
const { useSettingsDrawerStore } = await import(modules.get('@/stores/settingsDrawer'))
const pinia = createPinia()
const drawer = useSettingsDrawerStore(pinia)
requested.length = 0
app = createApp(Launcher).use(pinia)
app.mount(appRoot)
await tick()
assert.deepEqual(requested, [])
assert.equal(document.querySelector('.unread-badge').textContent, '4')
drawer.show('income')
await tick()
assert.deepEqual(requested, ['./SettingsDrawer.vue'])
document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }))
release({ default: { render: () => h('p', '迟到的面板') } })
await tick()
assert(!document.body.textContent.includes('迟到的面板'))
load = async () => ({ default: { render: () => drawer.open && h('p', drawer.section) } })
drawer.show('income')
await tick()
assert(document.body.textContent.includes('income'))
drawer.hide()
await tick()
drawer.show('home')
await tick()
assert(document.body.textContent.includes('home'))
assert.equal(requested.length, 2, '二次展开复用已挂载面板')
drawer.hide()
load = async () => { throw new Error('网络中断') }
document.querySelector('.fp-whisper-handle').click()
await tick()
assert.deepEqual(inbox(pinia).peer, ['bob', '22'])
assert.match(document.body.textContent, /加载失败/)
load = async () => ({ default: { props: ['modelValue'], emits: ['update:modelValue'], setup(props, { emit }) {
  return () => props.modelValue && h('button', { class: 'test-inbox', onClick: () => emit('update:modelValue', false) }, '关闭')
} } })
document.querySelector('.fp-dialog .fp-btn').click()
await tick()
document.querySelector('.test-inbox').click()
await tick()
assert.equal(inbox(pinia).inboxOpen, false)
assert.equal(document.querySelector('.test-inbox'), null)
document.querySelector('.fp-whisper-handle').click()
await tick()
assert(document.querySelector('.test-inbox'))
assert.deepEqual(requested.slice(2), Array(2).fill('@/components/chat/WhisperConversations.vue'))
app.unmount()
dom.window.close()
console.log('PASS 左侧按钮独立挂载，保留未读、倒计时直达和私信目标，加载可中断、失败可重试、再次展开复用')
