import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';import{createRenderer,createSSRApp,ref,reactive,h,nextTick}from'vue';import{createPinia,defineStore}from'pinia';import{renderToString}from'@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__articleRead={version:1,calls:[],dispatch:null};const http=url(`export class ApiError extends Error{constructor(m,status=0,code){super(m);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__articleRead.version}export async function request(path,init){globalThis.__articleRead.calls.push({path,init});return globalThis.__articleRead.dispatch(path,init)}`),apiURL=url(replace(compile(await fs.readFile('src/api/v3-article-reads.ts','utf8')),[['./http',http]])),api=await import(apiURL),{ApiError}=await import(http)
const auth=defineStore('article-read-auth',()=>({accessToken:ref('A'),account:ref({oId:'2'})}));globalThis.__readAuth=auth;const authURL=url('export const useAuthStore=globalThis.__readAuth')
const source=await fs.readFile('src/components/articles/ArticleReadRegistration.vue','utf8'),descriptor=parse(source).descriptor,componentURL=url(replace(compile(compileScript(descriptor,{id:'read-register',inlineTemplate:true}).content),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/stores/auth',authURL],['@/api/http',http],['@/api/v3-article-reads',apiURL]])),Component=(await import(componentURL)).default
const env=(articleId='10',recorded=true)=>({code:0,data:{articleId,recorded}});state.dispatch=async path=>env(path.split('/')[4]);
await api.registerArticleRead('10');const c=state.calls.at(-1);assert.equal(c.init.method,'POST');assert.equal(c.init.body,'{}');for(const v of [{code:0,data:{articleId:'20',recorded:true}},{code:0,data:{articleId:'10',recorded:1}}]){state.dispatch=async()=>v;await assert.rejects(()=>api.registerArticleRead('10'))}await assert.rejects(()=>api.registerArticleRead('x'));state.dispatch=async path=>env(path.split('/')[4]);console.log('PASS article read client 1 actual API sends explicit empty POST and validates bound ID and boolean response')
const insert=(n,p,a)=>{const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p}
const renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,props:{},children:[]}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const a=n.parent?.children||[];return a[a.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,p)=>p(n)?n:(n.children||[]).map(c=>find(c,p)).find(Boolean),all=(n,p)=>[...(p(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,p))],tick=async()=>{for(let i=0;i<50;i++)await Promise.resolve();await nextTick()}
function mount(actor='2'){const root={children:[]},props=reactive({articleId:'10',authorId:'1'}),pinia=createPinia(),user=auth(pinia);user.account=actor?{oId:actor}:null;user.accessToken=actor?'A':null;const app=renderer.createApp({setup(){return()=>h(Component,{...props})}});app.use(pinia);app.config.errorHandler=e=>{throw e};app.mount(root);return{root,props,user,app,text:()=>text(root)}}
let before=state.calls.length,v=mount();await tick();assert.equal(state.calls.length,before+1);v.user.accessToken='refreshed';await tick();assert.equal(state.calls.length,before+1);v.props.articleId='11';await tick();assert.equal(state.calls.at(-1).path,'/api/v3/articles/11/reads');v.app.unmount();console.log('PASS article read client 2 displayed mounted body registers once; ordinary token refresh does not resend, next article registers independently')
for(const actor of ['', '1']){before=state.calls.length;v=mount(actor);await tick();assert.equal(state.calls.length,before);v.app.unmount()}v=mount();v.props.authorId='';await tick();before=state.calls.length;await tick();assert.equal(state.calls.length,before);v.app.unmount();console.log('PASS article read client 3 guest, own article and unknown author never submit registration')
state.dispatch=async()=>{throw new ApiError('network503',503)};v=mount();await tick();assert.match(v.text(),/network503/);const retry=find(v.root,n=>n.tag==='button');assert.ok(retry);state.dispatch=async path=>env(path.split('/')[4],false);retry.props.onClick();await tick();assert.ok(!v.text().includes('network503'));v.app.unmount();console.log('PASS article read client 4 failure is explicit and manual retry accepts deduplicated false without blocking body')
for(const status of [403,404]){state.dispatch=async()=>{throw new ApiError('not permitted',status)};v=mount();await tick();assert.equal(all(v.root,n=>n.tag==='button').length,0);if(status===403)assert.match(v.text(),/当前授权未包含阅读登记权限/);else assert.equal(v.text().trim(),'');v.app.unmount()}console.log('PASS article read client 5 insufficient scope is explicit, ineligible target is not a success and neither auto-loops')
let release;state.dispatch=()=>new Promise(resolve=>release=resolve);v=mount();await tick();const old=release;v.user.accessToken=null;v.user.account=null;state.version++;await tick();old(env());await tick();assert.equal(v.text().trim(),'');v.app.unmount();console.log('PASS article read client 6 logout invalidates in-flight feedback; delayed old identity cannot return')
state.dispatch=async path=>env(path.split('/')[4]);before=state.calls.length;const ssr=createSSRApp(Component,{articleId:'10',authorId:'1'});ssr.use(createPinia());await renderToString(ssr);assert.equal(state.calls.length,before);const full=await fs.readFile('src/components/articles/LongArticleReader.vue','utf8');assert.ok(full.includes('<ArticleReadRegistration v-if="!preview && article.articleContent"'));assert.ok(full.indexOf('v-html="article.articleContent')<full.indexOf('<ArticleReadRegistration'));assert.ok(!source.includes('localStorage'));console.log('PASS article read client 7 SSR sends no POST and actual full reader only mounts registration after successful body, no storage')

// Read progress uses only foreground time, the visible article and the identity that registered the read.
{
  const oldClock = globalThis.performance, originalCount = state.calls.length
  const pending = new AbortController()
  let clock = 0, top = 0, timer, focused = true
  const body = { isConnected: true, getBoundingClientRect: () => ({ height: 3000, top, bottom: top + 3000 }) }
  const events = new EventTarget()
  globalThis.document = Object.assign(events, { hidden: false, querySelector: () => body, hasFocus: () => focused })
  globalThis.window = Object.assign(new EventTarget(), { innerHeight: 1000,
    setInterval: fn => { timer = fn; return 1 }, clearInterval: () => { timer = undefined } })
  globalThis.performance = { now: () => clock }
  const tick = times => { while (times--) { clock += 500; timer?.() } }
  state.dispatch = async () => ({ code: 0 })
  try {
    api.observeLongRead('10', pending.signal, () => true)
    document.hidden = true; top = -500; tick(40)
    document.hidden = false; focused = false; tick(40)
    focused = true; top = 0; tick(36)
    assert.equal(state.calls.length, originalCount)
    top = -500; tick(1); tick(40)
    assert.equal(state.calls.length, originalCount + 1)
    const { path, init } = state.calls.at(-1)
    assert.equal(path, '/api/v3/articles/10/reading-progress')
    assert.deepEqual(JSON.parse(init.body), { visibleSeconds: 18, progress: 25 })
    api.observeLongRead('10', pending.signal, () => true)
    pending.abort(); tick(40)
    api.observeLongRead('11', new AbortController().signal, () => false)
    tick(40)
    assert.equal(state.calls.length, originalCount + 1)
    assert.equal(timer, undefined)
    console.log('PASS article read client 8 foreground progress only, single submission and reader lifetime')
  } finally {
    globalThis.performance = oldClock
    delete globalThis.document
    delete globalThis.window
  }
}
