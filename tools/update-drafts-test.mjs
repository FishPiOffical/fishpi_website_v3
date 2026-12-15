import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'

const dom = new JSDOM('<main></main>', { url: 'http://localhost/' })
for (const key of ['window', 'document', 'HTMLElement', 'HTMLDetailsElement', 'Element', 'Node', 'SVGElement', 'Event']) globalThis[key] = dom.window[key]
const { createApp, createSSRApp, h, nextTick, ref } = await import('vue')
const { renderToString } = await import('@vue/server-renderer')
const { draftReason, useUpdateGuard } = await import('../src/updates/drafts.ts')
const modules = {
  vue: import.meta.resolve('vue'),
  '@/updates/drafts': new URL('../src/updates/drafts.ts', import.meta.url).href,
}
const data = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64')
const stub = data('export default {render:()=>null}')
const mock = text => data(text.replaceAll("'vue'", JSON.stringify(modules.vue)))
async function component(path) {
  const { descriptor } = parse(await readFile(path, 'utf8'))
  let source = compileScript(descriptor, { id: path, inlineTemplate: true }).content
  for (const [name, target] of Object.entries(modules)) {
    source = source.replaceAll(`'${name}'`, JSON.stringify(target)).replaceAll(`"${name}"`, JSON.stringify(target))
  }
  return (await import(data(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText))).default
}
function mount(component, props) {
  const app = createApp(component, props)
  app.mount(document.querySelector('main'))
  return app
}
const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const clean = () => assert.equal(draftReason(), null)
const protectedBy = pattern => {
  const reason = draftReason()
  assert.match(reason, pattern)
  assert.doesNotMatch(reason, /private/)
}

// SSR 不注册。检查时才读取当前组件的状态，不跨组件卸载保留，也不回显异常信息。
const active = ref(true), unreadable = ref(false)
const guard = { setup() {
  useUpdateGuard('transaction', () => active.value)
  useUpdateGuard('chat', () => { if (unreadable.value) throw new Error('private'); return true })
  return () => h('div')
} }
await renderToString(createSSRApp(guard))
clean()
let app = mount(guard)
protectedBy(/会员/)
active.value = false
protectedBy(/消息/)
unreadable.value = true
protectedBy(/无法确认/)
app.unmount()
clean()

// 真实发帖页、MarkdownEditor 和评论编辑器，外部网络、身份、Vditor 与上传服务改用内存夹具。
Object.assign(modules, {
  pinia: mock('export const storeToRefs = store => store'),
  'vue-router': mock('export const RouterLink={render:()=>null},useRoute=()=>globalThis.route,useRouter=()=>({})'),
  '@/api/http': mock('export const getAuthContextVersion=()=>1,onAccessTokenChange=()=>()=>{}'),
  '@/stores/auth': mock(`import {ref} from 'vue';export const useAuthStore=()=>({isLoggedIn:ref(true),accessToken:ref('fixture'),account:ref({oId:'1'})})`),
  '@/stores/appearance': mock("export const useAppearanceStore=()=>({state:{theme:'light'}})"),
  '@/components/FpLoading.vue': stub,
  '@/components/EmojiPicker.vue': stub,
  '@/components/posts/AuthorColumnPicker.vue': stub,
  '@/components/posts/TagInput.vue': stub,
  '@/utils/markdownPreview': mock('export const createMarkdownPreview=()=>({reset(){},dispose(){}})'),
  '@/utils/mentionHints': mock('export const createMentionHints=()=>({cancel(){},dispose(){}})'),
  '@/utils/editorUpload': mock(`export const editorUploadAccept='',createEditorUpload=(_,status)=>{
    globalThis.uploadStatus=status;return {cancel(){},dispose(){}}
  }`),
  '@/utils/markdownEditorAssets': mock(`export const VDITOR_CDN='',loadVditor=async()=>class {
    constructor(_, options){globalThis.rich=this;this.setValue(options.value);queueMicrotask(options.after)}
    setValue(text){this.value=text+'\\n'} getValue(){return this.value} destroy(){}
  }`),
  '@/composables/useDialog': mock('export const fpConfirm=async()=>true'),
  '@/composables/usePageSeo': mock('export const usePageSeo=()=>{}'),
  '@/utils/swr': mock('export const clearCache=()=>{}'),
  '@/stores/v3Posts': mock(`export const useV3PostsStore=()=>({
    cancelConfirmation(){}, async start(op,id,input){this.completed={op,id,input};return {op,id:'2'}}
  })`),
  '@/api/v3-posts': mock(`export const emptyPost=()=>({title:'',content:'',tags:'',type:0,rewardContent:'',rewardPoint:0,columnId:'',columnTitle:''}),
    postSource=async id=>({...emptyPost(),id,title:'old',content:'private',status:0}),postInput=(_,form)=>form,
    draftSource=postSource,draftPage=async()=>({list:[],pagination:{pageCount:0}})`),
  '@/stores/v3Comments': mock('export const useV3CommentsStore=()=>({cancelConfirmation(){}})'),
  '@/api/v3-comments': mock("export const readV3CommentSource=async()=>'private'"),
  '@/components/ChatComposer.vue': mock(`import {h} from 'vue';export default {
    props:['modelValue'],emits:['update:modelValue'],setup(p,{emit}){
      return ()=>h('textarea',{value:p.modelValue,onInput:e=>emit('update:modelValue',e.target.value)})
    }
  }`),
})
const MarkdownEditor = await component('src/components/MarkdownEditor.vue')
modules['@/components/MarkdownEditor.vue'] = mock('export default globalThis.MarkdownEditor')
globalThis.MarkdownEditor = MarkdownEditor
const Post = await component('src/views/PostView.vue')
function type(selector, value) {
  const input = document.querySelector(selector)
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
globalThis.route = { params:{}, meta:{}, query:{tags:'预填'}, fullPath:'/post' }
app = mount(Post)
await settle()
clean()
type('.title-input', 'private')
protectedBy(/文章/)
document.querySelector('.submit-actions button').click()
await settle()
clean()
globalThis.uploadStatus({pending:true, text:'private'})
protectedBy(/上传/)
globalThis.uploadStatus({pending:false, text:'private'})
clean()
const schedule = document.querySelectorAll('.submit-actions button')[1]
schedule.click()
await nextTick()
schedule.click()
type('.title-input', 'private revision during schedule')
await settle()
assert.match(document.querySelector('main').textContent, /已安排/)
protectedBy(/文章/)
app.unmount()

globalThis.route.params.id = '1'
app = mount(Post)
await settle()
clean()
const original = globalThis.rich.value
const editor = document.querySelector('.md-editor')
editor.dispatchEvent(new Event('compositionstart'))
protectedBy(/编辑器/)
editor.dispatchEvent(new Event('compositionend'))
clean()
globalThis.rich.value = 'private changed'
protectedBy(/编辑器/)
globalThis.rich.value = original
clean()
type('.title-input', 'changed')
protectedBy(/文章/)
app.unmount()
clean()

const Comment = await component('src/components/articles/CommentComposer.vue')
app = mount(Comment, {articleId:'1', editId:'2'})
await settle()
clean()
type('textarea', 'private changed')
protectedBy(/评论/)
type('textarea', 'private')
clean()
app.unmount()
app = mount(Comment, {articleId:'1'})
await settle()
type('textarea', 'private')
protectedBy(/评论/)
app.unmount()
clean()
assert.equal(window.localStorage.length + window.sessionStorage.length, 0)
console.log('PASS update guards for SSR, editor buffers, uploads, posts, saves, edits and comments')
