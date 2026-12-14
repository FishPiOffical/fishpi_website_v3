import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { JSDOM } from 'jsdom'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'

// 加载真实表单、作品图片规范化和文件头校验，仅替换会话与上传边界。
const dom = new JSDOM('<!doctype html><body><main></main>')
for (const key of ['window', 'document', 'Element', 'SVGElement', 'HTMLElement', 'Node']) globalThis[key] = dom.window[key]
const { createApp, nextTick, reactive, h } = await import('vue')
const auth = globalThis.contestAuth = reactive({ isLoggedIn: true, account: {oId: '1'}, accessToken: 'A' })
const uploads = globalThis.contestUploads = []
const moduleURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
const http = moduleURL('export class ApiError extends Error{}; export function getAuthContextVersion(){return 1}; export function getAccessToken(){return "test"}; export function request(){throw Error()}')
const modules = new Map([
  ['vue', import.meta.resolve('vue')], ['@/api/http', http], ['./http', http],
  ['@/stores/auth', moduleURL('export const useAuthStore = () => globalThis.contestAuth')],
  ['@/api/v3-uploads', moduleURL('export const uploadedMarkdown=()=>""; export const uploadV3Files=(_,signal)=>new Promise(resolve=>globalThis.contestUploads.push({resolve, signal}))')],
  ['@/utils/editorUpload', new URL('../src/utils/editorUpload.ts', import.meta.url).href],
  ['@/api/v3-contests', new URL('../src/api/v3-contests.ts', import.meta.url).href],
  ['./v3-content', new URL('../src/api/v3-content.ts', import.meta.url).href],
])
registerHooks({ resolve(id, context, next) { return modules.has(id) ? {url: modules.get(id), shortCircuit: true} : next(id, context) } })
const source = readFileSync('src/components/contests/ContestEntry.vue','utf8')
const script = compileScript(parse(source).descriptor, {id:'entry',inlineTemplate:true}).content
const Entry = (await import(moduleURL(ts.transpileModule(script, {compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}}).outputText))).default
const saved = []
const el = q => document.querySelector(q)
const trigger = (target, name) => target.dispatchEvent(new window.Event(name,{bubbles:true,cancelable:true}))
const fill = (name,value) => {const input=el('[name="'+name+'"]'); input.value=value; trigger(input,'input')}
const button = name => [...document.querySelectorAll('button')].find(item=>item.textContent.trim()===name)
const mount = (format, myEntry = null) => {
  const detail = reactive({contest:{id:'123',phase:'SUBMIT',format},eligible:false,myEntry})
  const app = createApp({render:()=>h(Entry,{detail,disabled:false,onSubmit:value=>saved.push(value)})})
  app.mount('main')
  return {detail,app}
}
const tick = async () => { await new Promise(resolve=>setImmediate(resolve)); await nextTick() }
const submit = async () => { trigger(el('form'),'submit'); await tick() }
const choose = async (file = png) => {
  const picker = el('[name=file]')
  Object.defineProperty(picker,'files',{value:[file],configurable:true})
  trigger(picker,'change')
  await tick()
}
const png = new File([new Uint8Array([137,80,78,71,13,10,26,10,1])],'photo.png',{type:'image/png'})
const personal = 'https://file.fishpi.cn/private-author/files/2026/12/14/999.png'
const canonical = 'https://file.fishpi.cn/f/2026/12/14/999.png'
const first = mount('TEXT')
assert.equal(el('[name=file]'),null)
fill('title','  '); fill('content',' 正文 '); await submit()
assert.equal(saved.length,0);assert.equal(document.activeElement,el('[name=title]'))
fill('title','作品');await submit()
assert.deepEqual(saved.pop(),{title:'作品',content:'正文',imageUrl:'',version:0})
first.app.unmount()
const second = mount('MIXED',{title:'原稿',content:'原文',imageUrl:canonical,version:7})
button('修改投稿').click(); await tick()
assert.equal(el('[name=title]').value,'原稿')
fill('title','改稿')
await choose(new File(['wrong format'],'fake.png',{type:'image/png'}))
assert.equal(uploads.length,0)
await choose()
const older = uploads.shift()
assert.match(el('img').src,/^blob:/)
await choose()
assert.equal(older.signal.aborted,true)
uploads.shift().resolve([{url:'https://bad.example/file.png'}]); await tick()
assert.ok(button('重试上传')); await submit();assert.equal(saved.length,0)
button('重试上传').click();await tick()
auth.accessToken = 'B'; await tick()
assert.equal(uploads[0].signal.aborted, false)
uploads.shift().resolve([{url:personal}]);await tick()
older.resolve([{url:'https://file.fishpi.cn/f/2026/12/14/1.png'}]);await tick()
assert.equal(el('img').src,canonical);assert.ok(!el('main').innerHTML.includes('private-author'))
second.detail.myEntry.version = 8;await submit()
assert.deepEqual(saved.pop(),{title:'改稿',content:'原文',imageUrl:canonical,version:7})
button('移除图片').click();await tick();assert.equal(el('img'),null)
await choose();const late=uploads.shift();auth.account={oId:'2'};await tick()
assert.equal(late.signal.aborted,true);late.resolve([{url:personal}]);await tick()
assert.equal(el('form'),null);assert.ok(!el('main').textContent.includes('改稿'))
second.app.unmount()
const third = mount('IMAGE');fill('title','图');await choose()
uploads.shift().resolve([{url:personal}]); await tick(); await submit()
assert.deepEqual(saved.pop(),{title:'图',content:'',imageUrl:canonical,version:0})
await choose();const pending=uploads.shift();third.app.unmount();assert.ok(pending.signal.aborted)
console.log('PASS contest entry text, image and mixed, upload retry and stale result, anonymous image, original version, identity switch and unmount')
